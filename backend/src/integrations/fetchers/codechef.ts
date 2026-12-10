import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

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

function createFetchError(handle: string, message = "Fetch failed"): FetcherError {
  return {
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