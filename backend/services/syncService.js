const PlatformConnection = require("../models/PlatformConnection");
const UserStats = require("../models/UserStats");
const DailySubmissions = require("../models/DailySubmissions");

const fetchers = {
  leetcode: require("./fetchers/leetcode"),
  codeforces: require("./fetchers/codeforces"),
  hackerrank: require("./fetchers/hackerrank"),
  codechef: require("./fetchers/codechef"),
  atcoder: require("./fetchers/atcoder"),
  geeksforgeeks: require("./fetchers/geeksforgeeks"),
  github: require("./fetchers/github"),
};

async function syncUser(userId) {
  try {
    const connections = await PlatformConnection.find({
      userId,
      isConnected: true,
    });

    if (connections.length === 0) return;

    let totalSolved = 0;
    let maxCfRating = 0, currentCfRating = 0;
    let maxLcRating = 0, currentLcRating = 0;
    let maxCcRating = 0, currentCcRating = 0;
    let maxHrRating = 0, currentHrRating = 0;
    let maxAtRating = 0, currentAtRating = 0;
    let maxGfgRating = 0, currentGfgRating = 0;
    let maxStreak = 0;
    let currentStreak = 0;

    for (const conn of connections) {
      const fetcher = fetchers[conn.platform];
      if (!fetcher) continue;

      const data = await fetcher.fetch(conn.handle, userId);
      if (!data) continue;

      if (conn.platform === "codeforces") {
        currentCfRating = data.rating || 0;
        maxCfRating = data.maxRating || 0;
      } else if (conn.platform === "leetcode") {
        currentLcRating = data.rating || 0;
        maxLcRating = data.maxRating || 0;
      } else if (conn.platform === "codechef") {
        currentCcRating = data.rating || 0;
        maxCcRating = data.maxRating || 0;
      } else if (conn.platform === "hackerrank") {
        currentHrRating = data.rating || 0;
        maxHrRating = data.maxRating || 0;
      } else if (conn.platform === "atcoder") {
        currentAtRating = data.rating || 0;
        maxAtRating = data.maxRating || 0;
      } else if (conn.platform === "geeksforgeeks") {
        currentGfgRating = data.rating || 0;
        maxGfgRating = data.maxRating || 0;
      }

      totalSolved += data.totalSolved || 0;
      currentStreak = Math.max(currentStreak, data.dayStreak || 0);
      maxStreak = Math.max(maxStreak, data.bestStreak || 0);

      if (data.submissions && data.submissions.length > 0) {
        const bulkOps = data.submissions.map((s) => ({
          updateOne: {
            filter: {
              userId,
              platform: conn.platform,
              date: new Date(s.date),
            },
            update: { $set: { count: s.count } },
            upsert: true,
          },
        }));
        if (bulkOps.length > 0) {
          await DailySubmissions.bulkWrite(bulkOps, { ordered: false });
        }
      }

      conn.totalSolved = data.totalSolved || 0;
      conn.topics = (data.topics || []).slice(0, 20);
      conn.lastSyncedAt = new Date();
      await conn.save();
    }

    const allRatings = [currentCfRating, currentLcRating, currentCcRating, currentHrRating, currentAtRating, currentGfgRating].filter(r => r > 0);
    const avgRating = allRatings.length > 0 ? allRatings.reduce((a, b) => a + b, 0) / allRatings.length : 0;
    const earnedPoints = 0.5 * avgRating + 0.25 * totalSolved + 0.25 * maxStreak;

    await UserStats.findOneAndUpdate(
      { userId },
      {
        totalSolved,
        maxCfRating, currentCfRating,
        maxLcRating, currentLcRating,
        maxCcRating, currentCcRating,
        maxHrRating, currentHrRating,
        maxAtRating, currentAtRating,
        maxGfgRating, currentGfgRating,
        dayStreak: currentStreak,
        bestStreak: maxStreak,
        earnedPoints: Math.round(earnedPoints * 100) / 100,
        lastUpdated: new Date(),
      }
    );
  } catch {
    /* silenty fail for individual sync */
  }
}

async function syncAllUsers() {
  try {
    const connected = await PlatformConnection.distinct("userId", {
      isConnected: true,
    });

    for (const userId of connected) {
      await syncUser(userId);
    }
  } catch {
    /* silenty fail for batch sync */
  }
}

module.exports = { syncUser, syncAllUsers };
