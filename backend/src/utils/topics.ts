export interface TopicStat {
  name: string;
  count: number;
}

/**
 * Topic names that are really languages (GitHub repo languages, HackerRank
 * domain badges) or difficulty buckets — not problem-solving topics.
 */
export const NON_TOPIC_NAMES = new Set<string>([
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

export function isTopicName(name: unknown): name is string {
  if (typeof name !== "string") return false;
  const clean = name.trim();
  return clean.length > 0 && !NON_TOPIC_NAMES.has(clean.toLowerCase());
}

/** Parse the raw `topicStats` JSON column into clean `{ name, count }` entries. */
export function normalizeTopicStats(value: unknown): TopicStat[] {
  if (!Array.isArray(value)) return [];

  const topics: TopicStat[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const count = Number(record.count);

    if (!isTopicName(name) || !Number.isFinite(count) || count <= 0) continue;
    topics.push({ name, count: Math.round(count) });
  }
  return topics;
}
