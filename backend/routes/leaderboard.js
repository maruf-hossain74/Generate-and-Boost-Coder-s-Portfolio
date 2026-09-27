const express = require("express");
const prisma = require("../prisma/client");

const router = express.Router();

const platformRatingFields = {
  codeforces: "currentCfRating",
  leetcode: "currentLcRating",
  codechef: "currentCcRating",
  hackerrank: "currentHrRating",
  atcoder: "currentAtRating",
  geeksforgeeks: "currentGfgRating",
};

router.get("/", async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [stats, total] = await Promise.all([
      prisma.userStats.findMany({
        orderBy: [{ earnedPoints: "desc" }, { totalSolved: "desc" }],
        skip,
        take: limit,
        include: {
          user: {
            select: {
              displayName: true,
              codefolioId: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.userStats.count(),
    ]);

    const entries = [];
    for (let i = 0; i < stats.length; i++) {
      const u = stats[i];
      const rank = skip + i + 1;
      const userId = u.userId;

      let rankChange = 0;
      if (userId) {
        const cache = await prisma.leaderboardCache.findUnique({
          where: { userId },
        });
        if (cache) {
          rankChange = cache.rank - rank;
        }
        await prisma.leaderboardCache.upsert({
          where: { userId },
          update: {
            totalScore: u.earnedPoints || 0,
            totalSolved: u.totalSolved || 0,
            cfRating: u.currentCfRating || 0,
            streak: u.dayStreak || 0,
            rank,
            lastUpdated: new Date(),
          },
          create: {
            userId,
            totalScore: u.earnedPoints || 0,
            totalSolved: u.totalSolved || 0,
            cfRating: u.currentCfRating || 0,
            streak: u.dayStreak || 0,
            rank,
          },
        });
      }

      const score =
        u.earnedPoints ||
        0.5 * (u.currentCfRating || 0) +
          0.25 * (u.totalSolved || 0) +
          0.25 * (u.bestStreak || 0);

      entries.push({
        rank,
        displayName: u.user?.displayName || "Unknown",
        codefolioId: u.user?.codefolioId || "",
        avatar: u.user?.avatar || "",
        score: Math.round(score),
        totalSolved: u.totalSolved || 0,
        cfRating: u.currentCfRating || 0,
        streak: u.dayStreak || 0,
        bestStreak: u.bestStreak || 0,
        rankChange,
      });
    }

    res.json({
      leaderboard: entries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error("Leaderboard error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) {
      return res.json({ leaderboard: [] });
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { displayName: { contains: q, mode: "insensitive" } },
          { codefolioId: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        displayName: true,
        codefolioId: true,
        avatar: true,
      },
    });

    if (users.length === 0) {
      return res.json({ leaderboard: [] });
    }

    const userIds = users.map((u) => u.id);
    const stats = await prisma.userStats.findMany({
      where: { userId: { in: userIds } },
    });

    const statsMap = {};
    for (const s of stats) {
      statsMap[s.userId] = s;
    }

    const allStats = await prisma.userStats.findMany({
      orderBy: [{ earnedPoints: "desc" }, { totalSolved: "desc" }],
      select: { userId: true },
    });
    const rankMap = {};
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
          displayName: u.displayName || "Unknown",
          codefolioId: u.codefolioId || "",
          avatar: u.avatar || "",
          score: Math.round(score),
          totalSolved: s?.totalSolved || 0,
          cfRating: s?.currentCfRating || 0,
          streak: s?.dayStreak || 0,
        };
      })
      .sort((a, b) => a.rank - b.rank);

    res.json({ leaderboard: entries });
  } catch (err) {
    console.error("Leaderboard search error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/platform/:platform", async (req, res) => {
  try {
    const { platform } = req.params;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const sortField = platformRatingFields[platform] || "totalSolved";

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
              codefolioId: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.userStats.count({ where: { [sortField]: { gt: 0 } } }),
    ]);

    const ratingField = platformRatingFields[platform] || "currentCfRating";

    const entries = stats.map((u, i) => ({
      rank: skip + i + 1,
      displayName: u.user?.displayName || "Unknown",
      codefolioId: u.user?.codefolioId || "",
      avatar: u.user?.avatar || "",
      score: Math.round(u.earnedPoints || 0),
      totalSolved: u.totalSolved || 0,
      platformRating: u[ratingField] || 0,
      cfRating: u.currentCfRating || 0,
      streak: u.dayStreak || 0,
    }));

    res.json({
      platform,
      leaderboard: entries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error("Platform leaderboard error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;