const express = require("express");
const User = require("../models/User");
const UserStats = require("../models/UserStats");
const LeaderboardCache = require("../models/LeaderboardCache");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      UserStats.aggregate([
        { $sort: { earnedPoints: -1, totalSolved: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            userId: 1,
            totalSolved: 1,
            earnedPoints: 1,
            currentCfRating: 1,
            currentLcRating: 1,
            currentCcRating: 1,
            currentHrRating: 1,
            currentAtRating: 1,
            currentGfgRating: 1,
            dayStreak: 1,
            bestStreak: 1,
            "user.displayName": 1,
            "user.codefolioId": 1,
            "user.avatar": 1,
          },
        },
      ]),
      UserStats.countDocuments({}),
    ]);

    const entries = [];
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const rank = skip + i + 1;
      const userId = u.userId;

      let rankChange = 0;
      if (userId) {
        const cache = await LeaderboardCache.findOne({ userId });
        if (cache) {
          rankChange = cache.rank - rank;
        }
        await LeaderboardCache.findOneAndUpdate(
          { userId },
          { totalScore: u.earnedPoints || 0, totalSolved: u.totalSolved || 0, cfRating: u.currentCfRating || 0, streak: u.dayStreak || 0, rank, lastUpdated: new Date() },
          { upsert: true }
        );
      }

      const score = u.earnedPoints || (0.5 * (u.currentCfRating || 0) + 0.25 * (u.totalSolved || 0) + 0.25 * (u.bestStreak || 0));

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
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) {
      return res.json({ leaderboard: [] });
    }

    const regex = new RegExp(q, "i");
    const users = await User.find({
      $or: [{ displayName: regex }, { codefolioId: regex }],
    }).select("_id displayName codefolioId avatar");

    if (users.length === 0) {
      return res.json({ leaderboard: [] });
    }

    const userIds = users.map((u) => u._id);
    const stats = await UserStats.find({ userId: { $in: userIds } });

    const statsMap = {};
    for (const s of stats) {
      statsMap[s.userId.toString()] = s;
    }

    const allStats = await UserStats.find({}).sort({ earnedPoints: -1, totalSolved: -1 });
    const rankMap = {};
    allStats.forEach((s, i) => {
      rankMap[s.userId.toString()] = i + 1;
    });

    const entries = users
      .map((u) => {
        const s = statsMap[u._id.toString()];
        const score = s?.earnedPoints || (0.5 * (s?.currentCfRating || 0) + 0.25 * (s?.totalSolved || 0) + 0.25 * (s?.bestStreak || 0));
        return {
          rank: rankMap[u._id.toString()] || 0,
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
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/platform/:platform", async (req, res) => {
  try {
    const { platform } = req.params;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const platformRatingFields = {
      codeforces: "currentCfRating",
      leetcode: "currentLcRating",
      codechef: "currentCcRating",
      hackerrank: "currentHrRating",
      atcoder: "currentAtRating",
      geeksforgeeks: "currentGfgRating",
    };
    const sortField = platformRatingFields[platform] || "totalSolved";

    const [stats, total] = await Promise.all([
      UserStats.aggregate([
        { $match: { [sortField]: { $gt: 0 } } },
        { $sort: { [sortField]: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            totalSolved: 1,
            earnedPoints: 1,
            currentCfRating: 1,
            currentLcRating: 1,
            currentCcRating: 1,
            currentHrRating: 1,
            currentAtRating: 1,
            currentGfgRating: 1,
            dayStreak: 1,
            "user.displayName": 1,
            "user.codefolioId": 1,
            "user.avatar": 1,
          },
        },
      ]),
      UserStats.countDocuments({ [sortField]: { $gt: 0 } }),
    ]);

    const platformRatingFieldsFull = {
      codeforces: "currentCfRating",
      leetcode: "currentLcRating",
      codechef: "currentCcRating",
      hackerrank: "currentHrRating",
      atcoder: "currentAtRating",
      geeksforgeeks: "currentGfgRating",
    };
    const ratingField = platformRatingFieldsFull[platform] || "currentCfRating";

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
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
