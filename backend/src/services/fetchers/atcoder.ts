import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../../types/fetcher-types";

export class AtCoderFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.atcoder);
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
      if (html.includes("Not Found")) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      // Rating
      let rating = 0;
      const ratingMatch = html.match(/<th[^>]*>Rating<\/th>\s*<td[^>]*>(\d+)/);
      if (ratingMatch) {
        rating = parseInt(ratingMatch[1]);
      }

      // Max Rating
      let maxRating = 0;
      const maxRatingMatch = html.match(/<th[^>]*>Highest Rating<\/th>\s*<td[^>]*>(\d+)/);
      if (maxRatingMatch) {
        maxRating = parseInt(maxRatingMatch[1]);
      }

      // Rank based on rating
      let rank = "";
      if (rating >= 2800) rank = "Red";
      else if (rating >= 2400) rank = "Orange";
      else if (rating >= 2000) rank = "Yellow";
      else if (rating >= 1600) rank = "Blue";
      else if (rating >= 1200) rank = "Cyan";
      else if (rating >= 800) rank = "Green";
      else if (rating >= 400) rank = "Brown";
      else rank = "Gray";

      // Total Solved
      let totalSolved = 0;
      const solvedMatch = html.match(/<th[^>]*>Accepted<\/th>\s*<td[^>]*>(\d+)/);
      if (solvedMatch) {
        totalSolved = parseInt(solvedMatch[1]);
      }

      return {
        data: {
          totalSolved,
          rating,
          maxRating,
          rank,
          globalRank: 0,
          dayStreak: 0,
          bestStreak: 0,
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
        url: `/users/${handle}`,
        responseType: "text",
      }, handle);

      return !result.error && !!result.data && !result.data.includes("Not Found");
    } catch {
      return false;
    }
  }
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