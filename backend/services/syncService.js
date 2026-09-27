const prisma = require("../prisma/client");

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
    const connections = await prisma.platformConnection.findMany({
      where: { userId, isConnected: true },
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
          where: {
            userId_platform_date: {
              userId,
              platform: conn.platform,
              date: new Date(s.date),
            },
          },
          update: { count: s.count },
          create: {
            userId,
            platform: conn.platform,
            date: new Date(s.date),
            count: s.count,
          },
        }));

        for (const op of bulkOps) {
          await prisma.dailySubmission.upsert(op);
        }
      }

      await prisma.platformConnection.update({
        where: { id: conn.id },
        data: {
          totalSolved: data.totalSolved || 0,
          topics: (data.topics || []).slice(0, 20),
          dayStreak: data.dayStreak || 0,
          bestStreak: data.bestStreak || 0,
          lastSyncedAt: new Date(),
          rating: data.rating || 0,
          maxRating: data.maxRating || 0,
        },
      });

      if (data.rating && data.rating > 0) {
        await prisma.ratingHistory.upsert({
          where: {
            userId_platform_date: {
              userId,
              platform: conn.platform,
              date: new Date(),
            },
          },
          update: { rating: data.rating },
          create: {
            userId,
            platform: conn.platform,
            date: new Date(),
            rating: data.rating,
          },
        });
      }
    }

    const allRatings = [
      currentCfRating, currentLcRating, currentCcRating,
      currentHrRating, currentAtRating, currentGfgRating,
    ].filter((r) => r > 0);
    const avgRating = allRatings.length > 0 ? allRatings.reduce((a, b) => a + b, 0) / allRatings.length : 0;
    const earnedPoints = 0.5 * avgRating + 0.25 * totalSolved + 0.25 * maxStreak;

    await prisma.userStats.upsert({
      where: { userId },
      update: {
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
        platformRatings: {
          codeforces: currentCfRating,
          leetcode: currentLcRating,
          codechef: currentCcRating,
          hackerrank: currentHrRating,
          atcoder: currentAtRating,
          geeksforgeeks: currentGfgRating,
        },
      },
      create: {
        userId,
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
        platformRatings: {
          codeforces: currentCfRating,
          leetcode: currentLcRating,
          codechef: currentCcRating,
          hackerrank: currentHrRating,
          atcoder: currentAtRating,
          geeksforgeeks: currentGfgRating,
        },
      },
    });
  } catch (err) {
    console.error(`Sync failed for user ${userId}:`, err);
  }
}

async function syncAllUsers() {
  try {
    const connections = await prisma.platformConnection.findMany({
      where: { isConnected: true },
      distinct: ["userId"],
      select: { userId: true },
    });

    for (const conn of connections) {
      await syncUser(conn.userId);
    }
  } catch (err) {
    console.error("Batch sync failed:", err);
  }
}

module.exports = { syncUser, syncAllUsers };