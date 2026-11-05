import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../prisma/client";
import { sendResponse, sendError, validateQuery, successResponse } from "../types/api-response";
import { LeaderboardQuerySchema, LeaderboardPlatformSortSchema } from "@cpfolio/shared-types/api";
import { TtlCache } from "../utils/ttlCache";

const router = Router();

const LEADERBOARD_CACHE_TTL_MS = 60_000;
const mainCache = new TtlCache<unknown>(LEADERBOARD_CACHE_TTL_MS);
const platformCache = new TtlCache<unknown>(LEADERBOARD_CACHE_TTL_MS);

const platformRatingFields = {
  codeforces: "currentCfRating",
  leetcode: "currentLcRating",
  codechef: "currentCcRating",
  hackerrank: "currentHrRating",
  atcoder: "currentAtRating",
  geeksforgeeks: "currentGfgRating",
  toph: "currentTophRating",
} as const;

async function persistRankChanges(
  rows: Array<{ userId: string; rank: number; totalScore: number; totalSolved: number; cfRating: number; streak: number }>
): Promise<Map<string, number>> {
  const userIds = rows.map((r) => r.userId);
  const previous = await prisma.leaderboardCache.findMany({
    where: { userId: { in: userIds } },
  });
  const prevByUser = new Map(previous.map((c) => [c.userId, c]));

  const creates: typeof rows = [];
  const updates: Promise<unknown>[] = [];

  for (const row of rows) {
    const prev = prevByUser.get(row.userId);
    if (!prev) {
      creates.push(row);
      continue;
    }
    if (
      prev.rank !== row.rank ||
      prev.totalScore !== row.totalScore ||
      prev.totalSolved !== row.totalSolved ||
      prev.cfRating !== row.cfRating ||
      prev.streak !== row.streak
    ) {
      updates.push(
        prisma.leaderboardCache.update({
          where: { userId: row.userId },
          data: {
            totalScore: row.totalScore,
            totalSolved: row.totalSolved,
            cfRating: row.cfRating,
            streak: row.streak,
            rank: row.rank,
            lastUpdated: new Date(),
          },
        })
      );
    }
  }

  const ops: unknown[] = [];
  if (creates.length > 0) {
    ops.push(prisma.leaderboardCache.createMany({ data: creates, skipDuplicates: true }));
  }
  ops.push(...updates);
  if (ops.length > 0) {
    await prisma.$transaction(ops as never);
  }

  return new Map(previous.map((c) => [c.userId, c.rank]));
}

router.get("/", validateQuery(LeaderboardQuerySchema), async (req: Request, res: Response) => {
  try {
    const { page = 1, limit = 20, search, sortBy, sortOrder, platform } = req.validatedQuery as {
      page: number;
      limit: number;
      search?: string;
      sortBy?: string;
      sortOrder?: "asc" | "desc";
      platform?: string;
    };

    // Search results are high-cardinality — only cache deterministic queries.
    const cacheKey = `main:${page}:${limit}:${sortBy ?? ""}:${sortOrder ?? ""}:${platform ?? ""}`;
    if (!search) {
      const cached = mainCache.get(cacheKey);
      if (cached !== undefined) {
        return sendResponse(res, successResponse(cached));
      }
    }

    const skip = (page - 1) * limit;

    let where: any = {};
    let orderBy: any = [{ earnedPoints: "desc" }, { totalSolved: "desc" }];

    if (platform && platform in platformRatingFields) {
      const sortField = platformRatingFields[platform as keyof typeof platformRatingFields];
      where = { [sortField]: { gt: 0 } };
      orderBy = { [sortField]: "desc" };
    }

    if (search) {
      const users = await prisma.user.findMany({
        where: {
          OR: [
            { displayName: { contains: search, mode: "insensitive" } },
            { cpfolioId: { contains: search, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });
      where.userId = { in: users.map((u) => u.id) };
    }

    const [stats, total] = await Promise.all([
      prisma.userStats.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          user: {
            select: {
              displayName: true,
              cpfolioId: true,
              avatar: true,
              badges: true,
            },
          },
        },
      }),
      prisma.userStats.count({ where }),
    ]);

    const rankRows = stats
      .map((u, i) => (u.userId ? {
        userId: u.userId,
        rank: skip + i + 1,
        totalScore: u.earnedPoints || 0,
        totalSolved: u.totalSolved || 0,
        cfRating: u.currentCfRating || 0,
        streak: u.dayStreak || 0,
      } : null))
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const prevRanks = rankRows.length > 0 ? await persistRankChanges(rankRows) : new Map<string, number>();

    const entries = stats.map((u, i) => {
      const rank = skip + i + 1;
      const prevRank = u.userId ? prevRanks.get(u.userId) : undefined;
      const rankChange = prevRank !== undefined ? prevRank - rank : 0;

      const score =
        u.earnedPoints ||
        0.5 * (u.currentCfRating || 0) +
          0.25 * (u.totalSolved || 0) +
          0.25 * (u.bestStreak || 0);

      return {
        rank,
        user: {
          id: u.userId,
          displayName: u.user?.displayName || "Unknown",
          avatar: u.user?.avatar || "",
          cpfolioId: u.user?.cpfolioId || "",
          badges: u.user?.badges || [],
        },
        totalSolved: u.totalSolved || 0,
        earnedPoints: Math.round(score),
        cfRating: u.currentCfRating || 0,
        streak: u.dayStreak || 0,
        bestStreak: u.bestStreak || 0,
        platformRatings: {
          codeforces: u.currentCfRating || 0,
          leetcode: u.currentLcRating || 0,
          codechef: u.currentCcRating || 0,
          hackerrank: u.currentHrRating || 0,
          atcoder: u.currentAtRating || 0,
          geeksforgeeks: u.currentGfgRating || 0,
          toph: u.currentTophRating || 0,
        },
        rankChange,
      };
    });

    const payload = {
      items: entries,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    if (!search) {
      mainCache.set(cacheKey, payload);
    }

    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Leaderboard error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.get("/search", validateQuery(z.object({ q: z.string() })), async (req: Request, res: Response) => {
  try {
    const q = (req.validatedQuery as { q: string }).q.trim();
    if (!q) {
      return sendResponse(res, successResponse({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }));
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { displayName: { contains: q, mode: "insensitive" } },
          { cpfolioId: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        displayName: true,
        cpfolioId: true,
        avatar: true,
      },
    });

    if (users.length === 0) {
      return sendResponse(res, successResponse({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 }));
    }

    const userIds = users.map((u) => u.id);
    const stats = await prisma.userStats.findMany({
      where: { userId: { in: userIds } },
    });

    const statsMap: Record<string, any> = {};
    for (const s of stats) {
      statsMap[s.userId] = s;
    }

    const allStats = await prisma.userStats.findMany({
      orderBy: [{ earnedPoints: "desc" }, { totalSolved: "desc" }],
      select: { userId: true },
    });
    const rankMap: Record<string, number> = {};
    allStats.forEach((s, i) => {
      rankMap[s.userId] = i + 1;
    });

    const entries = users
      .map((u) => {
        const s = statsMap[u.id];
        const score =
          s?.earnedPoints ||
          0.5 * (s?.currentCfRating || 0) +
            0.25 * (s?.totalSolved || 0) +
            0.25 * (s?.bestStreak || 0);
        return {
          rank: rankMap[u.id] || 0,
          user: {
            id: u.id,
            displayName: u.displayName || "Unknown",
            avatar: u.avatar || "",
            cpfolioId: u.cpfolioId || "",
            badges: [],
          },
          totalSolved: s?.totalSolved || 0,
          earnedPoints: Math.round(score),
          cfRating: s?.currentCfRating || 0,
          streak: s?.dayStreak || 0,
          bestStreak: s?.bestStreak || 0,
          platformRatings: {
            codeforces: s?.currentCfRating || 0,
            leetcode: s?.currentLcRating || 0,
            codechef: s?.currentCcRating || 0,
            hackerrank: s?.currentHrRating || 0,
            atcoder: s?.currentAtRating || 0,
            geeksforgeeks: s?.currentGfgRating || 0,
            toph: s?.currentTophRating || 0,
          },
        };
      })
      .sort((a, b) => a.rank - b.rank);

    return sendResponse(res, successResponse({
      items: entries,
      total: entries.length,
      page: 1,
      limit: entries.length,
      totalPages: 1,
    }));
  } catch (err) {
    console.error("Leaderboard search error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.get("/platform/:platform", validateQuery(LeaderboardQuerySchema.extend({
  platform: z.string(),
})) as any, async (req: Request, res: Response) => {
  try {
    const { platform } = req.params;
    const { page = 1, limit = 20 } = req.validatedQuery as { page: number; limit: number };
    const skip = (page - 1) * limit;

    const cacheKey = `platform:${platform}:${page}:${limit}`;
    const cached = platformCache.get(cacheKey);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const sortField = platformRatingFields[platform as keyof typeof platformRatingFields] || "totalSolved";

    const [stats, total] = await Promise.all([
      prisma.userStats.findMany({
        where: { [sortField]: { gt: 0 } },
        orderBy: { [sortField]: "desc" },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              displayName: true,
              cpfolioId: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.userStats.count({ where: { [sortField]: { gt: 0 } } }),
    ]);

    const ratingField = platformRatingFields[platform as keyof typeof platformRatingFields] || "currentCfRating";

    const entries = stats.map((u, i) => ({
      rank: skip + i + 1,
      user: {
        id: u.userId,
        displayName: u.user?.displayName || "Unknown",
        avatar: u.user?.avatar || "",
        cpfolioId: u.user?.cpfolioId || "",
        badges: [],
      },
      totalSolved: u.totalSolved || 0,
      earnedPoints: Math.round(u.earnedPoints || 0),
      platformRating: u[ratingField] || 0,
      cfRating: u.currentCfRating || 0,
      streak: u.dayStreak || 0,
      bestStreak: u.bestStreak || 0,
    }));

    const payload = {
      items: entries,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    platformCache.set(cacheKey, payload);

    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Platform leaderboard error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;