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
        badges: true,
        certifications: true,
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
  // Derived from the platform rows on screen so the KPI can never drift from
  // the "Solved" column (a failed fetcher previously dropped the total).
  const platformsTotalSolved = platforms.reduce(
    (sum, p) => (p.platform === "github" ? sum : sum + (p.totalSolved || 0)),
    0
  );
  const platformsWithRatings = platforms.map((p) => {
    const ratingFields =
      PLATFORM_RATING_FIELDS[p.platform as keyof typeof PLATFORM_RATING_FIELDS];
    return {
      platform: p.platform,
      handle: p.handle,
      profileUrl: p.profileUrl,
      totalSolved: p.totalSolved || 0,
      topics: p.topics || [],
      badges: Array.isArray(p.badges) ? p.badges : [],
      certifications: Array.isArray(p.certifications) ? p.certifications : [],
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
          { earnedPoints: stats.earnedPoints, totalSolved: { gt: platformsTotalSolved } },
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
    stats: {
      ...stats,
      totalSolved: platformsTotalSolved,
      globalRank,
      rankPercentile,
      totalUsers,
      difficultySplit,
    },
    platforms: platformsWithRatings,
    topicMastery,
  };
}

/** Lifetime contest-rating history grouped by platform. */
export async function getRatingHistories(userId: string) {
  const rows = await prisma.ratingHistory.findMany({
    where: { userId },
    orderBy: { date: "asc" },
    select: {
      platform: true,
      date: true,
      rating: true,
      contestName: true,
      contestUrl: true,
    },
  });

  const histories: Record<
    string,
    Array<{
      date: string;
      rating: number;
      contestName?: string;
      contestUrl?: string;
    }>
  > = {};
  for (const row of rows) {
    (histories[row.platform] ||= []).push({
      // Full timestamp keeps multiple contests on the same day distinct.
      date: row.date.toISOString(),
      rating: row.rating,
      ...(row.contestName ? { contestName: row.contestName } : {}),
      ...(row.contestUrl ? { contestUrl: row.contestUrl } : {}),
    });
  }
  return histories;
}

/**
 * Submission activity for one calendar year — or, when `year` is omitted, for
 * every year on record (the portfolio default). Day buckets are UTC so they
 * line up with every fetcher's aggregation.
 */
export async function getActivity(userId: string, year?: number) {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const isAllTime = year === undefined;

  // Only the dates matter; a user has at most a few thousand of them.
  const yearRows = await prisma.dailySubmission.findMany({
    where: { userId, count: { gt: 0 } },
    select: { date: true },
    orderBy: { date: "asc" },
  });

  // Always offer the current year even before the first submission of it.
  const years = [...new Set([currentYear, ...yearRows.map((r) => r.date.getUTCFullYear())])].sort(
    (a, b) => b - a
  );

  const windowStart = isAllTime
    ? yearRows[0]?.date ?? new Date(Date.UTC(currentYear, 0, 1))
    : new Date(Date.UTC(year, 0, 1));
  const nextWindowStart = isAllTime ? undefined : new Date(Date.UTC(year + 1, 0, 1));

  const rows = await prisma.dailySubmission.groupBy({
    by: ["date"],
    where: {
      userId,
      date: { gte: windowStart, ...(nextWindowStart ? { lt: nextWindowStart } : {}) },
    },
    _sum: { count: true },
    orderBy: { date: "asc" },
  });

  const submissions = rows
    .map((r) => ({
      date: r.date.toISOString().split("T")[0],
      count: r._sum.count || 0,
    }))
    .filter((s) => s.count > 0);

  const total = submissions.reduce((sum, s) => sum + s.count, 0);
  const activeDays = submissions.length;

  // Walk every day (not just stored rows) so gaps break the run correctly.
  const countByDate = new Map(submissions.map((s) => [s.date, s.count]));
  const todayMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  let windowEnd: Date;
  if (isAllTime) {
    windowEnd = todayMidnight;
  } else if (year === currentYear) {
    windowEnd = todayMidnight;
  } else {
    windowEnd = new Date(Date.UTC(year, 11, 31));
  }

  let longestRun = 0;
  let run = 0;
  const cursor = new Date(windowStart);
  while (cursor <= windowEnd) {
    const key = cursor.toISOString().slice(0, 10);
    if ((countByDate.get(key) || 0) > 0) {
      run++;
      longestRun = Math.max(longestRun, run);
    } else {
      run = 0;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const perActiveDay = activeDays > 0 ? Math.round((total / activeDays) * 10) / 10 : 0;

  return {
    // null = every year on record.
    year: isAllTime ? null : year,
    years,
    submissions,
    summary: { total, activeDays, longestRun, perActiveDay },
  };
}

export async function getPlatformRatingHistory(userId: string, platform: string) {
  const history = await prisma.ratingHistory.findMany({
    where: { userId, platform },
    orderBy: { date: "asc" },
    select: {
      date: true,
      rating: true,
      contestName: true,
      contestUrl: true,
    },
  });
  return history.map((h) => ({
    date: h.date,
    rating: h.rating,
    ...(h.contestName ? { contestName: h.contestName } : {}),
    ...(h.contestUrl ? { contestUrl: h.contestUrl } : {}),
  }));
}

/**
 * The UI shows at most 200 rows (10 pages of 20) but filters by platform on the
 * client, so the payload has to carry every platform's rows; otherwise a
 * narrow platform (e.g. 60 GFG solves) would be cut by the global window.
 */
const SUBMISSION_FEED_LIMIT = 500;

export async function getSubmissions(userId: string) {
  const rows = await prisma.problemSubmission.findMany({
    where: { userId },
    orderBy: { submittedAt: "desc" },
    take: SUBMISSION_FEED_LIMIT,
    select: {
      id: true,
      platform: true,
      problemName: true,
      problemUrl: true,
      verdict: true,
      language: true,
      submittedAt: true,
    },
  });

  return {
    submissions: rows.map((row) => ({
      ...row,
      submittedAt: row.submittedAt.toISOString(),
    })),
    total: rows.length,
  };
}
