import { z } from "zod";
import { PlatformSchema } from "../models/index";

export const FetcherErrorCodeSchema = z.enum([
  "NETWORK_ERROR",
  "PARSE_ERROR",
  "RATE_LIMITED",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "UNKNOWN",
]);

export type FetcherErrorCode = z.infer<typeof FetcherErrorCodeSchema>;

export const FetcherErrorSchema = z.object({
  code: FetcherErrorCodeSchema,
  message: z.string(),
  platform: PlatformSchema,
  handle: z.string(),
  timestamp: z.date(),
  retryable: z.boolean(),
  statusCode: z.number().optional(),
  responseBody: z.string().optional(),
});

export type FetcherError = z.infer<typeof FetcherErrorSchema>;

export const FetcherPlatformDataSchema = z.object({
  totalSolved: z.number(),
  rating: z.number(),
  maxRating: z.number(),
  rank: z.string(),
  globalRank: z.number(),
  dayStreak: z.number(),
  bestStreak: z.number(),
  topics: z.array(z.object({ name: z.string(), count: z.number() })),
  submissions: z.array(z.object({ date: z.string(), count: z.number() })),
  ratingHistory: z
    .array(
      z.object({
        date: z.date(),
        rating: z.number(),
        contestName: z.string().optional(),
        contestUrl: z.string().optional(),
      })
    )
    .optional(),
  difficulty: z
    .object({ easy: z.number(), medium: z.number(), hard: z.number() })
    .optional(),
  // Earned profile badges (HackerRank stars, CodeChef/Toph/LeetCode awards).
  badges: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string().optional(),
        icon: z.string().optional(),
        imageUrl: z.string().optional(),
        // Inline artwork copied from the platform page (e.g. HackerRank's
        // hexagon medal SVG), rendered with dangerouslySetInnerHTML.
        svg: z.string().optional(),
        tier: z.string().optional(),
        stars: z.number().optional(),
        earnedAt: z.string().optional(),
      })
    )
    .optional(),
  // Verified certificates shown on the platform profile (HackerRank today).
  certifications: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        url: z.string(),
        imageUrl: z.string().optional(),
        issuer: z.string().optional(),
        // "skill" | "role" — the ribbon printed on the certificate.
        tier: z.string().optional(),
        verified: z.boolean().optional(),
      })
    )
    .optional(),
  // Newest per-problem submissions (not the daily heatmap counts).
  recentSubmissions: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        url: z.string(),
        verdict: z.string().optional(),
        language: z.string().optional(),
        submittedAt: z.date(),
      })
    )
    .optional(),
});

export type FetcherPlatformData = z.infer<typeof FetcherPlatformDataSchema>;

export const FetcherResultSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    data: dataSchema.nullable(),
    error: FetcherErrorSchema.nullable(),
    retries: z.number(),
    durationMs: z.number(),
  });

export type FetcherResult<T> = {
  data: T | null;
  error: FetcherError | null;
  retries: number;
  durationMs: number;
};

export const FetcherConfigSchema = z.object({
  platform: PlatformSchema,
  baseUrl: z.string().url(),
  rateLimit: z.object({
    requests: z.number(),
    windowMs: z.number(),
  }),
  timeout: z.number().default(10000),
  maxRetries: z.number().default(3),
  retryDelayMs: z.number().default(1000),
  headers: z.record(z.string()).optional(),
});

export type FetcherConfig = z.infer<typeof FetcherConfigSchema>;

export const FetcherInterfaceSchema = z.object({
  fetch: z.function().args(z.string(), z.string()).returns(z.promise(FetcherResultSchema(FetcherPlatformDataSchema))),
  validateHandle: z.function().args(z.string()).returns(z.promise(z.boolean())),
  getConfig: z.function().returns(FetcherConfigSchema),
});

export type FetcherInterface = z.infer<typeof FetcherInterfaceSchema>;

export const SyncServiceConfigSchema = z.object({
  batchSize: z.number().default(50),
  concurrency: z.number().default(3),
  retryFailedUsers: z.boolean().default(true),
  maxRetriesPerUser: z.number().default(2),
});

export type SyncServiceConfig = z.infer<typeof SyncServiceConfigSchema>;

export const SyncUserResultSchema = z.object({
  userId: z.string(),
  success: z.boolean(),
  platformsSynced: z.number(),
  error: FetcherErrorSchema.nullable(),
  durationMs: z.number(),
});

export type SyncUserResult = z.infer<typeof SyncUserResultSchema>;

export const SyncAllResultSchema = z.object({
  totalUsers: z.number(),
  successful: z.number(),
  failed: z.number(),
  results: z.array(SyncUserResultSchema),
  durationMs: z.number(),
});

export type SyncAllResult = z.infer<typeof SyncAllResultSchema>;

export const PLATFORM_CONFIGS = {
  leetcode: {
    platform: "leetcode" as const,
    baseUrl: "https://leetcode.com/graphql",
    rateLimit: { requests: 60, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 2000,
  },
  codeforces: {
    platform: "codeforces" as const,
    baseUrl: "https://codeforces.com/api",
    rateLimit: { requests: 30, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 2000,
  },
  hackerrank: {
    platform: "hackerrank" as const,
    baseUrl: "https://www.hackerrank.com",
    rateLimit: { requests: 20, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 3000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
  },
  codechef: {
    platform: "codechef" as const,
    baseUrl: "https://www.codechef.com",
    rateLimit: { requests: 30, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 3000,
  },
  atcoder: {
    platform: "atcoder" as const,
    baseUrl: "https://atcoder.jp",
    rateLimit: { requests: 30, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 2000,
  },
  geeksforgeeks: {
    platform: "geeksforgeeks" as const,
    baseUrl: "https://www.geeksforgeeks.org",
    rateLimit: { requests: 20, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 3000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
  },
  github: {
    platform: "github" as const,
    baseUrl: "https://api.github.com",
    rateLimit: { requests: 5000, windowMs: 3600000 },
    timeout: 10000,
    maxRetries: 3,
    retryDelayMs: 1000,
    headers: { Accept: "application/vnd.github.v3+json" },
  },
  toph: {
    platform: "toph" as const,
    baseUrl: "https://toph.co",
    rateLimit: { requests: 20, windowMs: 60000 },
    timeout: 15000,
    maxRetries: 3,
    retryDelayMs: 3000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
  },
} as const satisfies Record<string, FetcherConfig>;

export type PlatformConfigs = typeof PLATFORM_CONFIGS;
export type PlatformConfig = PlatformConfigs[keyof PlatformConfigs];