import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../prisma/client";
import { clerkAuth } from "../middleware/clerkAuth";
import { sendResponse, sendError, validateQuery, validateParams, successResponse } from "../types/api-response";
import { HeatmapQuerySchema } from "@cpfolio/shared-types/api";
import { PlatformSchema } from "@cpfolio/shared-types/models";
import { normalizeTopicStats } from "../utils/topics";

const router = Router();

const platformColors: Record<string, string> = {
  leetcode: "bg-orange-400",
  codeforces: "bg-accent-cyan",
  hackerrank: "bg-green-500",
  codechef: "bg-purple-500",
  atcoder: "bg-red-500",
  geeksforgeeks: "bg-green-400",
  github: "bg-gray-400",
  toph: "bg-blue-500",
};

const PLATFORM_RATING_MAP = {
  leetcode: { current: "currentLcRating", max: "maxLcRating" },
  codeforces: { current: "currentCfRating", max: "maxCfRating" },
  codechef: { current: "currentCcRating", max: "maxCcRating" },
  hackerrank: { current: "currentHrRating", max: "maxHrRating" },
  atcoder: { current: "currentAtRating", max: "maxAtRating" },
  geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
  toph: { current: "currentTophRating", max: "maxTophRating" },
} as const;

router.get("/dashboard", clerkAuth, async (req: Request, res: Response) => {
  try {
    const [stats, platforms] = await Promise.all([
      prisma.userStats.findUnique({ where: { userId: req.user.id } }),
      prisma.platformConnection.findMany({
        where: { userId: req.user.id, isConnected: true },
        select: { platform: true, handle: true, totalSolved: true },
      }),
    ]);

    const maxSolved = Math.max(...platforms.map((p) => p.totalSolved || 0), 1);
    const platformData = platforms.map((p) => ({
      name: p.platform,
      handle: p.handle,
      solved: p.totalSolved || 0,
      color: platformColors[p.platform] || "bg-accent-cyan",
      width: Math.round(((p.totalSolved || 0) / maxSolved) * 100),
    }));

    const allRatings = stats
      ? [
          stats.currentCfRating,
          stats.currentLcRating || 0,
          stats.currentCcRating || 0,
          stats.currentHrRating || 0,
          stats.currentAtRating || 0,
          stats.currentGfgRating || 0,
          stats.currentTophRating || 0,
        ].filter((r) => r > 0)
      : [];
    const avgRating =
      allRatings.length > 0
        ? allRatings.reduce((a, b) => a + b, 0) / allRatings.length
        : 0;
    const earnedPoints = stats
      ? stats.earnedPoints ||
        Math.round(
          (0.5 * avgRating +
            0.25 * (stats.totalSolved || 0) +
            0.25 * (stats.bestStreak || 0)) *
            100
        ) / 100
      : 0;

    let globalRank = stats?.globalRank || 0;
    if (earnedPoints > 0) {
      const higherCount = await prisma.userStats.count({
        where: {
          OR: [
            { earnedPoints: { gt: earnedPoints } },
            { earnedPoints: earnedPoints, totalSolved: { gt: stats?.totalSolved || 0 } },
          ],
        },
      });
      globalRank = higherCount + 1;
    }

    return sendResponse(res, successResponse({
      stats: stats
        ? {
            totalSolved: stats.totalSolved,
            earnedPoints,
            cfRating: stats.currentCfRating,
            maxCfRating: stats.maxCfRating,
            dayStreak: stats.dayStreak,
            bestStreak: stats.bestStreak,
            globalRank,
            platformsConnected: stats.platformsConnected,
          }
        : {
            totalSolved: 0,
            earnedPoints: 0,
            cfRating: 0,
            maxCfRating: 0,
            dayStreak: 0,
            bestStreak: 0,
            globalRank: 0,
            platformsConnected: 0,
          },
      platforms: platformData,
    }));
  } catch (err) {
    console.error("Dashboard stats error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.get("/heatmap", clerkAuth, validateQuery(HeatmapQuerySchema), async (req: Request, res: Response) => {
  try {
    const { year, platform } = req.validatedQuery as { year?: number; platform?: string };
    const targetYear = year || new Date().getFullYear();
    const start = new Date(`${targetYear}-01-01T00:00:00Z`);
    const end = new Date(`${targetYear + 1}-01-01T00:00:00Z`);

    const where: any = {
      userId: req.user.id,
      date: { gte: start, lt: end },
    };
    if (platform) where.platform = platform;

    const submissions = await prisma.dailySubmission.groupBy({
      by: ["date"],
      where,
      _sum: { count: true },
      orderBy: { date: "asc" },
    });

    return sendResponse(res, successResponse({
      year: targetYear,
      submissions: submissions.map((s) => ({
        date: s.date.toISOString().split("T")[0],
        count: s._sum.count || 0,
      })),
    }));
  } catch (err) {
    console.error("Heatmap error:", err);
    return sendError(res, "Server error", 500);
  }
});

const PlatformParamsSchema = z.object({
  platform: PlatformSchema,
});

router.get("/platform/:platform", clerkAuth, validateParams(PlatformParamsSchema), async (req: Request, res: Response) => {
  try {
    const { platform } = req.validatedParams as { platform: string };

    const conn = await prisma.platformConnection.findUnique({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
    });

    if (!conn || !conn.isConnected) {
      return sendError(res, "Platform not connected", 404);
    }

    const year = new Date().getFullYear();
    const start = new Date(`${year}-01-01T00:00:00Z`);
    const end = new Date(`${year + 1}-01-01T00:00:00Z`);

    const activeDays = await prisma.dailySubmission.count({
      where: {
        userId: req.user.id,
        platform,
        count: { gt: 0 },
      },
    });

    const heatmap = await prisma.dailySubmission.groupBy({
      by: ["date"],
      where: {
        userId: req.user.id,
        platform,
        date: { gte: start, lt: end },
      },
      _sum: { count: true },
      orderBy: { date: "asc" },
    });

    const userStats = await prisma.userStats.findUnique({
      where: { userId: req.user.id },
    });

    const ratingFields = PLATFORM_RATING_MAP[platform as keyof typeof PLATFORM_RATING_MAP] || {
      current: "currentCfRating",
      max: "maxCfRating",
    };
    const rating = userStats?.[ratingFields.current] || 0;
    const maxRating = userStats?.[ratingFields.max] || 0;

    const rawTopicStats = Array.isArray(conn.topicStats) ? conn.topicStats : [];
    const topicStats = normalizeTopicStats(rawTopicStats);

    return sendResponse(res, successResponse({
      platform: conn.platform,
      handle: conn.handle,
      totalSolved: conn.totalSolved || 0,
      activeDays,
      // Prefer per-topic solved counts; legacy rows only have names.
      topics: rawTopicStats.length > 0 ? topicStats : (conn.topics || []),
      rating,
      maxRating,
      heatmap: heatmap.map((s) => ({
        date: s.date.toISOString().split("T")[0],
        count: s._sum.count || 0,
      })),
    }));
  } catch (err) {
    console.error("Platform stats error:", err);
    return sendError(res, "Server error", 500);
  }
});

const RatingHistoryParamsSchema = z.object({
  platform: PlatformSchema,
});

router.get("/rating-history/:platform", clerkAuth, validateParams(RatingHistoryParamsSchema), async (req: Request, res: Response) => {
  try {
    const { platform } = req.validatedParams as { platform: string };

    const history = await prisma.ratingHistory.findMany({
      where: {
        userId: req.user.id,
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
    console.error("Rating history error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;
