import type {
  DashboardStats,
  DashboardPlatform,
  LeaderboardEntry,
} from "@cpfolio/contracts/api";
import type { Platform } from "@cpfolio/contracts/models";

export interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface UserPublic {
  id: string;
  cpfolioId: string | null;
  displayName: string;
  avatar: string;
  bio: string;
  badges: string[];
  email?: string;
  role?: string;
  createdAt?: string;
}

export interface ProfilePayload {
  user: UserPublic;
}

export interface DashboardPayload {
  stats: DashboardStats;
  platforms: DashboardPlatform[];
}

export interface HeatmapPoint {
  date: string;
  count: number;
}

export interface HeatmapPayload {
  year: number;
  submissions: HeatmapPoint[];
}

export interface PlatformConnectionPayload {
  platform: Platform;
  handle: string;
  profileUrl: string;
  isConnected: boolean;
  totalSolved?: number;
  topics?: string[];
  dayStreak?: number;
  bestStreak?: number;
  lastSyncedAt?: string | null;
}

export interface PlatformListPayload {
  platforms: PlatformConnectionPayload[];
}

export interface TopicCount {
  name: string;
  count: number;
}

export interface PlatformStatsPayload {
  platform: Platform;
  handle: string;
  totalSolved: number;
  activeDays: number;
  /** Per-topic solved counts (objects), or topic names for legacy rows. */
  topics: Array<string | TopicCount>;
  rating: number;
  maxRating: number;
  heatmap: HeatmapPoint[];
}

export interface RatingHistoryPoint {
  date: string;
  rating: number;
  /** Contest title, when the platform exposes it. */
  contestName?: string;
  /** Contest page URL, when the platform exposes it. */
  contestUrl?: string;
}

export interface RatingHistoryPayload {
  platform: Platform;
  history: RatingHistoryPoint[];
}

export interface PortfolioRatingHistoriesPayload {
  histories: Record<string, RatingHistoryPoint[]>;
}

export interface PortfolioActivityPayload {
  /** Calendar year the payload covers (UTC day buckets); null = all years. */
  year: number | null;
  /** Years that have activity, newest first (current year always included). */
  years: number[];
  submissions: HeatmapPoint[];
  summary: {
    total: number;
    activeDays: number;
    longestRun: number;
    perActiveDay: number;
  };
}

export interface PortfolioSubmission {
  id: string;
  platform: Platform;
  problemName: string;
  problemUrl: string;
  verdict: string;
  language: string;
  submittedAt: string;
}

export interface PortfolioSubmissionsPayload {
  /** Newest first, already capped by the API (max 200). */
  submissions: PortfolioSubmission[];
  total: number;
}

export interface PortfolioStats {
  totalSolved: number;
  dayStreak: number;
  bestStreak: number;
  globalRank: number;
  platformsConnected: number;
  earnedPoints?: number;
  rankPercentile?: number;
  totalUsers?: number;
  difficultySplit?: DifficultySplit;
  [key: string]: number | DifficultySplit | undefined;
}

export interface DifficultySplit {
  easy: number;
  medium: number;
  hard: number;
}

export interface PlatformBadge {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  imageUrl?: string;
  /** Sanitized inline SVG artwork (HackerRank medal). */
  svg?: string;
  tier?: string;
  stars?: number;
  earnedAt?: string;
}

export interface PlatformCertification {
  id: string;
  name: string;
  url: string;
  imageUrl?: string;
  issuer?: string;
  /** "skill" | "role" — the ribbon printed on the certificate. */
  tier?: string;
  verified?: boolean;
}

export interface PortfolioPlatform {
  platform: Platform;
  handle: string;
  profileUrl: string;
  totalSolved: number;
  topics: string[];
  badges?: PlatformBadge[];
  certifications?: PlatformCertification[];
  dayStreak: number;
  bestStreak: number;
  rating: number;
  maxRating: number;
  rankLabel: string;
  rankPosition: number;
  lastSyncedAt: string | null;
}

export interface TopicMasteryEntry {
  name: string;
  count: number;
  percentage: number;
}

export interface PortfolioPayload {
  user: UserPublic;
  stats: PortfolioStats;
  platforms: PortfolioPlatform[];
  topicMastery: TopicMasteryEntry[];
}

export interface LeaderboardPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface LeaderboardPayload {
  items: LeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ContestPayload {
  id: string;
  platform: Platform;
  name: string;
  description?: string;
  startTime: string;
  duration: number;
  url: string;
  isActive?: boolean;
}

export interface ContestListPayload {
  contests: ContestPayload[];
}

export interface ContestReminderPayload {
  id: string;
  contestId: string;
  reminderTime: string;
  isSent: boolean;
  contest?: {
    platform: Platform;
    name: string;
    startTime: string;
    url: string;
    duration: number;
  };
}

export interface ReminderListPayload {
  reminders: ContestReminderPayload[];
}

export interface SyncPayload {
  message: string;
  platformsSynced: number;
}
