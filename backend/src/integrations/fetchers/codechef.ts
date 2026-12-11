import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

/** Each /recent/user page carries ~12 rows; five pages ≈ 60 newest attempts. */
const RECENT_SUBMISSION_PAGES = 5;

export class CodeChefFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.codechef);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const result = await this.makeRequest<string>({
        method: "GET",
        url: `/users/${handle}`,
        responseType: "text",
      }, handle);

      if (result.error || !result.data) {
        return {
          data: null,
          error: result.error || createFetchError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const html = result.data;
      if (html.includes("Request unsuccessful")) {
        return {
          data: null,
          error: createFetchError(handle, "Request unsuccessful"),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      // Current rating
      let rating = 0;
      const ratingMatch = html.match(/rating-number[^>]*>\s*(\d+)/);
      if (ratingMatch) {
        rating = parseInt(ratingMatch[1]);
      }

      // Max / Highest rating
      let maxRating = 0;
      const maxRatingMatch = html.match(/max-rating[^>]*>\s*(\d+)/);
      if (maxRatingMatch) {
        maxRating = parseInt(maxRatingMatch[1]);
      } else {
        const highestMatch = html.match(/Highest\s+Rating[^\d]*(\d+)/i);
        if (highestMatch) {
          maxRating = parseInt(highestMatch[1]);
        }
      }

      // Stars / rank
      let rank = "";
      const starSection = html.match(/rating-star[^>]*>([\s\S]*?)<\/div>/);
      if (starSection) {
        const stars = (starSection[1].match(/&#9733;/g) || []).length;
        if (stars > 0) {
          rank = `${stars} Star`;
        }
      }

      // Total problems solved
      let totalSolved = 0;
      const solvedPatterns = [
        /Total\s+Problems\s+Solved[^\d]*(\d+)/i,
        /Problems\s+Solved[^\d]*(\d+)/i,
        /Solved[^\d]*(\d+)/i,
      ];
      for (const p of solvedPatterns) {
        const m = html.match(p);
        if (m) {
          totalSolved = parseInt(m[1]);
          break;
        }
      }

      // Global rank
      let globalRank = 0;
      const globalRankMatch = html.match(/global-rank[^>]*>\s*(\d+)<\/strong>/);
      if (globalRankMatch) {
        globalRank = parseInt(globalRankMatch[1]);
      }

      // Rating history from all_rating variable
      let ratingHistory: Array<{
        date: Date;
        rating: number;
        contestName?: string;
        contestUrl?: string;
      }> = [];
      try {
        const allRating = this.extractAllRating(html);
        if (allRating && allRating.length > 0) {
          ratingHistory = allRating;
        }
      } catch (e) {
        console.warn(`[CodeChef] Failed to parse rating history for ${handle}:`, e);
      }

      // Earned badges from the profile sidebar widget (image + tier + goal).
      const badges = extractBadges(html);

      // Recent per-problem submissions come from the profile's activity
      // endpoint (the profile page itself only renders a heat map).
      const recentSubmissions = await this.fetchRecentSubmissions(handle);

      return {
        data: {
          totalSolved,
          rating,
          maxRating,
          rank,
          globalRank,
          dayStreak: 0,
          bestStreak: 0,
          topics: [],
          submissions: [],
          ratingHistory,
          badges,
          ...(recentSubmissions ? { recentSubmissions } : {}),
        },
        error: null,
        retries: result.retries,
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

  async validateHandle(handle: string): Promise<boolean> {
    try {
      const result = await this.makeRequest<string>({
        method: "GET",
        url: `/users/${handle}`,
        responseType: "text",
      }, handle);

      return !result.error && !!result.data && !result.data.includes("Request unsuccessful");
    } catch {
      return false;
    }
  }

  /** Pulls the newest per-problem attempts; returns null if every page fails. */
  private async fetchRecentSubmissions(
    handle: string
  ): Promise<NonNullable<FetcherPlatformData["recentSubmissions"]> | null> {
    const pages = await Promise.all(
      Array.from({ length: RECENT_SUBMISSION_PAGES }, (_, page) =>
        this.makeRequest<string>(
          {
            method: "GET",
            url: `/recent/user?page=${page}&user_handle=${encodeURIComponent(handle)}`,
            responseType: "text",
            headers: {
              "X-Requested-With": "XMLHttpRequest",
              Accept: "application/json, text/plain, */*",
            },
          },
          handle
        )
      )
    );

    const successful = pages.filter((page) => !page.error && page.data);
    if (successful.length === 0) return null;

    const seen = new Set<string>();
    const submissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = [];
    for (const page of successful) {
      for (const submission of extractRecentSubmissions(page.data as string)) {
        if (seen.has(submission.id)) continue;
        seen.add(submission.id);
        submissions.push(submission);
      }
    }
    return submissions.sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
  }

  private extractAllRating(
    html: string
  ): Array<{ date: Date; rating: number; contestName?: string; contestUrl?: string }> | null {
    const startIdx = html.indexOf("var all_rating");
    if (startIdx === -1) return null;
    const bracketStart = html.indexOf("[", startIdx);
    if (bracketStart === -1) return null;
    let bracketEnd = html.indexOf("]", bracketStart) + 1;
    if (bracketEnd === 0) return null;
    let nextOpen = html.indexOf("[", bracketStart + 1);
    while (nextOpen !== -1 && nextOpen < bracketEnd) {
      bracketEnd = html.indexOf("]", bracketEnd) + 1;
      if (bracketEnd === 0) break;
      nextOpen = html.indexOf("[", nextOpen + 1);
    }
    const json = html.substring(bracketStart, bracketEnd);
    const entries = JSON.parse(json) as Array<Record<string, unknown>>;

    // CodeChef entries carry `end_date` (and getyear/getmonth/getday), not `date`.
    const history: Array<{
      date: Date;
      rating: number;
      contestName?: string;
      contestUrl?: string;
    }> = [];
    for (const entry of entries) {
      const rating = Number(entry.rating);
      if (!Number.isFinite(rating) || rating <= 0) continue;

      let date: Date;
      const endDate = typeof entry.end_date === "string" ? entry.end_date.trim() : "";
      if (endDate) {
        date = new Date(endDate.includes("T") ? endDate : `${endDate.replace(" ", "T")}Z`);
      } else {
        const year = Number(entry.getyear);
        const month = Number(entry.getmonth);
        const day = Number(entry.getday);
        date = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
      }

      if (!Number.isFinite(date.getTime())) continue;

      const contestCode = typeof entry.code === "string" ? entry.code.trim() : "";
      const contestName = typeof entry.name === "string" ? entry.name.trim() : "";
      history.push({
        date,
        rating,
        contestName: contestName || undefined,
        contestUrl: contestCode ? `https://www.codechef.com/${contestCode}` : undefined,
      });
    }
    return history;
  }
}

/** Badges sidebar widget: `<div class='badge'>` with an image, title and goal. */
function extractBadges(html: string): NonNullable<FetcherPlatformData["badges"]> {
  const start = html.indexOf("<h4>Badges</h4>");
  if (start === -1) return [];
  const end = html.indexOf("</aside>", start);
  const section = html.slice(start, end === -1 ? start + 15000 : end);

  const badges: NonNullable<FetcherPlatformData["badges"]> = [];
  const pattern =
    /<div class='badge'>[\s\S]*?<img src='([^']+)'[^>]*?alt='([^']*)'[\s\S]*?<p class='badge__title'>([^<]+)<\/p>[\s\S]*?<p class='badge__description'>([\s\S]*?)<\/p>/g;

  for (const match of section.matchAll(pattern)) {
    const name = decodeEntities(match[3].trim());
    const description = decodeEntities(
      match[4].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
    );
    const tier = name.match(/-\s*(Diamond|Gold|Silver|Bronze)\s+Badge/i)?.[1];
    badges.push({
      id: `codechef-${slugify(name)}`,
      name,
      description,
      imageUrl: match[1],
      ...(tier ? { tier } : {}),
    });
  }
  return badges;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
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

const CODECHEF_STATUS_LABELS: Record<string, string> = {
  accepted: "Accepted",
  "wrong answer": "Wrong Answer",
  "time limit exceeded": "Time Limit Exceeded",
  "runtime error": "Runtime Error",
  "compilation error": "Compilation Error",
  "partially accepted": "Partially Accepted",
  "internal error": "Internal Error",
};

const LANGUAGE_PATTERN =
  /^(c\+\+|c|cc|gcc|java|python|pypy|go|rust|javascript|typescript|kotlin|swift|ruby|php|perl|haskell|scala|dart|pascal|c#|f#)\b/i;

/**
 * `/recent/user` returns JSON whose `content` is the profile activity table
 * (Time | Problem | Result | Lang | Solution). Times are IST.
 */
function extractRecentSubmissions(
  raw: string
): NonNullable<FetcherPlatformData["recentSubmissions"]> {
  let content = "";
  try {
    content = (JSON.parse(raw) as { content?: string }).content || "";
  } catch {
    return [];
  }

  const submissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = [];
  for (const row of content.split("<tr").slice(1)) {
    const time = row.match(
      /title='(\d{1,2}):(\d{2}) (AM|PM) (\d{2})\/(\d{2})\/(\d{2})'/
    );
    const code = row.match(/href='\/problems\/([^']+)'/)?.[1];
    if (!time || !code) continue;

    const [, rawHour, rawMinute, meridiem, rawDay, rawMonth, rawYear] = time;
    let hour = parseInt(rawHour, 10);
    if (meridiem === "PM" && hour !== 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    const timestamp =
      Date.UTC(
        2000 + parseInt(rawYear, 10),
        parseInt(rawMonth, 10) - 1,
        parseInt(rawDay, 10),
        hour,
        parseInt(rawMinute, 10)
      ) -
      5.5 * 60 * 60 * 1000;

    const rawStatus = row.match(/<span title='([^']+)'[^>]*><img/)?.[1] || "";
    const status = decodeEntities(rawStatus).toLowerCase().replace(/\s+/g, " ").trim();
    const language =
      [...row.matchAll(/<td[^>]*title='([^']*)'/g)]
        .map((m) => decodeEntities(m[1]))
        .find((value) => LANGUAGE_PATTERN.test(value)) || "";

    submissions.push({
      id: `codechef-${code}-${timestamp}-${status}-${language}`,
      name: code,
      url: `https://www.codechef.com/problems/${encodeURIComponent(code)}`,
      verdict: CODECHEF_STATUS_LABELS[status] || (status ? status.replace(/\b\w/g, (c) => c.toUpperCase()) : ""),
      language,
      submittedAt: new Date(timestamp),
    });
  }
  return submissions;
}

function createFetchError(handle: string, message = "Fetch failed"): FetcherError {  return {
    code: "NETWORK_ERROR",
    message: `${message} for ${handle}`,
    platform: "codechef",
    handle,
    timestamp: new Date(),
    retryable: true,
  };
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `CodeChef user not found: ${handle}`,
    platform: "codechef",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const codeChefFetcher = new CodeChefFetcher();