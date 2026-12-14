import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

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
      badges?: Array<{
        id: string;
        displayName: string;
        icon?: string;
        creationDate?: string;
      }> | null;
    } | null;
    /**
     * Root-level accepted-submissions field. The mixed `recentSubmissionList`
     * is not used: the feed lists solved problems only.
     */
    recentAcSubmissionList?: Array<{
      id: string;
      title: string;
      titleSlug: string;
      timestamp: string;
    }> | null;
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
      contest: { startTime: number; title: string; titleSlug: string };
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
                  badges {
                    id
                    displayName
                    icon
                    creationDate
                  }
                }
                recentAcSubmissionList(username:$username, limit: 20) {
                  id
                  title
                  titleSlug
                  timestamp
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
                    title
                    titleSlug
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

      const profileBadges: NonNullable<FetcherPlatformData["badges"]> = (
        matchedUser.badges || []
      )
        .filter((b) => b.displayName)
        .map((b) => ({
          id: `leetcode-${b.id}`,
          name: b.displayName,
          description: b.creationDate ? `Earned ${b.creationDate}` : "LeetCode badge",
          icon: "🏅",
          imageUrl: b.icon || undefined,
          earnedAt: b.creationDate || undefined,
        }));

      // `recentAcSubmissionList` only returns accepted solves, so the feed
      // stays free of failed attempts without shrinking below the 20-row limit.
      const recentSubmissions = (profileRes.data.data.recentAcSubmissionList || [])
        .filter((s) => s.titleSlug && s.timestamp)
        .map((s) => ({
          id: `leetcode-${s.id}`,
          name: s.title,
          url: `https://leetcode.com/problems/${s.titleSlug}/`,
          verdict: "Accepted",
          submittedAt: new Date(Number(s.timestamp) * 1000),
        }));

      let submissions: Array<{ date: string; count: number }> = [];
      const dayCount: Record<string, number> = {};
      let streak = { currentStreak: 0, bestStreak: 0 };
      let ratingHistory: Array<{
        date: Date;
        rating: number;
        contestName?: string;
        contestUrl?: string;
      }> = [];

      try {
        const calendarRaw = calendarRes.data?.data?.matchedUser?.submissionCalendar;
        if (calendarRaw) {
          const calendar = JSON.parse(calendarRaw) as Record<string, number>;
          submissions = Object.entries(calendar)
            .filter(([, count]) => Number(count) > 0)
            .map(([ts, count]) => {
              // Calendar keys are epoch seconds at UTC midnight of each day.
              const date = new Date(parseInt(ts, 10) * 1000).toISOString().split("T")[0];
              dayCount[date] = (dayCount[date] || 0) + Number(count);
              return { date, count: Number(count) };
            });
          // LeetCode exposes no lifetime streak API; derive it from the calendar.
          streak = this.calculateStreak(dayCount);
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
              contestName: entry.contest.title,
              contestUrl: entry.contest.titleSlug
                ? `https://leetcode.com/contest/${entry.contest.titleSlug}/`
                : undefined,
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
          dayStreak: streak.currentStreak,
          bestStreak: streak.bestStreak,
          topics,
          submissions,
          recentSubmissions,
          ratingHistory,
          difficulty,
          badges: profileBadges,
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