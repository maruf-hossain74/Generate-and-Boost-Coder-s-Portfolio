import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

/** Unofficial AtCoder Problems API (kenkoooo) — submissions and solved count. */
const KENKOO_API = "https://kenkoooo.com/atcoder/atcoder-api/v3";
const SUBMISSION_PAGE_SIZE = 500;
const MAX_SUBMISSION_PAGES = 200;
/** Full submission history is expensive; reuse it for a few hours between syncs. */
const SUBMISSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Newest attempts are cheap to re-read and feed the portfolio submissions list. */
const RECENT_WINDOW_DAYS = 90;
const ATCODER_PROBLEM_TITLES_URL = "https://kenkoooo.com/atcoder/resources/problems.json";
const PROBLEM_TITLE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let problemTitleCache: { fetchedAt: number; titles: Map<string, string> } | null = null;

interface AtCoderHistoryEntry {
  IsRated: boolean;
  Place: number;
  OldRating: number;
  NewRating: number;
  ContestScreenName: string;
  ContestName: string;
  ContestNameEn?: string;
  StartTime: string;
  EndTime: string;
}

interface KenkooSubmission {
  id: number;
  epoch_second: number;
  problem_id: string;
  contest_id: string;
  result: string;
  language?: string;
}

interface KenkooRankResponse {
  count: number;
  rank: number;
}

interface SubmissionSnapshot {
  fetchedAt: number;
  dayCount: Record<string, number>;
}

const submissionCache = new Map<string, SubmissionSnapshot>();

export class AtCoderFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.atcoder);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const [profileRes, historyRes, acRankRes] = await Promise.all([
        // The profile page is still the reliable "does this user exist" check
        // and a fallback source when the JSON endpoints misbehave.
        this.makeRequest<string>(
          {
            method: "GET",
            url: `/users/${handle}`,
            responseType: "text",
          },
          handle
        ),
        this.makeRequest<AtCoderHistoryEntry[]>(
          {
            method: "GET",
            url: `/users/${handle}/history/json`,
          },
          handle
        ),
        this.makeRequest<KenkooRankResponse>(
          {
            method: "GET",
            url: `${KENKOO_API}/user/ac_rank?user=${encodeURIComponent(handle)}`,
          },
          handle
        ),
      ]);

      if (profileRes.error || !profileRes.data) {
        return {
          data: null,
          error: profileRes.error || createFetchError(handle),
          retries: profileRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const html = profileRes.data;
      if (html.includes("Not Found")) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: profileRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      // Rated contests only — unrated participations would just flatten the curve.
      const history = (
        !historyRes.error && Array.isArray(historyRes.data) ? historyRes.data : []
      ).filter((entry) => entry.IsRated && Number.isFinite(entry.NewRating));

      const ratingHistory = history.map((entry) => {
        // ContestScreenName is like "abc416.contest.atcoder.jp".
        const contestId = entry.ContestScreenName?.split(".")[0];
        return {
          date: new Date(entry.EndTime),
          rating: entry.NewRating,
          contestName: entry.ContestNameEn || entry.ContestName || undefined,
          contestUrl: contestId ? `https://atcoder.jp/contests/${contestId}` : undefined,
        };
      });

      // Fetched before anything else can fail so a kenkoooo outage never
      // reports a bogus zero streak.
      const dayCount = await this.getSubmissionDayCount(handle);
      const recent = await this.getRecentSubmissions(handle);
      const { currentStreak, bestStreak } = this.calculateStreak(dayCount);

      const titles = recent.length > 0 ? await this.getProblemTitles(handle) : new Map<string, string>();
      const recentSubmissions = recent.map((submission) => ({
        id: String(submission.id),
        name: titles.get(submission.problem_id) || submission.problem_id,
        url: `https://atcoder.jp/contests/${submission.contest_id}/tasks/${submission.problem_id}`,
        verdict: formatAtCoderVerdict(submission.result),
        language: submission.language || "",
        submittedAt: new Date(submission.epoch_second * 1000),
      }));
      const submissions = Object.entries(dayCount)
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));

      // Rating values: prefer the official history, fall back to the profile page.
      let rating = 0;
      let maxRating = 0;
      if (history.length > 0) {
        for (const entry of history) {
          maxRating = Math.max(maxRating, entry.NewRating);
        }
        const latest = history.reduce((a, b) =>
          new Date(a.EndTime) >= new Date(b.EndTime) ? a : b
        );
        rating = latest.NewRating;
      } else {
        const ratingMatch = html.match(/<th[^>]*>Rating<\/th>\s*<td[^>]*>(\d+)/);
        if (ratingMatch) rating = parseInt(ratingMatch[1], 10);
        const maxRatingMatch = html.match(/<th[^>]*>Highest Rating<\/th>\s*<td[^>]*>(\d+)/);
        if (maxRatingMatch) maxRating = parseInt(maxRatingMatch[1], 10);
      }

      // Unique accepted problems; the page scrape is the fallback.
      let totalSolved = 0;
      if (!acRankRes.error && typeof acRankRes.data?.count === "number") {
        totalSolved = acRankRes.data.count;
      } else {
        const solvedMatch = html.match(/<th[^>]*>Accepted<\/th>\s*<td[^>]*>(\d+)/);
        if (solvedMatch) totalSolved = parseInt(solvedMatch[1], 10);
      }

      return {
        data: {
          totalSolved,
          rating,
          maxRating,
          rank: rankOf(rating),
          globalRank: 0,
          dayStreak: currentStreak,
          bestStreak,
          topics: [],
          submissions,
          recentSubmissions,
          ratingHistory,
        },
        error: null,
        retries: Math.max(profileRes.retries, historyRes.retries, acRankRes.retries),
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

  /**
   * Full submission history aggregated per UTC day (matches the portfolio
   * heatmap). Pages of 500 are requested until exhausted; cached so the
   * 30-minute sync cron does not re-download a heavy user's history.
   */
  private async getSubmissionDayCount(handle: string): Promise<Record<string, number>> {
    const cacheKey = handle.toLowerCase();
    const cached = submissionCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < SUBMISSION_CACHE_TTL_MS) {
      return cached.dayCount;
    }

    const dayCount: Record<string, number> = {};
    const seen = new Set<number>();
    let from = 0;

    for (let page = 0; page < MAX_SUBMISSION_PAGES; page++) {
      const res = await this.makeRequest<KenkooSubmission[]>(
        {
          method: "GET",
          url: `${KENKOO_API}/user/submissions?user=${encodeURIComponent(handle)}&from_second=${from}`,
        },
        handle
      );

      // Don't publish a partial history: throwing makes the whole fetch fail
      // and leaves previously synced streaks intact.
      if (res.error) {
        throw new Error(`AtCoder submissions fetch failed: ${res.error.message}`);
      }

      const batch = Array.isArray(res.data) ? res.data : [];
      if (batch.length === 0) break;

      let added = 0;
      let newest = from;
      for (const submission of batch) {
        if (seen.has(submission.id)) continue;
        seen.add(submission.id);
        added++;
        const date = new Date(submission.epoch_second * 1000).toISOString().slice(0, 10);
        dayCount[date] = (dayCount[date] || 0) + 1;
        if (submission.epoch_second > newest) newest = submission.epoch_second;
      }

      if (added === 0 || batch.length < SUBMISSION_PAGE_SIZE) break;
      // from_second is inclusive; dedupe above prevents double counting, and
      // +1 guarantees forward progress if a whole page shares one timestamp.
      const nextFrom = newest > from ? newest : from + 1;
      if (nextFrom <= from) break;
      from = nextFrom;
    }

    submissionCache.set(cacheKey, { fetchedAt: Date.now(), dayCount });
    return dayCount;
  }

  /** Newest attempts in the recent window, newest first (max 120). */
  private async getRecentSubmissions(handle: string): Promise<KenkooSubmission[]> {
    const from = Math.floor(Date.now() / 1000) - RECENT_WINDOW_DAYS * 86400;
    const res = await this.makeRequest<KenkooSubmission[]>(
      {
        method: "GET",
        url: `${KENKOO_API}/user/submissions?user=${encodeURIComponent(handle)}&from_second=${from}`,
      },
      handle
    );
    if (res.error || !Array.isArray(res.data)) return [];
    // The feed only lists solved problems: keep AC attempts before capping.
    return res.data
      .filter((submission) => submission.result === "AC")
      .sort((a, b) => b.epoch_second - a.epoch_second)
      .slice(0, 120);
  }

  /** problem_id → title map; the resource file is ~1.2 MB, so cache it a day. */
  private async getProblemTitles(handle: string): Promise<Map<string, string>> {
    if (
      problemTitleCache &&
      Date.now() - problemTitleCache.fetchedAt < PROBLEM_TITLE_CACHE_TTL_MS
    ) {
      return problemTitleCache.titles;
    }

    const res = await this.makeRequest<Array<{ id: string; title?: string; name?: string }>>(
      { method: "GET", url: ATCODER_PROBLEM_TITLES_URL },
      handle
    );
    const titles = new Map<string, string>();
    for (const problem of res.data || []) {
      if (!problem.id) continue;
      titles.set(problem.id, problem.title || problem.name || problem.id);
    }
    if (titles.size > 0) {
      problemTitleCache = { fetchedAt: Date.now(), titles };
    } else if (problemTitleCache) {
      return problemTitleCache.titles;
    }
    return titles;
  }

  async validateHandle(handle: string): Promise<boolean> {
    try {
      const result = await this.makeRequest<string>(
        {
          method: "GET",
          url: `/users/${handle}`,
          responseType: "text",
        },
        handle
      );

      return !result.error && !!result.data && !result.data.includes("Not Found");
    } catch {
      return false;
    }
  }
}

const ATCODER_VERDICTS: Record<string, string> = {
  AC: "Accepted",
  WA: "Wrong Answer",
  TLE: "Time Limit Exceeded",
  MLE: "Memory Limit Exceeded",
  OLE: "Output Limit Exceeded",
  RE: "Runtime Error",
  CE: "Compilation Error",
  WJ: "Waiting",
  IE: "Internal Error",
};

function formatAtCoderVerdict(result: string): string {
  return ATCODER_VERDICTS[result] || result;
}

/** AtCoder rank color derived from the current rating. */
function rankOf(rating: number): string {
  if (rating >= 2800) return "Red";
  if (rating >= 2400) return "Orange";
  if (rating >= 2000) return "Yellow";
  if (rating >= 1600) return "Blue";
  if (rating >= 1200) return "Cyan";
  if (rating >= 800) return "Green";
  if (rating >= 400) return "Brown";
  return "Gray";
}

function createFetchError(handle: string): FetcherError {
  return {
    code: "NETWORK_ERROR",
    message: `Fetch failed for ${handle}`,
    platform: "atcoder",
    handle,
    timestamp: new Date(),
    retryable: true,
  };
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `AtCoder user not found: ${handle}`,
    platform: "atcoder",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const atCoderFetcher = new AtCoderFetcher();
