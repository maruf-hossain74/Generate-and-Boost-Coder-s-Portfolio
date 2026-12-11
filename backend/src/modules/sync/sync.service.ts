import prisma from "../../db/prisma";
import { Prisma } from "@prisma/client";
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

/**
 * Fetchers that return a user's *entire* submission history on every sync.
 * Their daily rows are replaced (delete + insert) so historical counts can be
 * corrected; every other platform is merged incrementally.
 */
const COMPLETE_HISTORY_PLATFORMS = new Set<string>(["codeforces", "atcoder"]);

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
      contestName?: string;
      contestUrl?: string;
    }> = [];

    const recentSubmissions: Array<{
      userId: string;
      platform: string;
      externalId: string;
      problemName: string;
      problemUrl: string;
      verdict: string;
      language: string;
      submittedAt: Date;
    }> = [];

    let platformsSynced = 0;
    const replaceDailyPlatforms = new Set<string>();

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
        // These fetchers always return the complete history, so their stored
        // rows are replaced below instead of merged (counts can change meaning
        // over time, e.g. Codeforces switching from accepted-only days).
        if (COMPLETE_HISTORY_PLATFORMS.has(conn.platform)) {
          replaceDailyPlatforms.add(conn.platform);
        }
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
            contestName: rh.contestName,
            contestUrl: rh.contestUrl,
          });
        }
      }

      // Collect newest per-problem attempts for the submissions feed
      if (data.recentSubmissions && data.recentSubmissions.length > 0) {
        for (const sub of data.recentSubmissions) {
          recentSubmissions.push({
            userId,
            platform: conn.platform,
            externalId: sub.id,
            problemName: sub.name.slice(0, 300),
            problemUrl: sub.url.slice(0, 500),
            verdict: sub.verdict || "",
            language: sub.language || "",
            submittedAt: sub.submittedAt,
          });
        }
      }

      // Update platform connection with current rating + standing
      const badgeJson = data.badges
        ? (JSON.parse(JSON.stringify(data.badges)) as Prisma.InputJsonValue)
        : undefined;
      await prisma.platformConnection.update({
        where: { id: conn.id },
        data: {
          totalSolved: data.totalSolved || 0,
          topics: (data.topics || []).slice(0, 20).map(t => t.name),
          topicStats: (data.topics || []).slice(0, 20),
          ...(badgeJson ? { badges: badgeJson } : {}),
          dayStreak: data.dayStreak || 0,
          bestStreak: data.bestStreak || 0,
          lastSyncedAt: new Date(),
          rating: data.rating || 0,
          maxRating: Math.max(conn.maxRating || 0, data.maxRating || 0),
          rankLabel: data.rank || "",
          rankPosition: data.globalRank || 0,
        },
      });

      // Current-day rating point, only for platforms without a contest history.
      // Anchored to UTC midnight so repeated syncs stay idempotent.
      if (data.rating > 0 && (data.ratingHistory?.length ?? 0) === 0) {
        const now = new Date();
        ratingHistoryEntries.push({
          userId,
          platform: conn.platform,
          date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
          rating: data.rating,
        });
      }
    }

    // Batch insert submissions using createMany with skipDuplicates
    if (allSubmissions.length > 0) {
      const upsertAll = async (): Promise<void> => {
        // Fallback when a batch operation fails: one row at a time.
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
      };

      if (replaceDailyPlatforms.size > 0) {
        // Complete-history platforms are rewritten from scratch; otherwise a
        // changed definition (e.g. Codeforces now counting every attempt)
        // would never reach days that already exist in the table. The delete
        // and insert share a transaction so history can never be left empty.
        try {
          await prisma.$transaction([
            prisma.dailySubmission.deleteMany({
              where: { userId, platform: { in: [...replaceDailyPlatforms] } },
            }),
            prisma.dailySubmission.createMany({
              data: allSubmissions,
              skipDuplicates: true,
            }),
          ]);
        } catch (e) {
          console.error("[Sync] Failed to rewrite daily submissions:", e);
          await upsertAll();
        }
      } else {
        try {
          await prisma.dailySubmission.createMany({
            data: allSubmissions,
            skipDuplicates: true,
          });
        } catch (e) {
          console.error("[Sync] Failed to batch insert submissions:", e);
          await upsertAll();
        }
      }

      // createMany skips days that already exist, so counts for the current
      // day (and the last couple of days) would never grow. Refresh them.
      const recentCutoff = new Date();
      recentCutoff.setUTCHours(0, 0, 0, 0);
      recentCutoff.setUTCDate(recentCutoff.getUTCDate() - 2);
      for (const sub of allSubmissions) {
        if (sub.date < recentCutoff) continue;
        // Rows for complete-history platforms were just rewritten above.
        if (replaceDailyPlatforms.has(sub.platform)) continue;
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
          console.error("[Sync] Failed to refresh recent submission count:", upsertError);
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
              update: {
                rating: rh.rating,
                ...(rh.contestName ? { contestName: rh.contestName } : {}),
                ...(rh.contestUrl ? { contestUrl: rh.contestUrl } : {}),
              },
              create: rh,
            });
          } catch (upsertError) {
            console.error("[Sync] Failed to upsert rating history:", upsertError);
          }
        }
      }

      // Rows stored before contest metadata existed keep null names; createMany
      // skips them, so backfill the ones this sync now knows about.
      const namedEntries = ratingHistoryEntries.filter((rh) => rh.contestName);
      if (namedEntries.length > 0) {
        const staleRows = await prisma.ratingHistory.findMany({
          where: { userId, contestName: null },
          select: { platform: true, date: true },
        });
        if (staleRows.length > 0) {
          const staleKeys = new Set(
            staleRows.map((row) => `${row.platform}|${row.date.getTime()}`)
          );
          for (const rh of namedEntries) {
            if (!staleKeys.has(`${rh.platform}|${rh.date.getTime()}`)) continue;
            try {
              await prisma.ratingHistory.update({
                where: {
                  userId_platform_date: {
                    userId,
                    platform: rh.platform,
                    date: rh.date,
                  },
                },
                data: { contestName: rh.contestName, contestUrl: rh.contestUrl },
              });
            } catch (updateError) {
              console.error("[Sync] Failed to backfill contest metadata:", updateError);
            }
          }
        }
      }
    }

    // Persist the newest per-problem attempts, then trim each platform to a
    // small window (the portfolio feed never shows more than 200 rows).
    if (recentSubmissions.length > 0) {
      try {
        await prisma.problemSubmission.createMany({
          data: recentSubmissions,
          skipDuplicates: true,
        });
      } catch (e) {
        console.error("[Sync] Failed to batch insert problem submissions:", e);
        for (const sub of recentSubmissions) {
          try {
            await prisma.problemSubmission.upsert({
              where: {
                userId_platform_externalId: {
                  userId: sub.userId,
                  platform: sub.platform,
                  externalId: sub.externalId,
                },
              },
              update: {
                problemName: sub.problemName,
                problemUrl: sub.problemUrl,
                verdict: sub.verdict,
                language: sub.language,
                submittedAt: sub.submittedAt,
              },
              create: sub,
            });
          } catch (upsertError) {
            console.error("[Sync] Failed to upsert problem submission:", upsertError);
          }
        }
      }

      const platforms = new Set(recentSubmissions.map((sub) => sub.platform));
      for (const platform of platforms) {
        try {
          const stale = await prisma.problemSubmission.findMany({
            where: { userId, platform },
            orderBy: { submittedAt: "desc" },
            skip: 120,
            select: { id: true },
          });
          if (stale.length > 0) {
            await prisma.problemSubmission.deleteMany({
              where: { id: { in: stale.map((row) => row.id) } },
            });
          }
        } catch (pruneError) {
          console.error("[Sync] Failed to prune problem submissions:", pruneError);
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
