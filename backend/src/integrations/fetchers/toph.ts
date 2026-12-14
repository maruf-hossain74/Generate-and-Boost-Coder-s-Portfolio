import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

interface TophRatingStat {
  contestId: string;
  contestTitle: string;
  contestSlug: string;
  rating: number;
  modifiedAt: string;
}

interface TophRatingStatsResponse {
  accountId: string;
  ratings: TophRatingStat[];
  teirBounds?: Record<string, number>;
}

/** The listing truncates long titles ("Jana and the Golden..."); full names
 *  come from the problem page and are cached for a month. */
const PROBLEM_TITLE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TITLE_LOOKUP_CONCURRENCY = 4;
const problemTitleCache = new Map<string, { title: string; fetchedAt: number }>();

export class TophFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.toph);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      // Achievements live on a separate page; a failure there must not break
      // the main profile sync, so only the profile request is required.
      const [page, achievementsPage] = await Promise.all([
        this.makeRequest<string>({
          method: "GET",
          url: `/u/${encodeURIComponent(handle)}`,
          responseType: "text",
        }, handle),
        this.makeRequest<string>({
          method: "GET",
          url: `/u/${encodeURIComponent(handle)}/achievements`,
          responseType: "text",
        }, handle),
      ]);

      if (page.error || !page.data) {
        return {
          data: null,
          error: page.error || createFetchError(handle),
          retries: page.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const html = page.data;
      if (html.includes("Page Not Found") || html.includes("Error 404")) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: page.retries,
          durationMs: Date.now() - startTime,
        };
      }

      // Unrated profiles have no rating dashlet number, no "Current Rating"
      // label, and no charts.ratings token at all.
      const isUnrated = /dashlet__stat[^>]*>Unrated</i.test(html);
      const tokenMatch = html.match(/charts\.ratings\("ratingsChart","([a-f0-9]+)"\)/);
      const accountToken = tokenMatch?.[1] || null;

      // Rating dashlet: current rating + rating leaderboard rank (rated only)
      const ratingMatch = isUnrated
        ? null
        : html.match(
            /dashlet__stat[^>]*>(\d+)[\s\S]{0,300}?Current Rating[\s\S]{0,200}?Rank:\s*([\d,]+)/
          );
      const rankLetterMatch = html.match(/<span class="rank -([a-z]+)">/i);

      // Problems Solved dashlet: "N / M" + solved rank
      const solvedMatch = html.match(
        /dashlet__stat[^>]*>(\d+)\s*\/\s*\d+<\/div>\s*Problems Solved[\s\S]{0,200}?Rank:\s*([\d,]+)/
      );

      // Daily activity counts (key = days since Unix epoch) over the last ~365 days
      const dayCount: Record<string, number> = {};
      const activityMatch = html.match(/charts\.activity\("activityChart",\{([\d:,]+)\}\)/);
      if (activityMatch) {
        for (const pair of activityMatch[1].split(",")) {
          const [dayIdx, count] = pair.split(":");
          const day = parseInt(dayIdx, 10);
          const n = parseInt(count, 10);
          if (!Number.isFinite(day) || !Number.isFinite(n) || n <= 0) continue;
          const date = new Date(day * 86400 * 1000).toISOString().split("T")[0];
          dayCount[date] = (dayCount[date] || 0) + n;
        }
      }
      const { currentStreak, bestStreak } = this.calculateStreak(dayCount);

      // Category-wise Progress: topic name + solved/total
      const topics: Array<{ name: string; count: number }> = [];
      const categorySection = html.split("Category-wise Progress")[1]?.split("Rating History")[0] || "";
      for (const match of categorySection.matchAll(
        /fb-0">([^<]+)<\/div><div class=["']?text-muted["']?>\s*(\d+)\s*\/\s*\d+\s*<\/div>/g
      )) {
        topics.push({ name: match[1].trim(), count: parseInt(match[2], 10) });
      }

      // Full rating history from the token-based charts API (rated users only)
      const ratingHistory: Array<{
        date: Date;
        rating: number;
        contestName?: string;
        contestUrl?: string;
      }> = [];
      if (accountToken) {
        const statsResult = await this.makeRequest<TophRatingStatsResponse>({
          method: "GET",
          url: `/api/accounts/${accountToken}/rating_stats`,
          headers: { Authorization: `Token ${accountToken}` },
        }, handle);

        if (statsResult.data?.ratings?.length) {
          const withDates = statsResult.data.ratings
            .map((r) => ({
              // First 8 hex chars of the Mongo-style contest id encode the contest time
              timestamp: parseInt(r.contestId?.substring(0, 8) || "0", 16) * 1000,
              rating: Math.round(r.rating),
              contestName: r.contestTitle,
              contestUrl: r.contestSlug ? `https://toph.co/c/${r.contestSlug}` : undefined,
            }))
            .filter((r) => Number.isFinite(r.timestamp) && r.timestamp > 0 && Number.isFinite(r.rating))
            .sort((a, b) => a.timestamp - b.timestamp);
          for (const r of withDates) {
            ratingHistory.push({
              date: new Date(r.timestamp),
              rating: r.rating,
              contestName: r.contestName,
              contestUrl: r.contestUrl,
            });
          }
        }
      }

      const rating = ratingMatch ? parseInt(ratingMatch[1], 10) : (ratingHistory.at(-1)?.rating || 0);
      const maxRating = ratingHistory.length
        ? Math.max(...ratingHistory.map((r) => r.rating), rating)
        : rating;
      const rankPosition = ratingMatch ? parseInt(ratingMatch[2].replace(/,/g, ""), 10) : 0;
      const rankLabel = rankLetterMatch
        ? rankLetterMatch[1].toUpperCase()
        : isUnrated
          ? "Unrated"
          : "";

      const profileBadges = achievementsPage.data
        ? extractEarnedAchievements(achievementsPage.data)
        : [];

      // Accepted submissions: the filter page is server-rendered and keyed by
      // the account id inside the profile's "Submissions" dashlet link.
      const authorId = html.match(/\/submissions\/filter\?author=([0-9a-f]{24})/)?.[1];
      let recentSubmissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = [];
      if (authorId) {
        const submissionsPage = await this.makeRequest<string>({
          method: "GET",
          url: `/submissions/filter?author=${authorId}&limit=100`,
          responseType: "text",
        }, handle);

        if (!submissionsPage.error && submissionsPage.data) {
          recentSubmissions = extractRecentSubmissions(submissionsPage.data);
          await this.resolveProblemTitles(recentSubmissions);
        }
      }

      return {
        data: {
          totalSolved: solvedMatch ? parseInt(solvedMatch[1], 10) : 0,
          rating,
          maxRating,
          rank: rankLabel,
          globalRank: rankPosition,
          dayStreak: currentStreak,
          bestStreak,
          topics,
          submissions: this.normalizeSubmissions(dayCount),
          ratingHistory,
          // Keep the last known achievements if the page was unavailable.
          ...(achievementsPage.error || !achievementsPage.data
            ? {}
            : { badges: profileBadges }),
          // An empty/failed feed must not delete the rows already stored.
          ...(recentSubmissions.length > 0 ? { recentSubmissions } : {}),
        },
        error: null,
        retries: page.retries,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        data: null,
        error: this.handleError(error, handle, "fetch"),
        retries: this.config.maxRetries,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /** Replaces listing-truncated titles with the full problem-page name. */
  private async resolveProblemTitles(
    submissions: NonNullable<FetcherPlatformData["recentSubmissions"]>
  ): Promise<void> {
    const now = Date.now();
    const slugs = [
      ...new Set(
        submissions
          .map((submission) => problemSlugFromUrl(submission.url))
          .filter((slug): slug is string => !!slug)
      ),
    ].filter((slug) => {
      const cached = problemTitleCache.get(slug);
      return !cached || now - cached.fetchedAt > PROBLEM_TITLE_CACHE_TTL_MS;
    });

    for (let i = 0; i < slugs.length; i += TITLE_LOOKUP_CONCURRENCY) {
      await Promise.all(
        slugs.slice(i, i + TITLE_LOOKUP_CONCURRENCY).map(async (slug) => {
          const title = await this.fetchProblemTitle(slug);
          if (title) problemTitleCache.set(slug, { title, fetchedAt: Date.now() });
        })
      );
    }

    for (const submission of submissions) {
      const slug = problemSlugFromUrl(submission.url);
      const cached = slug ? problemTitleCache.get(slug) : null;
      if (cached) submission.name = cached.title;
    }
  }

  /** Full problem name from `<title>… | Toph</title>`; "" when unavailable. */
  private async fetchProblemTitle(slug: string): Promise<string> {
    try {
      const response = await this.client.get<string>(`/p/${encodeURIComponent(slug)}`, {
        responseType: "text",
        timeout: 10_000,
        validateStatus: () => true,
      });
      if (response.status !== 200) return "";
      const html = String(response.data);
      const raw = html.match(/<title>([^<]*)<\/title>/i)?.[1] || "";
      return decodeEntities(raw.replace(/\s*\|\s*Toph\s*$/i, "")).trim();
    } catch {
      return "";
    }
  }

  async validateHandle(handle: string): Promise<boolean> {
    try {
      const result = await this.makeRequest<string>({
        method: "GET",
        url: `/u/${encodeURIComponent(handle)}`,
        responseType: "text",
      }, handle);

      return !result.error && !!result.data && !!result.data.match(/Problems Solved/);
    } catch {
      return false;
    }
  }
}

/**
 * `/submissions/filter` renders one `<tr id=trSubmission<id>>` per attempt with
 * six `<td>` cells: id, time, user, problem, language, verdict. Only accepted
 * rows are kept, so the feed lists solved problems.
 */
function extractRecentSubmissions(
  html: string
): NonNullable<FetcherPlatformData["recentSubmissions"]> {
  const rows =
    html.match(/<tr id=trSubmission\d+[\s\S]*?(?=<tr id=trSubmission|<\/table>)/g) || [];

  const submissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = [];
  for (const row of rows) {
    // `text-verdict-ac` covers both "Accepted" and Toph's "Passed".
    if (!/text-verdict-ac/.test(row)) continue;

    const id = row.match(/<tr id=trSubmission(\d+)/)?.[1];
    const timestamp = row.match(/data-timestamp=(\d+)/)?.[1];
    const problem = row.match(/<a href=\/p\/([^>\s]+)>([^<]*)<\/a>/);
    if (!id || !timestamp || !problem) continue;

    const cells = row.split(/<td/).slice(1).map((cell) => cell.replace(/^[^>]*>/, ""));
    const verdictIndex = cells.findIndex((cell) => /text-verdict-/.test(cell));
    const language = verdictIndex > 0 ? stripTags(cells[verdictIndex - 1]) : "";
    const verdict = stripTags(cells[verdictIndex] || "")
      .replace(/\s+on\s+test\s+\d+.*$/i, "")
      .trim();

    submissions.push({
      id: `toph-${id}`,
      name: decodeEntities(problem[2]).trim(),
      url: `https://toph.co/p/${problem[1]}`,
      verdict: verdict || "Accepted",
      language,
      submittedAt: new Date(Number(timestamp) * 1000),
    });
  }
  return submissions;
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function problemSlugFromUrl(url: string): string | null {
  const slug = url.split("/p/")[1];
  return slug ? slug.replace(/[?#].*$/, "") : null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

const TOPH_BADGE_ICONS: Record<string, string> = {  "baby-step": "🐣",
  "first-submission": "📝",
  "night-owl": "🦉",
  "say-cheese": "📸",
  "tenth-submission": "🔟",
  "problem-solver": "🧩",
  "contest-debut": "🚩",
};

/** Toph's achievements page marks earned cards between the EARNED / LOCKED tabs. */
function extractEarnedAchievements(
  html: string
): NonNullable<FetcherPlatformData["badges"]> {
  const earnedStart = html.indexOf(">EARNED<");
  if (earnedStart === -1) return [];
  const lockedStart = html.indexOf(">LOCKED<", earnedStart);
  const section = html.slice(earnedStart, lockedStart === -1 ? undefined : lockedStart);

  const badges: NonNullable<FetcherPlatformData["badges"]> = [];
  for (const card of section.split(/<div class=achievements__card /).slice(1)) {
    const slug = card.match(/id=achievement-([a-z0-9-]+)/)?.[1];
    const name = card.match(/achievements__cardtitle>([^<]+)</)?.[1]?.trim();
    if (!slug || !name) continue;

    const description =
      card.match(/achievements__carddesc[^>]*>([^<]*)</)?.[1]?.trim() || "";
    const earnedLabel =
      card
        .match(/achievements__cardearnedat[\s\S]*?Earned\s+([^<]+)</)?.[1]
        ?.trim() || "";

    badges.push({
      id: `toph-${slug}`,
      name,
      description,
      icon: TOPH_BADGE_ICONS[slug] || "🏅",
      ...(earnedLabel ? { earnedAt: parseEarnedDate(earnedLabel) } : {}),
    });
  }
  return badges;
}

/** "Apr 28, 2024" or "before May 23, 2025" → ISO date (or nothing if unparseable). */
function parseEarnedDate(label: string): string | undefined {
  const raw = label.replace(/^before\s+/i, "").trim();
  const parsed = new Date(`${raw} UTC`);
  if (!Number.isFinite(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10);
}

function createFetchError(handle: string): FetcherError {  return {
    code: "NETWORK_ERROR",
    message: `Fetch failed for ${handle}`,
    platform: "toph",
    handle,
    timestamp: new Date(),
    retryable: true,
  };
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `Toph user not found: ${handle}`,
    platform: "toph",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const tophFetcher = new TophFetcher();
