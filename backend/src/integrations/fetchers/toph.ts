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

export class TophFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.toph);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const page = await this.makeRequest<string>({
        method: "GET",
        url: `/u/${encodeURIComponent(handle)}`,
        responseType: "text",
      }, handle);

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

function createFetchError(handle: string): FetcherError {
  return {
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
