import axios from "axios";
import prisma from "../../prisma/client";

interface CodeforcesContest {
  id: number;
  name: string;
  phase: string;
  startTimeSeconds: number;
  durationSeconds: number;
}

interface CodeforcesResponse {
  status: string;
  result: CodeforcesContest[];
}

interface LeetCodeContest {
  title: string;
  titleSlug: string;
  startTime: number;
  duration: number;
}

interface LeetCodeResponse {
  data: {
    upcomingContests: LeetCodeContest[];
  };
}

interface CodeChefContest {
  contest_code: string;
  contest_name: string;
  contest_start_date: string;
  contest_start_date_iso: string;
  contest_duration: string;
  contest_description: string;
}

interface CodeChefResponse {
  future_contests: CodeChefContest[];
}

async function fetchCodeforces(): Promise<void> {
  try {
    const res = await axios.get<CodeforcesResponse>("https://codeforces.com/api/contest.list");
    if (res.data?.status !== "OK") return;

    const upcoming = res.data.result.filter((c) => c.phase === "BEFORE");
    for (const c of upcoming) {
      const existing = await prisma.contest.findFirst({
        where: { platform: "codeforces", name: c.name },
      });

      if (existing) {
        await prisma.contest.update({
          where: { id: existing.id },
          data: {
            platform: "codeforces",
            name: c.name,
            description: "",
            url: `https://codeforces.com/contest/${c.id}`,
            startTime: new Date(c.startTimeSeconds * 1000),
            duration: c.durationSeconds || 0,
            isActive: true,
          },
        });
      } else {
        await prisma.contest.create({
          data: {
            platform: "codeforces",
            name: c.name,
            description: "",
            url: `https://codeforces.com/contest/${c.id}`,
            startTime: new Date(c.startTimeSeconds * 1000),
            duration: c.durationSeconds || 0,
            isActive: true,
          },
        });
      }
    }
  } catch (err) {
    console.error("Codeforces contest fetch error:", err);
  }
}

async function fetchLeetcode(): Promise<void> {
  try {
    const res = await axios.post<LeetCodeResponse>("https://leetcode.com/graphql", {
      query: `{
        upcomingContests {
          title
          titleSlug
          startTime
          duration
        }
      }`,
    });

    const contests = res.data?.data?.upcomingContests || [];
    for (const c of contests) {
      const existing = await prisma.contest.findFirst({
        where: { platform: "leetcode", name: c.title },
      });

      if (existing) {
        await prisma.contest.update({
          where: { id: existing.id },
          data: {
            platform: "leetcode",
            name: c.title,
            description: "",
            url: `https://leetcode.com/contest/${c.titleSlug}`,
            startTime: new Date(c.startTime * 1000),
            duration: c.duration || 0,
            isActive: true,
          },
        });
      } else {
        await prisma.contest.create({
          data: {
            platform: "leetcode",
            name: c.title,
            description: "",
            url: `https://leetcode.com/contest/${c.titleSlug}`,
            startTime: new Date(c.startTime * 1000),
            duration: c.duration || 0,
            isActive: true,
          },
        });
      }
    }
  } catch (err) {
    console.error("LeetCode contest fetch error:", err);
  }
}

async function fetchCodechef(): Promise<void> {
  try {
    const res = await axios.get<CodeChefResponse>("https://www.codechef.com/api/list/contests/all", {
      timeout: 10000,
    });

    const future = res.data?.future_contests || [];
    for (const c of future) {
      const name = c.contest_name || c.contest_code;
      const existing = await prisma.contest.findFirst({
        where: { platform: "codechef", name },
      });

      if (existing) {
        await prisma.contest.update({
          where: { id: existing.id },
          data: {
            platform: "codechef",
            name,
            description: c.contest_description || "",
            url: `https://www.codechef.com/${c.contest_code}`,
            startTime: new Date(c.contest_start_date_iso || c.contest_start_date),
            duration: parseInt(c.contest_duration) * 60 || 0,
            isActive: true,
          },
        });
      } else {
        await prisma.contest.create({
          data: {
            platform: "codechef",
            name,
            description: c.contest_description || "",
            url: `https://www.codechef.com/${c.contest_code}`,
            startTime: new Date(c.contest_start_date_iso || c.contest_start_date),
            duration: parseInt(c.contest_duration) * 60 || 0,
            isActive: true,
          },
        });
      }
    }
  } catch (err) {
    console.error("CodeChef contest fetch error:", err);
  }
}

export async function refreshContests(): Promise<void> {
  await Promise.allSettled([
    fetchCodeforces(),
    fetchLeetcode(),
    fetchCodechef(),
  ]);

  await prisma.contest.deleteMany({
    where: { startTime: { lt: new Date() }, isActive: true },
  });
}