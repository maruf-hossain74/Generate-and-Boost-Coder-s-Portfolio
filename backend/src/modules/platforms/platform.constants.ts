import type { Platform } from "@cpfolio/contracts/models";

/** Mapping from platform to the `UserStats` columns holding its ratings. */
export const PLATFORM_RATING_FIELDS = {
  leetcode: { current: "currentLcRating", max: "maxLcRating" },
  codeforces: { current: "currentCfRating", max: "maxCfRating" },
  codechef: { current: "currentCcRating", max: "maxCcRating" },
  hackerrank: { current: "currentHrRating", max: "maxHrRating" },
  atcoder: { current: "currentAtRating", max: "maxAtRating" },
  geeksforgeeks: { current: "currentGfgRating", max: "maxGfgRating" },
  toph: { current: "currentTophRating", max: "maxTophRating" },
} as const;

export type RatedPlatform = keyof typeof PLATFORM_RATING_FIELDS;

export function isRatedPlatform(platform: string): platform is RatedPlatform {
  return platform in PLATFORM_RATING_FIELDS;
}

/** Tailwind background classes used by the dashboard solved-by-platform bars. */
export const PLATFORM_CHART_COLORS: Record<string, string> = {
  leetcode: "bg-orange-400",
  codeforces: "bg-accent-cyan",
  hackerrank: "bg-green-500",
  codechef: "bg-purple-500",
  atcoder: "bg-red-500",
  geeksforgeeks: "bg-green-400",
  github: "bg-gray-400",
  toph: "bg-blue-500",
};

/** Public profile URL builders for each platform. */
export const PLATFORM_URLS: Record<string, (handle: string) => string> = {
  leetcode: (handle) => `https://leetcode.com/u/${handle}/`,
  codeforces: (handle) => `https://codeforces.com/profile/${handle}`,
  hackerrank: (handle) => `https://www.hackerrank.com/profile/${handle}`,
  codechef: (handle) => `https://www.codechef.com/users/${handle}`,
  atcoder: (handle) => `https://atcoder.jp/users/${handle}`,
  geeksforgeeks: (handle) => `https://www.geeksforgeeks.org/user/${handle}/`,
  github: (handle) => `https://github.com/${handle}`,
  toph: (handle) => `https://toph.co/u/${handle}`,
};

export function profileUrlFor(platform: Platform | string, handle: string): string {
  return PLATFORM_URLS[platform]?.(handle) || "";
}
