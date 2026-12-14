import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

interface CodeforcesUserInfoResponse {
  status: string;
  result: Array<{
    handle: string;
    rating: number;
    maxRating: number;
    rank: string;
    contribution: number;
    friendOfCount: number;
  }>;
}

interface CodeforcesUserStatusResponse {
  status: string;
  result: Array<{
    id: number;
    verdict: string;
    programmingLanguage?: string;
    problem: {
      contestId: number;
      index: string;
      name: string;
      tags: string[];
    };
    creationTimeSeconds: number;
  }>;
}

interface CodeforcesUserRatingResponse {
  status: string;
  result: Array<{
    contestId: number;
    contestName: string;
    handle: string;
    rank: number;
    ratingUpdateTimeSeconds: number;
    oldRating: number;
    newRating: number;
  }>;
}

/** Codeforces returns at most 10 000 submissions per user.status page. */
const SUBMISSION_PAGE_SIZE = 10_000;
const MAX_SUBMISSION_PAGES = 10;

const RANK_LABELS: Array<{ min: number; label: string }> = [
  { min: 3000, label: "Legendary Grandmaster" },
  { min: 2600, label: "International Grandmaster" },
  { min: 2400, label: "Grandmaster" },
  { min: 2300, label: "International Master" },
  { min: 2100, label: "Master" },
  { min: 1900, label: "Candidate Master" },
  { min: 1600, label: "Expert" },
  { min: 1400, label: "Specialist" },
  { min: 1200, label: "Pupil" },
  { min: 0, label: "Newbie" },
];

function getRankLabel(rating: number): string {
  for (const { min, label } of RANK_LABELS) {
    if (rating >= min) return label;
  }
  return "Newbie";
}

export class CodeforcesFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.codeforces);
  }

  async fetch(handle: string, userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const [infoRes, statusRes, ratingRes] = await Promise.all([
        this.makeRequest<CodeforcesUserInfoResponse>({
          method: "GET",
          url: `/user.info?handles=${handle}`,
        }, handle),
        this.makeRequest<CodeforcesUserStatusResponse>({
          method: "GET",
          url: `/user.status?handle=${handle}&from=1&count=10000`,
        }, handle),
        this.makeRequest<CodeforcesUserRatingResponse>({
          method: "GET",
          url: `/user.rating?handle=${handle}`,
        }, handle).catch(() => ({ data: null, error: null, retries: 0, durationMs: 0 })),
      ]);

      if (infoRes.error || !infoRes.data || infoRes.data.status !== "OK") {
        return {
          data: null,
          error: infoRes.error || createNotFoundError(handle),
          retries: infoRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const user = infoRes.data.result[0];
      if (!user) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: infoRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const submissions = statusRes.data?.result || [];

      // Codeforces caps a page at 10 000 submissions; keep walking older pages
      // so the heatmap carries the full history, not just the newest page.
      if (!statusRes.error && submissions.length >= SUBMISSION_PAGE_SIZE) {
        for (let page = 1; page < MAX_SUBMISSION_PAGES; page++) {
          const pageRes = await this.makeRequest<CodeforcesUserStatusResponse>(
            {
              method: "GET",
              url: `/user.status?handle=${handle}&from=${
                1 + page * SUBMISSION_PAGE_SIZE
              }&count=${SUBMISSION_PAGE_SIZE}`,
            },
            handle
          );
          // A partial history would look like "inactive years", so fail the
          // whole fetch and let the sync keep the previously stored rows.
          if (pageRes.error) {
            throw new Error(
              `Codeforces submission page ${page} failed: ${pageRes.error.message}`
            );
          }
          const batch = pageRes.data?.result || [];
          submissions.push(...batch);
          if (batch.length < SUBMISSION_PAGE_SIZE) break;
        }
      }

      const solved = new Set<string>();
      const dayCount: Record<string, number> = {};

      for (const sub of submissions) {
        // Count every attempt (WA, TLE, CE …), not only accepted ones, so the
        // heatmap reflects real activity the same way the AtCoder one does.
        const date = new Date(sub.creationTimeSeconds * 1000).toISOString().split("T")[0];
        dayCount[date] = (dayCount[date] || 0) + 1;

        if (sub.verdict === "OK") {
          solved.add(`${sub.problem.contestId}-${sub.problem.index}`);
        }
      }

      const { currentStreak, bestStreak } = this.calculateStreak(dayCount);

      const totalSolved = solved.size;
      const rating = user.rating || 0;
      const maxRating = user.maxRating || 0;

      const submissionsArr = this.normalizeSubmissions(dayCount);

      const topicsMap: Record<string, number> = {};
      for (const sub of submissions) {
        if (sub.verdict === "OK" && sub.problem.tags) {
          for (const tag of sub.problem.tags) {
            topicsMap[tag] = (topicsMap[tag] || 0) + 1;
          }
        }
      }
      const topics = Object.entries(topicsMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

      // Newest accepted solves for the portfolio "Submissions" feed.
      const recentSubmissions = [...submissions]
        .filter((sub) => sub.verdict === "OK")
        .sort((a, b) => b.creationTimeSeconds - a.creationTimeSeconds)
        .slice(0, 120)
        .map((sub) => ({
          id: String(sub.id),
          name: sub.problem.name || `${sub.problem.index}`,
          url: sub.problem.contestId
            ? `https://codeforces.com/contest/${sub.problem.contestId}/problem/${sub.problem.index}`
            : "https://codeforces.com/problemset",
          verdict: formatCodeforcesVerdict(sub.verdict),
          language: sub.programmingLanguage || "",
          submittedAt: new Date(sub.creationTimeSeconds * 1000),
        }));

      let ratingHistory: Array<{
        date: Date;
        rating: number;
        contestName?: string;
        contestUrl?: string;
      }> = [];
      try {
        const ratingData = ratingRes.data?.result || [];
        if (ratingData.length > 0) {
          ratingHistory = ratingData.map((entry) => ({
            date: new Date(entry.ratingUpdateTimeSeconds * 1000),
            rating: entry.newRating,
            contestName: entry.contestName,
            contestUrl: entry.contestId
              ? `https://codeforces.com/contest/${entry.contestId}`
              : undefined,
          }));
        }
      } catch (e) {
        console.warn(`[Codeforces] Failed to parse rating history for ${handle}:`, e);
      }

      return {
        data: {
          totalSolved,
          rating,
          maxRating,
          rank: getRankLabel(rating),
          globalRank: 0,
          dayStreak: currentStreak,
          bestStreak,
          topics,
          submissions: submissionsArr,
          recentSubmissions,
          ratingHistory,
        },
        error: null,
        retries: Math.max(infoRes.retries, statusRes.retries, ratingRes.retries),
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
      const result = await this.makeRequest<CodeforcesUserInfoResponse>({
        method: "GET",
        url: `/user.info?handles=${handle}`,
      }, handle);

      return !result.error && result.data?.status === "OK" && result.data.result.length > 0;
    } catch {
      return false;
    }
  }
}

function formatCodeforcesVerdict(verdict?: string): string {
  if (!verdict) return "";
  const labels: Record<string, string> = {
    OK: "Accepted",
    WRONG_ANSWER: "Wrong Answer",
    TIME_LIMIT_EXCEEDED: "Time Limit Exceeded",
    MEMORY_LIMIT_EXCEEDED: "Memory Limit Exceeded",
    RUNTIME_ERROR: "Runtime Error",
    COMPILATION_ERROR: "Compilation Error",
    PRESENTATION_ERROR: "Presentation Error",
    IDLENESS_LIMIT_EXCEEDED: "Idleness Limit Exceeded",
    SECURITY_VIOLATED: "Security Violated",
    CRASHED: "Crashed",
    CHALLENGE_FAILED: "Challenge Failed",
    SKIPPED: "Skipped",
    PARTIAL: "Partial",
    REJECTED: "Rejected",
    TESTING: "Testing",
  };
  return labels[verdict] || verdict.replace(/_/g, " ");
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `Codeforces user not found: ${handle}`,
    platform: "codeforces",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const codeforcesFetcher = new CodeforcesFetcher();