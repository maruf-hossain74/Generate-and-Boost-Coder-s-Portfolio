const express = require("express");
const prisma = require("../prisma/client");
const { clerkAuth } = require("../middleware/clerkAuth");

const router = express.Router();

router.get("/profile", clerkAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        clerkId: true,
        email: true,
        codefolioId: true,
        displayName: true,
        avatar: true,
        bio: true,
        badges: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({ user });
  } catch (err) {
    console.error("Profile fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.put("/profile", clerkAuth, async (req, res) => {
  try {
    const { displayName, bio, codefolioId, avatar, badges } = req.body;

    if (codefolioId) {
      const existing = await prisma.user.findFirst({
        where: {
          codefolioId,
          NOT: { id: req.user.id },
        },
      });
      if (existing) {
        return res.status(409).json({ error: "CodeFolio ID already taken" });
      }
    }

    const updates = {};
    if (displayName !== undefined) updates.displayName = displayName;
    if (bio !== undefined) updates.bio = bio;
    if (codefolioId !== undefined) updates.codefolioId = codefolioId;
    if (avatar !== undefined) updates.avatar = avatar;
    if (badges !== undefined) updates.badges = badges;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updates,
    });

    const { clerkId, providerId, ...safeUser } = user;
    res.json({ user: safeUser });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "CodeFolio ID already taken" });
    }
    console.error("Profile update error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/account", clerkAuth, async (req, res) => {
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

    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    console.error("Account deletion error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/portfolio/:codefolioId", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { codefolioId: req.params.codefolioId },
    });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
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
          dayStreak: true,
          bestStreak: true,
        },
      }),
    ]);

    const allTopics = {};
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

    const platformRatingMap = {
      leetcode: { current: "currentLcRating", max: "maxLcRating" },
      codeforces: { current: "currentCfRating", max: "maxCfRating" },
      codechef: { current: "currentCcRating", max: "maxCcRating" },
      hackerrank: { current: "currentHrRating", max: "maxHrRating" },
      atcoder: { current: "currentAtRating", max: "maxAtRating" },
      geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
    };

    const platformsWithRatings = platforms.map((p) => {
      const ratingFields = platformRatingMap[p.platform];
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

    const { clerkId: _, providerId: __, ...safeUser } = user;
    res.json({
      user: safeUser,
      stats: { ...stats, globalRank },
      platforms: platformsWithRatings,
      topicMastery,
    });
  } catch (err) {
    console.error("Portfolio fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/portfolio/:codefolioId/rating-history/:platform", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { codefolioId: req.params.codefolioId },
    });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const history = await prisma.ratingHistory.findMany({
      where: {
        userId: user.id,
        platform: req.params.platform,
      },
      orderBy: { date: "asc" },
    });

    res.json({
      platform: req.params.platform,
      history: history.map((h) => ({
        date: h.date,
        rating: h.rating,
      })),
    });
  } catch (err) {
    console.error("Rating history fetch error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;