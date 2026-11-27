import type { RatingHistoryPoint } from "../../api/types";

export const PORTFOLIO_PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LeetCode",
  codeforces: "Codeforces",
  codechef: "CodeChef",
  hackerrank: "HackerRank",
  atcoder: "AtCoder",
  geeksforgeeks: "GeeksforGeeks",
  github: "GitHub",
  toph: "Toph",
};

export const PORTFOLIO_PLATFORM_COLORS: Record<string, string> = {
  leetcode: "#ffa116",
  codeforces: "#4f8cff",
  codechef: "#7c4dff",
  hackerrank: "#2ec769",
  atcoder: "#ff5b5b",
  geeksforgeeks: "#2ec769",
  github: "#cbd5e1",
  toph: "#3598dc",
};

export function platformLabel(platform: string): string {
  return PORTFOLIO_PLATFORM_LABELS[platform] || platform;
}

export function platformColor(platform: string): string {
  return PORTFOLIO_PLATFORM_COLORS[platform] || "#13d4f1";
}

export function initialsOf(name?: string | null, fallback = "U"): string {
  const parts = (name || fallback).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "never";
  const diffMs = Date.now() - then;
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return "0";
  // if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  // if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(n));
}

export function toDayKey(iso: string): string {
  return iso.slice(0, 10);
}

/** Carry-forward series over the union of dates (raw shared-scale combined chart). */
export function buildCombinedSeries(
  histories: Record<string, RatingHistoryPoint[]>
): { dates: string[]; series: Array<{ platform: string; values: Array<number | null> }> } {
  const dateSet = new Set<string>();
  for (const points of Object.values(histories)) {
    for (const p of points) dateSet.add(toDayKey(p.date));
  }
  const dates = Array.from(dateSet).sort();

  const series = Object.entries(histories)
    .filter(([, points]) => points.length > 0)
    .map(([platform, points]) => {
      const sorted = [...points].sort((a, b) => toDayKey(a.date).localeCompare(toDayKey(b.date)));
      const values: Array<number | null> = [];
      let idx = 0;
      let last: number | null = null;
      for (const date of dates) {
        while (idx < sorted.length && toDayKey(sorted[idx].date) <= date) {
          last = sorted[idx].rating;
          idx++;
        }
        values.push(last);
      }
      return { platform, values };
    });

  return { dates, series };
}

export function sparklinePath(values: number[], width = 90, height = 28): string {
  if (values.length < 2) {
    if (values.length === 1) return `M0,${height / 2} L${width},${height / 2}`;
    return "";
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);
  return values
    .map((v, i) => {
      const x = i * step;
      const y = height - 3 - ((v - min) / range) * (height - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export const DIFFICULTY_META: Array<{ key: "easy" | "medium" | "hard"; label: string; color: string }> = [
  { key: "easy", label: "Easy", color: "#2ec769" },
  { key: "medium", label: "Medium", color: "#ffa116" },
  { key: "hard", label: "Hard", color: "#ff5b5b" },
];

/**
 * Radar "topic mastery" should only show problem-solving topics. Difficulty
 * buckets and programming languages (C++, Java, Python, …) are not topics.
 */
export const RADAR_EXCLUDED_TOPICS = new Set<string>([
  "easy",
  "medium",
  "hard",
  "easy problems",
  "medium problems",
  "hard problems",
  "c",
  "c++",
  "c#",
  "java",
  "python",
  "javascript",
  "typescript",
  "html",
  "css",
  "sql",
  "assembly",
  "raku",
  "matlab",
  "go",
  "rust",
  "ruby",
  "php",
  "swift",
  "kotlin",
  "scala",
  "dart",
  "r",
  "julia",
  "haskell",
  "lua",
  "perl",
  "shell",
  "bash",
  "objective-c",
  "objective-c++",
  "solidity",
  "elixir",
  "erlang",
  "clojure",
  "fortran",
  "cobol",
  "visual basic .net",
  "vb.net",
  "f#",
  "jupyter notebook",
  "dockerfile",
  "makefile",
  "cmake",
  "tex",
  "batchfile",
  "vim script",
  "powershell",
  "groovy",
  "ocaml",
  "lisp",
  "scheme",
  "zig",
  "nim",
  "crystal",
]);

export function isExcludedRadarTopic(name: string): boolean {
  return RADAR_EXCLUDED_TOPICS.has(name.trim().toLowerCase());
}
