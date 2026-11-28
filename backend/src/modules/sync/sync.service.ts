import prisma from "../../db/prisma";
import { getFetcher } from "../../integrations/fetchers/index";
import { SyncUserResult, SyncAllResult, FetcherPlatformData } from "../../integrations/fetcher.types";

const PLATFORM_RATING_FIELDS = {
  codeforces: { current: "currentCfRating", max: "maxCfRating" },
  leetcode: { current: "currentLcRating", max: "maxLcRating" },
  codechef: { current: "currentCcRating", max: "maxCcRating" },
  hackerrank: { current: "currentHrRating", max: "maxHrRating" },
  atcoder: { current: "currentAtRating", max: "maxAtRating" },
  geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
  toph: { current: "currentTophRating", max: "maxTophRating" },
} as const;

type PlatformKey = keyof typeof PLATFORM_RATING_FIELDS;

export async function syncUser(userId: string): Promise<SyncUserResult> {
  const startTime = Date.now();

  try {
    const [connections, existingStats] = await Promise.all([
      prisma.platformConnection.findMany({
        where: { userId, isConnected: true },
      }),
      prisma.userStats.findUnique({ where: { userId } }),
    ]);

    if (connections.length === 0) {
      return {
        userId,
        success: true,
        platformsSynced: 0,
        error: null,
        durationMs: Date.now() - startTime,
      };
    }

    let totalSolved = 0;
    let maxStreak = 0;
    let currentStreak = 0;

    // Column-keyed maps (valid Prisma UserStats field names)
    const currentRatingColumns: Record<string, number> = {};
    const maxRatingColumns: Record<string, number> = {};
    // Platform-keyed map stored as the platformRatings JSON column
    const platformRatings: Record<string, number> = {};

    const existingDifficulty = (existingStats?.difficultySplit as Record<string, number>) || {};
    const difficultySplit: Record<string, number> = {
      easy: existingDifficulty.easy || 0,
      medium: existingDifficulty.medium || 0,
      hard: existingDifficulty.hard || 0,
    };

    const allSubmissions: Array<{
      userId: string;
      platform: string;
      date: Date;
      count: number;
    }> = [];

    const ratingHistoryEntries: Array<{
      userId: string;
      platform: string;
      date: Date;
      rating: number;
    }> = [];

    let platformsSynced = 0;

    for (const conn of connections) {
      const fetcher = getFetcher(conn.platform);
      if (!fetcher) {
        console.warn(`No fetcher found for platform: ${conn.platform}`);
        continue;
      }

      const result = await fetcher.fetch(conn.handle, userId);

      if (result.error) {
        console.error(`[Sync] Fetcher error for ${conn.platform}/${conn.handle}:`, result.error);
        continue;
      }

      if (!result.data) {
        console.warn(`[Sync] No data returned for ${conn.platform}/${conn.handle}`);
        continue;
      }

      const data: FetcherPlatformData = result.data;
      platformsSynced++;

      // Update platform ratings (column-keyed + platform-keyed)
      if (conn.platform in PLATFORM_RATING_FIELDS) {
        const fields = PLATFORM_RATING_FIELDS[conn.platform as PlatformKey];
        const current = data.rating || 0;
        currentRatingColumns[fields.current] = current;
        maxRatingColumns[fields.max] = Math.max(
          (existingStats?.[fields.max] as number) || 0,
          conn.maxRating || 0,
          data.maxRating || 0
        );
        platformRatings[conn.platform] = current;
      }

      // LeetCode (and future fetchers) may report an Easy/Medium/Hard split
      if (data.difficulty) {
        difficultySplit.easy = data.difficulty.easy || 0;
        difficultySplit.medium = data.difficulty.medium || 0;
        difficultySplit.hard = data.difficulty.hard || 0;
      }

      totalSolved += data.totalSolved || 0;
      currentStreak = Math.max(currentStreak, data.dayStreak || 0);
      maxStreak = Math.max(maxStreak, data.bestStreak || 0);

      // Collect submissions for batch insert
      if (data.submissions && data.submissions.length > 0) {
        for (const sub of data.submissions) {
          allSubmissions.push({
            userId,
            platform: conn.platform,
            date: new Date(sub.date),
            count: sub.count,
          });
        }
      }

      // Collect rating history
      if (data.ratingHistory && data.ratingHistory.length > 0) {
        for (const rh of data.ratingHistory) {
          ratingHistoryEntries.push({
            userId,
            platform: conn.platform,
            date: rh.date,
            rating: rh.rating,
          });
        }
      }

      // Update platform connection with current rating + standing
      await prisma.platformConnection.update({
        where: { id: conn.id },
        data: {
          totalSolved: data.totalSolved || 0,
          topics: (data.topics || []).slice(0, 20).map(t => t.name),
          topicStats: (data.topics || []).slice(0, 20),
          dayStreak: data.dayStreak || 0,
          bestStreak: data.bestStreak || 0,
          lastSyncedAt: new Date(),
          rating: data.rating || 0,
          maxRating: Math.max(conn.maxRating || 0, data.maxRating || 0),
          rankLabel: data.rank || "",
          rankPosition: data.globalRank || 0,
        },
      });

      // Current day rating history
      if (data.rating && data.rating > 0) {
        ratingHistoryEntries.push({
          userId,
          platform: conn.platform,
          date: new Date(),
          rating: data.rating,
        });
      }
    }

    // Batch insert submissions using createMany with skipDuplicates
    if (allSubmissions.length > 0) {
      try {
        await prisma.dailySubmission.createMany({
          data: allSubmissions,
          skipDuplicates: true,
        });
      } catch (e) {
        console.error("[Sync] Failed to batch insert submissions:", e);
        // Fallback to individual upserts
        for (const sub of allSubmissions) {
          try {
            await prisma.dailySubmission.upsert({
              where: {
                userId_date_platform: {
                  userId: sub.userId,
                  date: sub.date,
                  platform: sub.platform,
                },
              },
              update: { count: sub.count },
              create: sub,
            });
          } catch (upsertError) {
            console.error("[Sync] Failed to upsert submission:", upsertError);
          }
        }
      }
    }

    // Batch insert rating history
    if (ratingHistoryEntries.length > 0) {
      try {
        await prisma.ratingHistory.createMany({
          data: ratingHistoryEntries,
          skipDuplicates: true,
        });
      } catch (e) {
        console.error("[Sync] Failed to batch insert rating history:", e);
        // Fallback to individual upserts
        for (const rh of ratingHistoryEntries) {
          try {
            await prisma.ratingHistory.upsert({
              where: {
                userId_platform_date: {
                  userId: rh.userId,
                  platform: rh.platform,
                  date: rh.date,
                },
              },
              update: { rating: rh.rating },
              create: rh,
            });
          } catch (upsertError) {
            console.error("[Sync] Failed to upsert rating history:", upsertError);
          }
        }
      }
    }

    // Calculate earned points
    const allRatings = Object.values(platformRatings).filter((r) => r > 0);
    const avgRating = allRatings.length > 0
      ? allRatings.reduce((a, b) => a + b, 0) / allRatings.length
      : 0;
    const earnedPoints = 0.5 * avgRating + 0.25 * totalSolved + 0.25 * maxStreak;

    const hasDifficulty = difficultySplit.easy + difficultySplit.medium + difficultySplit.hard > 0;

    // Update user stats
    await prisma.userStats.upsert({
      where: { userId },
      update: {
        totalSolved,
        ...maxRatingColumns,
        ...currentRatingColumns,
        dayStreak: currentStreak,
        bestStreak: maxStreak,
        earnedPoints: Math.round(earnedPoints * 100) / 100,
        lastUpdated: new Date(),
        platformRatings,
        ...(hasDifficulty ? { difficultySplit } : {}),
      },
      create: {
        userId,
        totalSolved,
        ...maxRatingColumns,
        ...currentRatingColumns,
        dayStreak: currentStreak,
        bestStreak: maxStreak,
        earnedPoints: Math.round(earnedPoints * 100) / 100,
        lastUpdated: new Date(),
        platformRatings,
        ...(hasDifficulty ? { difficultySplit } : {}),
      },
    });

    return {
      userId,
      success: true,
      platformsSynced,
      error: null,
      durationMs: Date.now() - startTime,
    };
  } catch (err) {
    console.error(`Sync failed for user ${userId}:`, err);
    return {
      userId,
      success: false,
      platformsSynced: 0,
      error: {
        code: "UNKNOWN",
        message: err instanceof Error ? err.message : String(err),
        platform: "leetcode" as const,
        handle: userId,
        timestamp: new Date(),
        retryable: true,
      },
      durationMs: Date.now() - startTime,
    };
  }
}

export async function syncAllUsers(): Promise<SyncAllResult> {
  const startTime = Date.now();

  try {
    const connections = await prisma.platformConnection.findMany({
      where: { isConnected: true },
      distinct: ["userId"],
      select: { userId: true },
    });

    const userIds = connections.map(c => c.userId);
    const results: SyncUserResult[] = [];

    // Process users sequentially to avoid overwhelming APIs
    for (const userId of userIds) {
      const result = await syncUser(userId);
      results.push(result);
    }

    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    return {
      totalUsers: userIds.length,
      successful,
      failed,
      results,
      durationMs: Date.now() - startTime,
    };
  } catch (err) {
    console.error("Batch sync failed:", err);
    return {
      totalUsers: 0,
      successful: 0,
      failed: 0,
      results: [],
      durationMs: Date.now() - startTime,
    };
  }
}
