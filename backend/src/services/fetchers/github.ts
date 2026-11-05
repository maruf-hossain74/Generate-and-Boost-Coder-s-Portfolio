import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../../types/fetcher-types";

interface GitHubUser {
  login: string;
  public_repos: number;
  followers: number;
  html_url: string;
  message?: string;
}

interface GitHubRepo {
  language: string | null;
}

interface GitHubEvent {
  type: string;
  created_at: string;
}

export class GitHubFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.github);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      const [userRes, reposRes, eventsRes] = await Promise.all([
        this.makeRequest<GitHubUser>({
          method: "GET",
          url: `/users/${handle}`,
        }, handle),
        this.makeRequest<GitHubRepo[]>({
          method: "GET",
          url: `/users/${handle}/repos?per_page=100&sort=updated`,
        }, handle),
        this.makeRequest<GitHubEvent[]>({
          method: "GET",
          url: `/users/${handle}/events?per_page=100`,
        }, handle),
      ]);

      if (userRes.error || !userRes.data || userRes.data.message === "Not Found") {
        return {
          data: null,
          error: userRes.error || createNotFoundError(handle),
          retries: userRes.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const user = userRes.data;
      const repos = reposRes.data || [];
      const events = eventsRes.data || [];

      const totalSolved = user.public_repos || 0;
      const rating = user.followers || 0;

      const dayCount: Record<string, number> = {};
      for (const event of events) {
        if (event.type === "PushEvent" || event.type === "PullRequestEvent") {
          const date = new Date(event.created_at).toISOString().split("T")[0];
          dayCount[date] = (dayCount[date] || 0) + 1;
        }
      }

      const { currentStreak, bestStreak } = this.calculateStreak(dayCount);
      const submissions = this.normalizeSubmissions(dayCount);

      const langMap: Record<string, number> = {};
      for (const repo of repos) {
        if (repo.language) {
          langMap[repo.language] = (langMap[repo.language] || 0) + 1;
        }
      }
      const topics = Object.entries(langMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

      return {
        data: {
          totalSolved,
          rating,
          maxRating: rating,
          rank: "",
          globalRank: 0,
          dayStreak: currentStreak,
          bestStreak,
          topics,
          submissions,
        },
        error: null,
        retries: Math.max(userRes.retries, reposRes.retries, eventsRes.retries),
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        data: null,
        error: this.handleError(error, handle, "fetch"),
        retries: this.config.maxRetries,
        durationMs: Date.now() - startTime,
      };
    }
  }

  async validateHandle(handle: string): Promise<boolean> {
    try {
      const result = await this.makeRequest<GitHubUser>({
        method: "GET",
        url: `/users/${handle}`,
      }, handle);

      return !result.error && !!result.data && result.data.message !== "Not Found";
    } catch {
      return false;
    }
  }
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `GitHub user not found: ${handle}`,
    platform: "github",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const gitHubFetcher = new GitHubFetcher();