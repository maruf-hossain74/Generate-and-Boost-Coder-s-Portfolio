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
