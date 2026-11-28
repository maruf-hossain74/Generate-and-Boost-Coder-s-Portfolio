import { tophFetcher } from "../src/integrations/fetchers/toph";
import prisma from "../src/db/prisma";

async function main() {
  const handle = process.argv[2] || "aniks2645";
  const user = await prisma.user.findFirst({ where: { cpfolioId: "cpfolio" } });
  if (!user) {
    console.error("No user with cpfolioId=cpfolio");
    process.exit(1);
  }
  const userId = user.id;

  const result = await tophFetcher.fetch(handle, userId);
  if (result.error || !result.data) {
    console.error("fetch failed:", result.error);
    process.exit(1);
  }
  const d = result.data;

  // Non-regressing max + rank persistence, mirroring syncService logic
  const existing = await prisma.userStats.findUnique({ where: { userId } });
  const maxToph = Math.max(existing?.maxTophRating || 0, d.maxRating || 0);

  await prisma.platformConnection.upsert({
    where: { userId_platform: { userId, platform: "toph" } },
    update: {
      totalSolved: d.totalSolved,
      topics: d.topics.slice(0, 20).map((t) => t.name),
      dayStreak: d.dayStreak,
      bestStreak: d.bestStreak,
      rating: d.rating,
      maxRating: d.maxRating,
      rankLabel: d.rank,
      rankPosition: d.globalRank,
      lastSyncedAt: new Date(),
      isConnected: true,
      handle,
      profileUrl: `https://toph.co/u/${handle}`,
    },
    create: {
      userId,
      platform: "toph",
      handle,
      profileUrl: `https://toph.co/u/${handle}`,
      isConnected: true,
      totalSolved: d.totalSolved,
      topics: d.topics.slice(0, 20).map((t) => t.name),
      dayStreak: d.dayStreak,
      bestStreak: d.bestStreak,
      rating: d.rating,
      maxRating: d.maxRating,
      rankLabel: d.rank,
      rankPosition: d.globalRank,
      lastSyncedAt: new Date(),
    },
  });

  await prisma.userStats.upsert({
    where: { userId },
    update: { currentTophRating: d.rating, maxTophRating: maxToph },
    create: { userId, currentTophRating: d.rating, maxTophRating: maxToph },
  });

  if (d.ratingHistory?.length) {
    await prisma.ratingHistory.createMany({
      data: d.ratingHistory.map((r) => ({ userId, platform: "toph", date: r.date, rating: r.rating })),
      skipDuplicates: true,
    });
  }

  const verify = await prisma.platformConnection.findUnique({
    where: { userId_platform: { userId, platform: "toph" } },
  });
  console.log("persisted:", JSON.stringify({
    handle: verify?.handle,
    rating: verify?.rating,
    maxRating: verify?.maxRating,
    rankLabel: verify?.rankLabel,
    rankPosition: verify?.rankPosition,
    totalSolved: verify?.totalSolved,
    topics: verify?.topics?.length,
  }));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
