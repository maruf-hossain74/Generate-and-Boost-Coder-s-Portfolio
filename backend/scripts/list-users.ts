import prisma from "../src/db/prisma";

async function main() {
  const users = await prisma.user.findMany({
    where: { cpfolioId: { not: null } },
    select: {
      cpfolioId: true,
      displayName: true,
      userStats: { select: { totalSolved: true, platformsConnected: true, earnedPoints: true } },
      platformConnections: {
        where: { isConnected: true },
        select: { platform: true, handle: true, rating: true, rankLabel: true, rankPosition: true },
      },
    },
    take: 10,
  });
  console.log(JSON.stringify(users, null, 2));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
