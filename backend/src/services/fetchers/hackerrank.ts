import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../../types/fetcher-types";

interface HackerRankBadge {
  badge_category?: string;
  category_name?: string | null;
  badge_name?: string;
  solved?: number;
  total_challenges?: number;
  url?: string;
}

/**
 * The old /rest/hackers/{handle}/reputation API was shut down (404 for every
 * handle). The profile page still embeds all reputation data as URL-encoded
 * JSON inside a large inline <script> payload.
 */
function extractDecodedPayload(html: string): string | null {
  const scripts = html.match(/<script[^>]*>[\s\S]*?<\/script>/g) || [];
  const big = scripts.find((s) => s.length > 100000 && s.includes("%7B"));
  if (!big) return null;
  const raw = big.replace(/<\/?script[^>]*>/g, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function extractBadges(payload: string): HackerRankBadge[] {
  const objects = payload.match(/\{[^{}]*badge_category[^{}]*\}/g) || [];
  const badges: HackerRankBadge[] = [];
  for (const o of objects) {
    try {
      badges.push(JSON.parse(o) as HackerRankBadge);
    } catch {
      /* skip unparseable fragment */
    }
  }
  return badges;
}

export class HackerRankFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.hackerrank);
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

      const payload = extractDecodedPayload(result.data);
      if (!payload || !payload.includes(`"username":"${handle}"`)) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const badges = extractBadges(payload);

      // MultiDomain badges are unique cross-domain totals (e.g. Problem
      // Solving); Domain badges are per-language counts that overlap.
      const multiDomainSolved = badges
        .filter((b) => b.badge_category === "HackerBadge::MultiDomain")
        .reduce((sum, b) => sum + (b.solved || 0), 0);
      const maxDomainSolved = badges
        .filter((b) => b.badge_category === "HackerBadge::Domain")
        .reduce((max, b) => Math.max(max, b.solved || 0), 0);
      const totalSolved = multiDomainSolved > 0 ? multiDomainSolved : maxDomainSolved;

      const topics = badges
        .filter(
          (b) =>
            (b.badge_category === "HackerBadge::MultiDomain" ||
              b.badge_category === "HackerBadge::Domain") &&
            (b.solved || 0) > 0 &&
            b.badge_name
        )
        .map((b) => ({ name: b.badge_name as string, count: b.solved || 0 }));

      const levelMatch = payload.match(
        new RegExp(`"username":"${handle}"[\\s\\S]{0,600}?"level":(\\d+)`)
      );
      const level = levelMatch ? parseInt(levelMatch[1], 10) : 0;

      return {
        data: {
          totalSolved,
          rating: 0,
          maxRating: 0,
          rank: level > 0 ? `Level ${level}` : "",
          globalRank: 0,
          dayStreak: 0,
          bestStreak: 0,
          topics,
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
      const payload = extractDecodedPayload(result.data);
      return !!payload && payload.includes(`"username":"${handle}"`);
    } catch {
      return false;
    }
  }
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `HackerRank user not found: ${handle}`,
    platform: "hackerrank",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const hackerRankFetcher = new HackerRankFetcher();
