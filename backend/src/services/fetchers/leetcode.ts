import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../../types/fetcher-types";

interface LeetCodeProfileResponse {
  data: {
    matchedUser: {
      username: string;
      submitStats: {
        acSubmissionNum: Array<{ difficulty: string; count: number }>;
      };
      profile: {
        ranking: number;
        reputation: number;
      } | null;
    } | null;
    userContestRanking: {
      rating: number;
      attendedContestsCount: number;
      globalRanking: number;
    } | null;
  };
}

interface LeetCodeCalendarResponse {
  data: {
    matchedUser: {
      submissionCalendar: string;
    } | null;
  };
}

interface LeetCodeHistoryResponse {
  data: {
    userContestRankingHistory: Array<{
      attended: boolean;
      rating: number;
      contest: { startTime: number };
    }>;
  };
}

export class LeetCodeFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.leetcode);
  }

  async fetch(handle: string, userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const [profileRes, calendarRes, historyRes] = await Promise.all([
        this.makeRequest<LeetCodeProfileResponse>({
          method: "POST",
          url: "",
          data: {
            query: `
              query($username:String!) {
                matchedUser(username:$username) {
                  username
                  submitStats: submitStatsGlobal {
                    acSubmissionNum {
                      difficulty
                      count
                    }
                  }
                  profile {
                    ranking
                    reputation
                  }
                }
                userContestRanking(username:$username) {
                  rating
                  attendedContestsCount
                  globalRanking
                }
              }
            `,
            variables: { username: handle },
          },
        }, handle),
        this.makeRequest<LeetCodeCalendarResponse>({
          method: "POST",
          url: "",
          data: {
            query: `
              query($username:String!) {
                matchedUser(username:$username) {
                  submissionCalendar
                }
              }
            `,
            variables: { username: handle },
          },
        }, handle),
        this.makeRequest<LeetCodeHistoryResponse>({
          method: "POST",
          url: "",
          data: {
            query: `
              query($username:String!) {
                userContestRankingHistory(username:$username) {
                  attended
                  rating
                  contest {
                    startTime
                  }
                }
              }
            `,
            variables: { username: handle },
          },
        }, handle),
      ]);

      if (profileRes.error || !profileRes.data?.data?.matchedUser) {
        return {
          data: null,
          error: profileRes.error || createNotFoundError(handle),
          retries: profileRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const matchedUser = profileRes.data.data.matchedUser;
      const contestRanking = profileRes.data.data.userContestRanking ?? { rating: 0, globalRanking: 0 };

      const acSubmissionNum = matchedUser.submitStats?.acSubmissionNum || [];
      const totalSolved = acSubmissionNum
        .filter((s) => s.difficulty !== "All")
        .reduce((sum, s) => sum + s.count, 0);

      const rating = contestRanking.rating || 0;
      const globalRank = contestRanking.globalRanking || 0;

      const topics = [
        { name: "Easy", count: acSubmissionNum.find((s) => s.difficulty === "Easy")?.count || 0 },
        { name: "Medium", count: acSubmissionNum.find((s) => s.difficulty === "Medium")?.count || 0 },
        { name: "Hard", count: acSubmissionNum.find((s) => s.difficulty === "Hard")?.count || 0 },
      ];
      const difficulty = {
        easy: topics[0].count,
        medium: topics[1].count,
        hard: topics[2].count,
      };

      let submissions: Array<{ date: string; count: number }> = [];
      let ratingHistory: Array<{ date: Date; rating: number }> = [];

      try {
        const calendarRaw = calendarRes.data?.data?.matchedUser?.submissionCalendar;
        if (calendarRaw) {
          const calendar = JSON.parse(calendarRaw);
          submissions = Object.entries(calendar).map(([ts, count]) => ({
            date: new Date(parseInt(ts) * 1000).toISOString().split("T")[0],
            count: count as number,
          }));
        }
      } catch (e) {
        console.warn(`[LeetCode] Failed to parse submission calendar for ${handle}:`, e);
      }

      try {
        const rankingHistory = historyRes.data?.data?.userContestRankingHistory || [];
        if (rankingHistory.length > 0) {
          ratingHistory = rankingHistory
            .filter((entry) => entry.attended && entry.rating > 0)
            .map((entry) => ({
              date: new Date(entry.contest.startTime * 1000),
              rating: Math.round(entry.rating),
            }));
        }
      } catch (e) {
        console.warn(`[LeetCode] Failed to parse rating history for ${handle}:`, e);
      }

      return {
        data: {
          totalSolved,
          rating: Math.round(rating),
          maxRating: Math.round(rating),
          rank: matchedUser.profile?.ranking ? `#${matchedUser.profile.ranking}` : "",
          globalRank,
          dayStreak: 0,
          bestStreak: 0,
          topics,
          submissions,
          ratingHistory,
          difficulty,
        },
        error: null,
        retries: Math.max(profileRes.retries, calendarRes.retries, historyRes.retries),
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
      const result = await this.makeRequest<LeetCodeProfileResponse>({
        method: "POST",
        url: "",
        data: {
          query: `
            query($username:String!) {
              matchedUser(username:$username) {
                username
              }
            }
          `,
          variables: { username: handle },
        },
      }, handle);

      return !result.error && !!result.data?.data?.matchedUser;
    } catch {
      return false;
    }
  }
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `LeetCode user not found: ${handle}`,
    platform: "leetcode",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const leetCodeFetcher = new LeetCodeFetcher();