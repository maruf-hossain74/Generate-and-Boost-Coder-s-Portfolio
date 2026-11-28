import { z } from "zod";
import {
  PlatformSchema,
  UserSchema,
  PlatformConnectionSchema,
  PortfolioDataSchema,
  HeatmapDataSchema,
  RatingHistoryPointSchema,
  ContestSchema,
} from "../models/index";

export const ApiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.boolean(),
    data: dataSchema.optional(),
    error: z.string().optional(),
    message: z.string().optional(),
  });

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    total: z.number(),
    page: z.number(),
    limit: z.number(),
    totalPages: z.number(),
  });

// Auth API
export const AuthProfileResponseSchema = ApiResponseSchema(
  z.object({ user: UserSchema })
);

export const AuthUpdateProfileRequestSchema = z.object({
  displayName: z.string().max(100).optional(),
  bio: z.string().max(500).optional(),
  cpfolioId: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  avatar: z.string().url().optional(),
  badges: z.array(z.string()).optional(),
});

export type AuthUpdateProfileRequest = z.infer<typeof AuthUpdateProfileRequestSchema>;

export const AuthUpdateProfileResponseSchema = ApiResponseSchema(
  z.object({ user: UserSchema.omit({ clerkId: true, providerId: true }) })
);

// Platforms API
export const PlatformConnectRequestSchema = z.object({
  platform: PlatformSchema,
  handle: z.string().min(1).max(100),
});

export type PlatformConnectRequest = z.infer<typeof PlatformConnectRequestSchema>;

export const PlatformConnectResponseSchema = ApiResponseSchema(
  z.object({ connection: PlatformConnectionSchema })
);

export const PlatformDisconnectResponseSchema = ApiResponseSchema(
  z.object({ message: z.string() })
);

export const PlatformValidateRequestSchema = z.object({
  platform: PlatformSchema,
  handle: z.string().min(1).max(100),
});

export type PlatformValidateRequest = z.infer<typeof PlatformValidateRequestSchema>;

export const PlatformValidateResponseSchema = ApiResponseSchema(
  z.object({ valid: z.boolean(), profileUrl: z.string().optional() })
);

export const PlatformListResponseSchema = ApiResponseSchema(
  z.object({ platforms: z.array(PlatformConnectionSchema) })
);

// Stats API
export const DashboardStatsSchema = z.object({
  totalSolved: z.number(),
  earnedPoints: z.number(),
  cfRating: z.number(),
  maxCfRating: z.number(),
  dayStreak: z.number(),
  bestStreak: z.number(),
  globalRank: z.number(),
  platformsConnected: z.number(),
});

export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export const DashboardPlatformSchema = z.object({
  name: z.string(),
  handle: z.string(),
  solved: z.number(),
  color: z.string(),
  width: z.number(),
});

export type DashboardPlatform = z.infer<typeof DashboardPlatformSchema>;

export const DashboardResponseSchema = ApiResponseSchema(
  z.object({
    stats: DashboardStatsSchema,
    platforms: z.array(DashboardPlatformSchema),
  })
);

export const HeatmapQuerySchema = z.object({
  year: z.coerce.number().int().optional(),
  platform: z.string().optional(),
});

export type HeatmapQuery = z.infer<typeof HeatmapQuerySchema>;

export const HeatmapResponseSchema = ApiResponseSchema(
  z.object({
    year: z.number(),
    submissions: z.array(HeatmapDataSchema),
  })
);

export const PlatformStatsQuerySchema = z.object({
  platform: PlatformSchema,
});

export type PlatformStatsQuery = z.infer<typeof PlatformStatsQuerySchema>;

export const PlatformStatsResponseSchema = ApiResponseSchema(
  z.object({
    platform: PlatformSchema,
    handle: z.string(),
    totalSolved: z.number(),
    activeDays: z.number(),
    topics: z.array(
      z.union([z.string(), z.object({ name: z.string(), count: z.number() })])
    ),
    rating: z.number(),
    maxRating: z.number(),
    heatmap: z.array(HeatmapDataSchema),
  })
);

export const RatingHistoryQuerySchema = z.object({
  platform: PlatformSchema,
});

export type RatingHistoryQuery = z.infer<typeof RatingHistoryQuerySchema>;

export const RatingHistoryResponseSchema = ApiResponseSchema(
  z.object({
    platform: PlatformSchema,
    history: z.array(RatingHistoryPointSchema),
  })
);

// Leaderboard API
export const LeaderboardQuerySchema = PaginationQuerySchema.extend({
  platform: z.string().optional(),
});

export type LeaderboardQuery = z.infer<typeof LeaderboardQuerySchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number(),
  rankChange: z.number(),
  user: UserSchema.pick({
    id: true,
    displayName: true,
    avatar: true,
    cpfolioId: true,
    badges: true,
  }),
  totalSolved: z.number(),
  earnedPoints: z.number(),
  cfRating: z.number(),
  streak: z.number(),
  bestStreak: z.number(),
  platformRatings: z.record(z.number()),
});

export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardResponseSchema = ApiResponseSchema(
  PaginatedResponseSchema(LeaderboardEntrySchema)
);

export const LeaderboardPlatformSortSchema = z.object({
  platform: PlatformSchema,
  users: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string().nullable(),
      avatar: z.string().nullable(),
      cpfolioId: z.string().nullable(),
      rating: z.number(),
      totalSolved: z.number(),
    })
  ),
});

export type LeaderboardPlatformSort = z.infer<typeof LeaderboardPlatformSortSchema>;

// Contests API
export const ContestQuerySchema = z.object({
  platform: z.string().optional(),
  upcoming: z.coerce.boolean().optional(),
  past: z.coerce.boolean().optional(),
});

export type ContestQuery = z.infer<typeof ContestQuerySchema>;

export const ContestResponseSchema = ApiResponseSchema(
  z.object({ contests: z.array(ContestSchema) })
);

export const ContestReminderRequestSchema = z.object({
  contestId: z.string(),
  reminderTime: z.date(),
});

export type ContestReminderRequest = z.infer<typeof ContestReminderRequestSchema>;

export const ContestReminderResponseSchema = ApiResponseSchema(
  z.object({ reminder: z.object({ id: z.string(), contestId: z.string(), reminderTime: z.date(), isSent: z.boolean() }) })
);

export const ContestRemindersListResponseSchema = ApiResponseSchema(
  z.object({
    reminders: z.array(
      z.object({
        id: z.string(),
        contestId: z.string(),
        reminderTime: z.date(),
        isSent: z.boolean(),
        contest: z
          .object({
            platform: z.string(),
            name: z.string(),
            startTime: z.date(),
            url: z.string(),
            duration: z.number(),
          })
          .optional(),
      })
    ),
  })
);

// Portfolio API
export const PortfolioParamsSchema = z.object({
  cpfolioId: z.string(),
});

export type PortfolioParams = z.infer<typeof PortfolioParamsSchema>;

export const PortfolioResponseSchema = ApiResponseSchema(PortfolioDataSchema);

export const PortfolioRatingHistoryParamsSchema = z.object({
  cpfolioId: z.string(),
  platform: PlatformSchema,
});

export type PortfolioRatingHistoryParams = z.infer<typeof PortfolioRatingHistoryParamsSchema>;

export const PortfolioRatingHistoryResponseSchema = ApiResponseSchema(
  z.object({
    platform: PlatformSchema,
    history: z.array(RatingHistoryPointSchema),
  })
);

// User API (public portfolio)
export const UserPortfolioResponseSchema = ApiResponseSchema(PortfolioDataSchema);

export const UserRatingHistoryParamsSchema = z.object({
  cpfolioId: z.string(),
  platform: PlatformSchema,
});

export type UserRatingHistoryParams = z.infer<typeof UserRatingHistoryParamsSchema>;

export const UserRatingHistoryResponseSchema = ApiResponseSchema(
  z.object({
    platform: PlatformSchema,
    history: z.array(RatingHistoryPointSchema),
  })
);

// Settings API
export const SettingsProfileUpdateSchema = AuthUpdateProfileRequestSchema;

export type SettingsProfileUpdate = z.infer<typeof SettingsProfileUpdateSchema>;

export const SettingsBadgeUpdateSchema = z.object({
  badges: z.array(z.string()),
});

export type SettingsBadgeUpdate = z.infer<typeof SettingsBadgeUpdateSchema>;

// Webhooks
export const ClerkWebhookSchema = z.object({
  type: z.string(),
  data: z.record(z.unknown()),
});

export type ClerkWebhook = z.infer<typeof ClerkWebhookSchema>;