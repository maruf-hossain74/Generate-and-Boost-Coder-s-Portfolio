const express = require("express");
const prisma = require("../prisma/client");
const { clerkAuth } = require("../middleware/clerkAuth");

const router = express.Router();

const platformColors = {
  leetcode: "bg-orange-400",
  codeforces: "bg-accent-cyan",
  hackerrank: "bg-green-500",
  codechef: "bg-purple-500",
  atcoder: "bg-red-500",
  geeksforgeeks: "bg-green-400",
  github: "bg-gray-400",
};

router.get("/dashboard", clerkAuth, async (req, res) => {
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

    res.json({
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
    });
  } catch (err) {
    console.error("Dashboard stats error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/heatmap", clerkAuth, async (req, res) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const platform = req.query.platform;
    const start = new Date(`${year}-01-01T00:00:00Z`);
    const end = new Date(`${year + 1}-01-01T00:00:00Z`);

    const where = {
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

    res.json({
      year,
      submissions: submissions.map((s) => ({
        date: s.date.toISOString().split("T")[0],
        count: s._sum.count || 0,
      })),
    });
  } catch (err) {
    console.error("Heatmap error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/platform/:platform", clerkAuth, async (req, res) => {
  try {
    const { platform } = req.params;

    const conn = await prisma.platformConnection.findUnique({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
    });

    if (!conn || !conn.isConnected) {
      return res.status(404).json({ error: "Platform not connected" });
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

    const platformRatingMap = {
      leetcode: { current: "currentLcRating", max: "maxLcRating" },
      codeforces: { current: "currentCfRating", max: "maxCfRating" },
      codechef: { current: "currentCcRating", max: "maxCcRating" },
      hackerrank: { current: "currentHrRating", max: "maxHrRating" },
      atcoder: { current: "currentAtRating", max: "maxAtRating" },
      geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
    };
    const ratingFields = platformRatingMap[platform] || {
      current: "currentCfRating",
      max: "maxCfRating",
    };
    const rating = userStats?.[ratingFields.current] || 0;
    const maxRating = userStats?.[ratingFields.max] || 0;

    res.json({
      platform: conn.platform,
      handle: conn.handle,
      totalSolved: conn.totalSolved || 0,
      activeDays,
      topics: conn.topics || [],
      rating,
      maxRating,
      heatmap: heatmap.map((s) => ({
        date: s.date.toISOString().split("T")[0],
        count: s._sum.count || 0,
      })),
    });
  } catch (err) {
    console.error("Platform stats error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/rating-history/:platform", clerkAuth, async (req, res) => {
  try {
    const { platform } = req.params;

    const history = await prisma.ratingHistory.findMany({
      where: {
        userId: req.user.id,
        platform,
      },
      orderBy: { date: "asc" },
    });

    res.json({
      platform,
      history: history.map((h) => ({
        date: h.date,
        rating: h.rating,
      })),
    });
  } catch (err) {
    console.error("Rating history error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;