import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../prisma/client";
import { clerkAuth } from "../middleware/clerkAuth";
import { sendResponse, sendError, validateParams, validateBody, successResponse } from "../types/api-response";
import {
  AuthUpdateProfileRequestSchema,
  PortfolioParamsSchema,
} from "@cpfolio/shared-types/api";
import { PlatformSchema } from "@cpfolio/shared-types/models";

const router = Router();
export const publicUserRoutes = Router();

const PLATFORM_RATING_MAP = {
  leetcode: { current: "currentLcRating", max: "maxLcRating" },
  codeforces: { current: "currentCfRating", max: "maxCfRating" },
  codechef: { current: "currentCcRating", max: "maxCcRating" },
  hackerrank: { current: "currentHrRating", max: "maxHrRating" },
  atcoder: { current: "currentAtRating", max: "maxAtRating" },
  geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
  toph: { current: "currentTophRating", max: "maxTophRating" },
} as const;

router.get("/profile", clerkAuth, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        clerkId: true,
        email: true,
        cpfolioId: true,
        displayName: true,
        avatar: true,
        bio: true,
        badges: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return sendError(res, "User not found", 404);
    }

    return sendResponse(res, successResponse({ user }));
  } catch (err) {
    console.error("Profile fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.put("/profile", clerkAuth, validateBody(AuthUpdateProfileRequestSchema), async (req: Request, res: Response) => {
  try {
    const { displayName, bio, cpfolioId, avatar, badges } = req.validatedBody;

    if (cpfolioId) {
      const existing = await prisma.user.findFirst({
        where: {
          cpfolioId,
          NOT: { id: req.user.id },
        },
      });
      if (existing) {
        return sendError(res, "CPFolio ID already taken", 409);
      }
    }

    const updates: any = {};
    if (displayName !== undefined) updates.displayName = displayName;
    if (bio !== undefined) updates.bio = bio;
    if (cpfolioId !== undefined) updates.cpfolioId = cpfolioId;
    if (avatar !== undefined) updates.avatar = avatar;
    if (badges !== undefined) updates.badges = badges;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updates,
    });

    const { clerkId, providerId, ...safeUser } = user;
    return sendResponse(res, successResponse({ user: safeUser }));
  } catch (err: any) {
    if (err.code === "P2002") {
      return sendError(res, "CPFolio ID already taken", 409);
    }
    console.error("Profile update error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.delete("/account", clerkAuth, async (req: Request, res: Response) => {
  try {
    await prisma.$transaction([
      prisma.userStats.deleteMany({ where: { userId: req.user.id } }),
      prisma.platformConnection.deleteMany({ where: { userId: req.user.id } }),
      prisma.dailySubmission.deleteMany({ where: { userId: req.user.id } }),
      prisma.contestReminder.deleteMany({ where: { userId: req.user.id } }),
      prisma.leaderboardCache.deleteMany({ where: { userId: req.user.id } }),
      prisma.ratingHistory.deleteMany({ where: { userId: req.user.id } }),
      prisma.user.delete({ where: { id: req.user.id } }),
    ]);

    return sendResponse(res, successResponse({ message: "Account deleted successfully" }));
  } catch (err) {
    console.error("Account deletion error:", err);
    return sendError(res, "Server error", 500);
  }
});

publicUserRoutes.get("/:cpfolioId", async (req: Request, res: Response) => {
  try {
    const cpfolioId = String(req.params.cpfolioId);

    const user = await prisma.user.findUnique({
      where: { cpfolioId },
    });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const [stats, platforms, totalUsers] = await Promise.all([
      prisma.userStats.findUnique({ where: { userId: user.id } }),
      prisma.platformConnection.findMany({
        where: { userId: user.id, isConnected: true },
        select: {
          platform: true,
          handle: true,
          profileUrl: true,
          totalSolved: true,
          topics: true,
          dayStreak: true,
          bestStreak: true,
          rankLabel: true,
          rankPosition: true,
          lastSyncedAt: true,
        },
      }),
      prisma.userStats.count(),
    ]);

    const allTopics: Record<string, number> = {};
    for (const p of platforms) {
      for (const t of p.topics || []) {
        allTopics[t] = (allTopics[t] || 0) + 1;
      }
    }
    const maxTopicCount = Math.max(...Object.values(allTopics), 1);
    const topicMastery = Object.entries(allTopics)
      .map(([name, count]) => ({
        name,
        count,
        percentage: Math.round((count / maxTopicCount) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const platformsWithRatings = platforms.map((p) => {
      const ratingFields = PLATFORM_RATING_MAP[p.platform as keyof typeof PLATFORM_RATING_MAP];
      return {
        platform: p.platform,
        handle: p.handle,
        profileUrl: p.profileUrl,
        totalSolved: p.totalSolved || 0,
        topics: p.topics || [],
        dayStreak: p.dayStreak || 0,
        bestStreak: p.bestStreak || 0,
        rating: stats?.[ratingFields?.current] || 0,
        maxRating: stats?.[ratingFields?.max] || 0,
        rankLabel: p.rankLabel || "",
        rankPosition: p.rankPosition || 0,
        lastSyncedAt: p.lastSyncedAt || null,
      };
    });

    let globalRank = stats?.globalRank || 0;
    if (stats && (stats.earnedPoints || 0) > 0) {
      const higherCount = await prisma.userStats.count({
        where: {
          OR: [
            { earnedPoints: { gt: stats.earnedPoints } },
            { earnedPoints: stats.earnedPoints, totalSolved: { gt: stats.totalSolved || 0 } },
          ],
        },
      });
      globalRank = higherCount + 1;
    }
    const rankPercentile =
      globalRank > 0 && totalUsers > 0
        ? Math.min(100, Math.max(1, Math.ceil((globalRank / totalUsers) * 100)))
        : 0;

    const difficultySplit = (stats?.difficultySplit as Record<string, number>) || {};

    const { clerkId: _, providerId: __, ...safeUser } = user;
    return sendResponse(res, successResponse({
      user: safeUser,
      stats: { ...stats, globalRank, rankPercentile, totalUsers, difficultySplit },
      platforms: platformsWithRatings,
      topicMastery,
    }));
  } catch (err) {
    console.error("Portfolio fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

publicUserRoutes.get("/:cpfolioId/rating-history", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const user = await prisma.user.findUnique({ where: { cpfolioId } });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const cutoff = new Date();
    cutoff.setUTCMonth(cutoff.getUTCMonth() - 12);

    const rows = await prisma.ratingHistory.findMany({
      where: {
        userId: user.id,
        date: { gte: cutoff },
      },
      orderBy: { date: "asc" },
      select: { platform: true, date: true, rating: true },
    });

    const histories: Record<string, Array<{ date: string; rating: number }>> = {};
    for (const row of rows) {
      (histories[row.platform] ||= []).push({
        date: row.date.toISOString().split("T")[0],
        rating: row.rating,
      });
    }

    return sendResponse(res, successResponse({ histories }));
  } catch (err) {
    console.error("Portfolio rating history error:", err);
    return sendError(res, "Server error", 500);
  }
});

publicUserRoutes.get("/:cpfolioId/activity", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const user = await prisma.user.findUnique({ where: { cpfolioId } });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const today = new Date();
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    start.setUTCDate(start.getUTCDate() - 364);

    const rows = await prisma.dailySubmission.groupBy({
      by: ["date"],
      where: {
        userId: user.id,
        date: { gte: start },
      },
      _sum: { count: true },
      orderBy: { date: "asc" },
    });

    const submissions = rows.map((r) => ({
      date: r.date.toISOString().split("T")[0],
      count: r._sum.count || 0,
    }));

    const total = submissions.reduce((sum, s) => sum + s.count, 0);
    const activeDays = submissions.filter((s) => s.count > 0).length;
    let longestRun = 0;
    let run = 0;
    for (const s of submissions) {
      if (s.count > 0) {
        run++;
        longestRun = Math.max(longestRun, run);
      } else {
        run = 0;
      }
    }
    const perActiveDay = activeDays > 0 ? Math.round((total / activeDays) * 10) / 10 : 0;

    return sendResponse(res, successResponse({
      submissions,
      summary: { total, activeDays, longestRun, perActiveDay },
    }));
  } catch (err) {
    console.error("Portfolio activity error:", err);
    return sendError(res, "Server error", 500);
  }
});

const RatingHistoryParamsSchema = z.object({
  cpfolioId: z.string(),
  platform: PlatformSchema,
});

publicUserRoutes.get("/:cpfolioId/rating-history/:platform", validateParams(RatingHistoryParamsSchema), async (req: Request, res: Response) => {
  try {
    const { cpfolioId, platform } = req.validatedParams as { cpfolioId: string; platform: string };

    const user = await prisma.user.findUnique({
      where: { cpfolioId },
    });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const history = await prisma.ratingHistory.findMany({
      where: {
        userId: user.id,
        platform,
      },
      orderBy: { date: "asc" },
    });

    return sendResponse(res, successResponse({
      platform,
      history: history.map((h) => ({
        date: h.date,
        rating: h.rating,
      })),
    }));
  } catch (err) {
    console.error("Rating history fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;