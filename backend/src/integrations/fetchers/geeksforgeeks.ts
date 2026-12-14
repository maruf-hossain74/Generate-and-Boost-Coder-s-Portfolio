import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

interface GfGArticleCount {
  score?: number;
  monthly_score?: number;
  total_problems_solved?: number;
  institute_rank?: number;
  pod_solved_current_streak?: number;
  pod_solved_longest_streak?: number;
}

/** Shape of `practiceapi` solved-problems payload; grouped by difficulty. */
interface GfGProblemEntry {
  slug?: string;
  pname?: string;
  lang?: string;
  user_subtime?: string;
}

interface GfGSubmissionsResponse {
  status?: string;
  result?: Record<string, Record<string, GfGProblemEntry>>;
}

/**
 * The old practice.geeksforgeeks.org domain is gone (308 -> 404). The current
 * profile page at geeksforgeeks.org/profile/{handle} embeds practice stats
 * (articleCount) inside a Next.js __next_f RSC payload.
 */
function extractArticleCount(html: string): GfGArticleCount | null {
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    let chunk: string;
    try {
      chunk = JSON.parse(m[1]) as string;
    } catch {
      chunk = m[1];
    }
    if (!chunk.includes('"articleCount"')) continue;
    const acMatch = chunk.match(/"articleCount":(\{[^}]*\})/);
    if (!acMatch) continue;
    try {
      return JSON.parse(acMatch[1]) as GfGArticleCount;
    } catch {
      /* keep looking */
    }
  }
  return null;
}

export class GeeksforGeeksFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.geeksforgeeks);
  }

  /** In the raw HTML the RSC payload quotes are escaped: \"username\":\"handle\" */
  private pageHasHandle(html: string, handle: string): boolean {
    return (
      html.includes(`"username":"${handle}"`) ||
      html.includes(`\\"username\\":\\"${handle}\\"`)
    );
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const result = await this.makeRequest<string>({
        method: "GET",
        url: `/profile/${handle}`,
        responseType: "text",
      }, handle);

      if (result.error || !result.data) {
        return {
          data: null,
          error: result.error || createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const html = result.data;
      if (html.includes("Page Not Found") || !this.pageHasHandle(html, handle)) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const stats = extractArticleCount(html);
      if (!stats) {
        return {
          data: null,
          error: createFetchError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const codingScore = stats.score || 0;

      // Solved practice problems. This API is POST-only, lives on a different
      // host (absolute URL overrides the profile baseURL), and returns IST
      // wall-clock times. A failure must not wipe the stats payload.
      const submissionsResult = await this.makeRequest<GfGSubmissionsResponse>(
        {
          method: "POST",
          url: "https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Origin: "https://www.geeksforgeeks.org",
            Referer: "https://www.geeksforgeeks.org/",
          },
          data: { handle },
        },
        handle
      );

      const recentSubmissions =
        submissionsResult.error || !submissionsResult.data
          ? []
          : extractRecentSubmissions(submissionsResult.data);

      const difficulty =
        submissionsResult.error || !submissionsResult.data
          ? undefined
          : extractDifficulty(submissionsResult.data);

      return {
        data: {
          totalSolved: stats.total_problems_solved || 0,
          rating: codingScore,
          maxRating: codingScore,
          rank: "",
          globalRank: stats.institute_rank || 0,
          dayStreak: stats.pod_solved_current_streak || 0,
          bestStreak: stats.pod_solved_longest_streak || 0,
          topics: [],
          submissions: [],
          ...(recentSubmissions.length > 0 ? { recentSubmissions } : {}),
          ...(difficulty ? { difficulty } : {}),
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
        url: `/profile/${handle}`,
        responseType: "text",
      }, handle);

      if (result.error || !result.data) return false;
      return this.pageHasHandle(result.data, handle);
    } catch {
      return false;
    }
  }
}

/** IST wall-clock (`2026-12-14 00:31:04`) → UTC instant. */
function parseIstTimestamp(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const ms =
    Date.UTC(+year, +month - 1, +day, +hour, +minute, +second) - 5.5 * 60 * 60 * 1000;
  return new Date(ms);
}

/**
 * GFG reports solved problems grouped by difficulty bucket (School, Basic,
 * Easy, Medium, Hard). The portfolio graph only has three buckets, so the
 * easier tiers are folded into "easy".
 */
function extractDifficulty(
  response: GfGSubmissionsResponse
): FetcherPlatformData["difficulty"] {
  const counts: Record<string, number> = {};
  for (const [bucket, problems] of Object.entries(response.result || {})) {
    counts[bucket.trim().toLowerCase()] = Object.keys(problems || {}).length;
  }

  const easy =
    (counts.school || 0) + (counts.basic || 0) + (counts.easy || 0);
  const medium = counts.medium || 0;
  const hard = counts.hard || 0;

  if (easy + medium + hard === 0) return undefined;
  return { easy, medium, hard };
}

/** Newest solved problems across the difficulty buckets, max 60. */
function extractRecentSubmissions(
  response: GfGSubmissionsResponse
): NonNullable<FetcherPlatformData["recentSubmissions"]> {
  const seen = new Set<string>();
  const submissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = [];

  for (const problems of Object.values(response.result || {})) {
    for (const [id, problem] of Object.entries(problems || {})) {
      if (!id || seen.has(id)) continue;
      if (!problem.slug || !problem.pname || !problem.user_subtime) continue;

      const submittedAt = parseIstTimestamp(problem.user_subtime);
      if (!submittedAt || !Number.isFinite(submittedAt.getTime())) continue;

      seen.add(id);
      submissions.push({
        id: `gfg-${id}`,
        name: decodeEntities(problem.pname).trim(),
        url: `https://www.geeksforgeeks.org/problems/${problem.slug}/${id}`,
        verdict: "Solved",
        language: problem.lang || "",
        submittedAt,
      });
    }
  }

  return submissions
    .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())
    .slice(0, 60);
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

function createFetchError(handle: string): FetcherError {
  return {
    code: "PARSE_ERROR",
    message: `Could not parse GeeksforGeeks profile data for ${handle}`,
    platform: "geeksforgeeks",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `GeeksforGeeks user not found: ${handle}`,
    platform: "geeksforgeeks",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const geeksforGeeksFetcher = new GeeksforGeeksFetcher();
