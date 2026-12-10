import { z } from "zod";

export const PlatformSchema = z.enum([
  "leetcode",
  "codeforces",
  "hackerrank",
  "codechef",
  "atcoder",
  "geeksforgeeks",
  "github",
  "toph"
]);

export type Platform = z.infer<typeof PlatformSchema>;

export const UserSchema = z.object({
  id: z.string(),
  clerkId: z.string(),
  email: z.string().email(),
  cpfolioId: z.string().nullable(),
  displayName: z.string().nullable(),
  clerkName: z.string().nullable().optional(),
  avatar: z.string().nullable(),
  bio: z.string().nullable(),
  badges: z.array(z.string()).default([]),
  role: z.string().default("user"),
  provider: z.string().default("clerk"),
  providerId: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type User = z.infer<typeof UserSchema>;

export const PlatformConnectionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  platform: PlatformSchema,
  handle: z.string(),
  profileUrl: z.string().nullable(),
  isConnected: z.boolean().default(false),
  totalSolved: z.number().default(0),
  rating: z.number().default(0),
  maxRating: z.number().default(0),
  dayStreak: z.number().default(0),
  bestStreak: z.number().default(0),
  topics: z.array(z.string()).default([]),
  lastSyncedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type PlatformConnection = z.infer<typeof PlatformConnectionSchema>;

export const UserStatsSchema = z.object({
  id: z.string(),
  userId: z.string(),
  totalSolved: z.number().default(0),
  maxCfRating: z.number().default(0),
  currentCfRating: z.number().default(0),
  maxLcRating: z.number().default(0),
  currentLcRating: z.number().default(0),
  maxCcRating: z.number().default(0),
  currentCcRating: z.number().default(0),
  maxHrRating: z.number().default(0),
  currentHrRating: z.number().default(0),
  maxAtRating: z.number().default(0),
  currentAtRating: z.number().default(0),
  maxGfgRating: z.number().default(0),
  currentGfgRating: z.number().default(0),
  dayStreak: z.number().default(0),
  bestStreak: z.number().default(0),
  earnedPoints: z.number().default(0),
  globalRank: z.number().default(0),
  platformsConnected: z.number().default(0),
  platformRatings: z.record(z.number()).default({}),
  platformRatingsHistory: z.record(z.array(z.number())).default({}),
  lastUpdated: z.date(),
});

export type UserStats = z.infer<typeof UserStatsSchema>;

export const DailySubmissionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  date: z.date(),
  count: z.number().default(0),
  platform: z.string(),
});

export type DailySubmission = z.infer<typeof DailySubmissionSchema>;

export const ContestSchema = z.object({
  id: z.string(),
  platform: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  url: z.string(),
  startTime: z.date(),
  duration: z.number(),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
});

export type Contest = z.infer<typeof ContestSchema>;

export const ContestReminderSchema = z.object({
  id: z.string(),
  userId: z.string(),
  contestId: z.string(),
  reminderTime: z.date(),
  isSent: z.boolean().default(false),
  createdAt: z.date(),
});

export type ContestReminder = z.infer<typeof ContestReminderSchema>;

export const LeaderboardCacheSchema = z.object({
  id: z.string(),
  userId: z.string(),
  totalScore: z.number().default(0),
  totalSolved: z.number().default(0),
  cfRating: z.number().default(0),
  streak: z.number().default(0),
  rank: z.number().default(0),
  lastUpdated: z.date(),
});

export type LeaderboardCache = z.infer<typeof LeaderboardCacheSchema>;

export const RatingHistorySchema = z.object({
  id: z.string(),
  userId: z.string(),
  platform: z.string(),
  date: z.date(),
  rating: z.number(),
  contestName: z.string().nullable().optional(),
  contestUrl: z.string().nullable().optional(),
});

export type RatingHistory = z.infer<typeof RatingHistorySchema>;

export const TopicMasterySchema = z.object({
  name: z.string(),
  count: z.number(),
  percentage: z.number(),
});

export type TopicMastery = z.infer<typeof TopicMasterySchema>;

export const BadgeSchema = z.object({
  key: z.string(),
  min: z.number(),
  label: z.string(),
  icon: z.string(),
});

export type Badge = z.infer<typeof BadgeSchema>;

export const PlatformDataSchema = z.object({
  platform: PlatformSchema,
  handle: z.string(),
  profileUrl: z.string().nullable(),
  totalSolved: z.number().default(0),
  topics: z.array(z.string()).default([]),
  dayStreak: z.number().default(0),
  bestStreak: z.number().default(0),
  rating: z.number().default(0),
  maxRating: z.number().default(0),
});

export type PlatformData = z.infer<typeof PlatformDataSchema>;

export const PortfolioDataSchema = z.object({
  user: UserSchema.omit({ email: true, clerkId: true, providerId: true }),
  stats: UserStatsSchema.nullable(),
  platforms: z.array(PlatformDataSchema),
  topicMastery: z.array(TopicMasterySchema),
});

export type PortfolioData = z.infer<typeof PortfolioDataSchema>;

export const HeatmapDataSchema = z.object({
  date: z.string(),
  count: z.number(),
});

export type HeatmapData = z.infer<typeof HeatmapDataSchema>;

export const RatingHistoryPointSchema = z.object({
  date: z.date(),
  rating: z.number(),
  contestName: z.string().optional(),
  contestUrl: z.string().optional(),
});

export type RatingHistoryPoint = z.infer<typeof RatingHistoryPointSchema>;