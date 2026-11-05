import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../../types/fetcher-types";

interface GfGArticleCount {
  score?: number;
  monthly_score?: number;
  total_problems_solved?: number;
  institute_rank?: number;
  pod_solved_current_streak?: number;
  pod_solved_longest_streak?: number;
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
