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
import { TtlCache } from "../utils/ttlCache";
import { isTopicName, normalizeTopicStats } from "../utils/topics";

const router = Router();
export const publicUserRoutes = Router();

const PORTFOLIO_CACHE_TTL_MS = 60_000;
const portfolioCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const ratingCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const activityCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const totalUsersCache = new TtlCache<number>(5 * 60_000, 5);

async function getTotalUsers(): Promise<number> {
  const cached = totalUsersCache.get("all");
  if (cached !== undefined) return cached;
  const count = await prisma.userStats.count();
  totalUsersCache.set("all", count);
  return count;
}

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

    const cached = portfolioCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const [user, totalUsers] = await Promise.all([
      prisma.user.findUnique({
        where: { cpfolioId },
        select: {
          id: true,
          cpfolioId: true,
          displayName: true,
          avatar: true,
          bio: true,
          badges: true,
          createdAt: true,
        },
      }),
      getTotalUsers(),
    ]);
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const [stats, platforms] = await Promise.all([
      prisma.userStats.findUnique({ where: { userId: user.id } }),
      prisma.platformConnection.findMany({
        where: { userId: user.id, isConnected: true },
        select: {
          platform: true,
          handle: true,
          profileUrl: true,
          totalSolved: true,
          topics: true,
          topicStats: true,
          dayStreak: true,
          bestStreak: true,
          rankLabel: true,
          rankPosition: true,
          lastSyncedAt: true,
        },
      }),
    ]);

    // Aggregate solved-problem counts per topic. Languages (C++, Java, Python,
    // …) and difficulty buckets are filtered out — they are not topics.
    const allTopics = new Map<string, { name: string; count: number }>();
    for (const p of platforms) {
      // GitHub's "topics" are repository languages, never problem topics.
      if (p.platform === "github") continue;

      const rawTopicStats = Array.isArray(p.topicStats) ? p.topicStats : [];
      if (rawTopicStats.length > 0) {
        for (const t of normalizeTopicStats(rawTopicStats)) {
          const key = t.name.toLowerCase();
          const entry = allTopics.get(key) || { name: t.name, count: 0 };
          entry.count += t.count;
          allTopics.set(key, entry);
        }
        continue;
      }

      // Legacy rows synced before per-topic counts were stored: fall back to
      // the topic names we have (one problem per listed topic).
      for (const raw of p.topics || []) {
        if (!isTopicName(raw)) continue;
        const name = raw.trim();
        const key = name.toLowerCase();
        const entry = allTopics.get(key) || { name, count: 0 };
        entry.count += 1;
        allTopics.set(key, entry);
      }
    }
    const topicList = [...allTopics.values()].sort((a, b) => b.count - a.count);
    const maxTopicCount = Math.max(...topicList.map((t) => t.count), 1);
    const topicMastery = topicList.slice(0, 10).map((t) => ({
      name: t.name,
      count: t.count,
      percentage: Math.round((t.count / maxTopicCount) * 100),
    }));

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

    const payload = {
      user,
      stats: { ...stats, globalRank, rankPercentile, totalUsers, difficultySplit },
      platforms: platformsWithRatings,
      topicMastery,
    };
    portfolioCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Portfolio fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

publicUserRoutes.get("/:cpfolioId/rating-history", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const cached = ratingCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const user = await prisma.user.findUnique({ where: { cpfolioId } });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    // Lifetime history: send every stored contest rating for every platform.
    const rows = await prisma.ratingHistory.findMany({
      where: { userId: user.id },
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

    const payload = { histories };
    ratingCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Portfolio rating history error:", err);
    return sendError(res, "Server error", 500);
  }
});

publicUserRoutes.get("/:cpfolioId/activity", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const cached = activityCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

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

    const payload = {
      submissions,
      summary: { total, activeDays, longestRun, perActiveDay },
    };
    activityCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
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