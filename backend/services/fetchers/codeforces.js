const axios = require("axios");
const RatingHistory = require("../../models/RatingHistory");

const CF_API = "https://codeforces.com/api";

const RANK_ORDER = [
  "newbie",
  "pupil",
  "specialist",
  "expert",
  "candidate master",
  "master",
  "international master",
  "grandmaster",
  "international grandmaster",
  "legendary grandmaster",
];

function getRankLabel(rating) {
  if (rating >= 3000) return "Legendary Grandmaster";
  if (rating >= 2600) return "International Grandmaster";
  if (rating >= 2400) return "Grandmaster";
  if (rating >= 2300) return "International Master";
  if (rating >= 2100) return "Master";
  if (rating >= 1900) return "Candidate Master";
  if (rating >= 1600) return "Expert";
  if (rating >= 1400) return "Specialist";
  if (rating >= 1200) return "Pupil";
  return "Newbie";
}

async function fetch(handle, userId) {
  try {
    const [infoRes, statusRes, ratingRes] = await Promise.all([
      axios.get(`${CF_API}/user.info?handles=${handle}`),
      axios.get(`${CF_API}/user.status?handle=${handle}&from=1&count=10000`),
      axios.get(`${CF_API}/user.rating?handle=${handle}`).catch(() => null),
    ]);

    if (infoRes.data?.status !== "OK") return null;
    const user = infoRes.data.result[0];
    if (!user) return null;

    if (ratingRes?.data?.status === "OK" && ratingRes.data.result && userId) {
      const historyOps = ratingRes.data.result.map((entry) => ({
        updateOne: {
          filter: { userId, platform: "codeforces", date: new Date(entry.ratingUpdateTimeSeconds * 1000) },
          update: { $set: { rating: entry.newRating } },
          upsert: true,
        },
      }));
      if (historyOps.length > 0) {
        await RatingHistory.bulkWrite(historyOps, { ordered: false });
      }
    }

    const submissions = statusRes.data?.result || [];
    const solved = new Set();
    const dayCount = {};

    for (const sub of submissions) {
      if (sub.verdict === "OK") {
        const key = `${sub.problem.contestId}-${sub.problem.index}`;
        solved.add(key);

        const date = new Date(sub.creationTimeSeconds * 1000)
          .toISOString()
          .split("T")[0];
        dayCount[date] = (dayCount[date] || 0) + 1;
      }
    }

    let currentStreak = 0;
    let bestStreak = 0;
    const sortedDates = Object.keys(dayCount).sort().reverse();
    if (sortedDates.length > 0) {
      const today = new Date().toISOString().split("T")[0];
      let check = new Date(today);
      for (let i = 0; i < 365; i++) {
        const ds = check.toISOString().split("T")[0];
        if (dayCount[ds]) {
          currentStreak++;
        } else if (ds !== today) {
          break;
        }
        check.setDate(check.getDate() - 1);
      }

      bestStreak = sortedDates.length > 0 ? 1 : 0;
      let run = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const prev = new Date(sortedDates[i - 1]);
        const curr = new Date(sortedDates[i]);
        const diffMs = Math.abs(curr - prev);
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          run++;
          bestStreak = Math.max(bestStreak, run);
        } else {
          run = 1;
        }
      }
    }

    const totalSolved = solved.size;
    const rating = user.rating || 0;
    const maxRating = user.maxRating || 0;

    const submissionsArr = Object.entries(dayCount).map(([date, count]) => ({
      date,
      count,
    }));

    const topicsMap = {};
    for (const sub of submissions) {
      if (sub.verdict === "OK" && sub.problem.tags) {
        for (const tag of sub.problem.tags) {
          topicsMap[tag] = (topicsMap[tag] || 0) + 1;
        }
      }
    }
    const topics = Object.entries(topicsMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalSolved,
      rating,
      maxRating,
      rank: getRankLabel(rating),
      globalRank: 0,
      dayStreak: currentStreak,
      bestStreak,
      topics,
      submissions: submissionsArr,
    };
  } catch {
    return null;
  }
}

module.exports = { fetch };
