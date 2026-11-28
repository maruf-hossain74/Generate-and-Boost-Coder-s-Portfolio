import prisma from "../../db/prisma";
import { isTopicName, normalizeTopicStats } from "../../lib/topics";
import { TtlCache } from "../../lib/ttlCache";
import { PLATFORM_RATING_FIELDS } from "../platforms/platform.constants";

const totalUsersCache = new TtlCache<number>(5 * 60_000, 5);

export async function getTotalUsers(): Promise<number> {
  const cached = totalUsersCache.get("all");
  if (cached !== undefined) return cached;
  const count = await prisma.userStats.count();
  totalUsersCache.set("all", count);
  return count;
}

export async function getPortfolio(cpfolioId: string) {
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
  if (!user) return null;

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

  // Aggregate solved-problem counts per topic. Languages (C++, Java, Python, …)
  // and difficulty buckets are filtered out — they are not topics.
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

  const statsRecord = stats as Record<string, unknown> | null;
  const platformsWithRatings = platforms.map((p) => {
    const ratingFields =
      PLATFORM_RATING_FIELDS[p.platform as keyof typeof PLATFORM_RATING_FIELDS];
    return {
      platform: p.platform,
      handle: p.handle,
      profileUrl: p.profileUrl,
      totalSolved: p.totalSolved || 0,
      topics: p.topics || [],
      dayStreak: p.dayStreak || 0,
      bestStreak: p.bestStreak || 0,
      rating: ratingFields ? Number(statsRecord?.[ratingFields.current] ?? 0) : 0,
      maxRating: ratingFields ? Number(statsRecord?.[ratingFields.max] ?? 0) : 0,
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

  return {
    user,
    stats: { ...stats, globalRank, rankPercentile, totalUsers, difficultySplit },
    platforms: platformsWithRatings,
    topicMastery,
  };
}

/** Lifetime contest-rating history grouped by platform. */
export async function getRatingHistories(userId: string) {
  const rows = await prisma.ratingHistory.findMany({
    where: { userId },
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
  return histories;
}

/** Rolling 365-day submission activity with summary statistics. */
export async function getActivity(userId: string) {
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - 364);

  const rows = await prisma.dailySubmission.groupBy({
    by: ["date"],
    where: { userId, date: { gte: start } },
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

  return { submissions, summary: { total, activeDays, longestRun, perActiveDay } };
}

export async function getPlatformRatingHistory(userId: string, platform: string) {
  const history = await prisma.ratingHistory.findMany({
    where: { userId, platform },
    orderBy: { date: "asc" },
  });
  return history.map((h) => ({ date: h.date, rating: h.rating }));
}
