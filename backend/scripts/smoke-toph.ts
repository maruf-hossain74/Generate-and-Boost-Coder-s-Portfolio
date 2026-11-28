import { tophFetcher } from "../src/integrations/fetchers/toph";

async function main() {
  const handle = process.argv[2] || "aniks2645";
  const valid = await tophFetcher.validateHandle(handle);
  console.log("validateHandle:", valid);
  if (!valid) return;
  const result = await tophFetcher.fetch(handle, "smoke-test");
  if (result.error) {
    console.error("error:", result.error);
    return;
  }
  const d = result.data!;
  console.log(JSON.stringify({
    totalSolved: d.totalSolved,
    rating: d.rating,
    maxRating: d.maxRating,
    rank: d.rank,
    globalRank: d.globalRank,
    dayStreak: d.dayStreak,
    bestStreak: d.bestStreak,
    topics: d.topics.length,
    sampleTopics: d.topics.slice(0, 5),
    submissions: d.submissions.length,
    nonZeroSubs: d.submissions.filter((s) => s.count > 0).length,
    ratingHistory: d.ratingHistory?.length,
    lastHistory: d.ratingHistory?.slice(-2),
    durationMs: result.durationMs,
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
