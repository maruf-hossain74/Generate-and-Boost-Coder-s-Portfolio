import axios, { AxiosInstance, AxiosRequestConfig } from "axios";
import { PlatformFetcher, FetcherConfig, FetcherResult, FetcherPlatformData, FetcherError, Platform } from "../../types/fetcher-types";
import { rateLimiter, withRetry, createFetcherError } from "../../types/fetcher-types";

export abstract class BaseFetcher implements PlatformFetcher {
  protected client: AxiosInstance;
  protected config: FetcherConfig;

  constructor(config: FetcherConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: config.timeout,
      headers: config.headers,
    });
  }

  getConfig(): FetcherConfig {
    return this.config;
  }

  abstract fetch(handle: string, userId: string): Promise<FetcherResult<FetcherPlatformData>>;
  abstract validateHandle(handle: string): Promise<boolean>;

  protected async makeRequest<T>(
    requestConfig: AxiosRequestConfig,
    handle: string
  ): Promise<FetcherResult<T>> {
    await rateLimiter.acquire(this.config.platform);

    return withRetry(
      async () => {
        const response = await this.client.request<T>(requestConfig);
        return response.data;
      },
      {
        maxRetries: this.config.maxRetries,
        baseDelay: this.config.retryDelayMs,
        platform: this.config.platform,
        handle,
      }
    );
  }

  protected handleError(
    error: unknown,
    handle: string,
    context: string
  ): FetcherError {
    console.error(`[${this.config.platform}] ${context} error for ${handle}:`, error);
    
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        return createFetcherError("NETWORK_ERROR", `Request timeout: ${error.message}`, this.config.platform, handle, { retryable: true });
      }
      if (error.response) {
        const status = error.response.status;
        if (status === 429) {
          return createFetcherError("RATE_LIMITED", `Rate limited: ${error.message}`, this.config.platform, handle, { 
            statusCode: status, 
            responseBody: JSON.stringify(error.response.data),
            retryable: true 
          });
        }
        if (status === 404) {
          return createFetcherError("NOT_FOUND", `User not found: ${handle}`, this.config.platform, handle, { statusCode: status });
        }
        if (status === 401 || status === 403) {
          return createFetcherError("UNAUTHORIZED", `Authentication failed: ${error.message}`, this.config.platform, handle, { statusCode: status });
        }
        if (status >= 500) {
          return createFetcherError("NETWORK_ERROR", `Server error: ${status}`, this.config.platform, handle, { 
            statusCode: status, 
            retryable: true 
          });
        }
      }
      return createFetcherError("NETWORK_ERROR", error.message, this.config.platform, handle, { retryable: true });
    }

    if (error instanceof SyntaxError) {
      return createFetcherError("PARSE_ERROR", `Parse error: ${error.message}`, this.config.platform, handle);
    }

    return createFetcherError("UNKNOWN", `Unknown error: ${String(error)}`, this.config.platform, handle);
  }

  protected calculateStreak(dayCount: Record<string, number>): { currentStreak: number; bestStreak: number } {
    const sortedDates = Object.keys(dayCount).sort().reverse();
    let currentStreak = 0;
    let bestStreak = 0;

    if (sortedDates.length > 0) {
      const today = new Date().toISOString().split("T")[0];
      let check = new Date(today);
      
      for (let i = 0; i < 365; i++) {
        const ds = check.toISOString().split("T")[0];
        if (dayCount[ds]) {
          currentStreak++;
        } else if (ds !== today) {
          break;
        }
        check.setDate(check.getDate() - 1);
      }

      bestStreak = 1;
      let run = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const prev = new Date(sortedDates[i - 1]);
        const curr = new Date(sortedDates[i]);
        const diffMs = Math.abs(curr.getTime() - prev.getTime());
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          run++;
          bestStreak = Math.max(bestStreak, run);
        } else {
          run = 1;
        }
      }
    }

    return { currentStreak, bestStreak };
  }

  protected normalizeSubmissions(dayCount: Record<string, number>): Array<{ date: string; count: number }> {
    return Object.entries(dayCount).map(([date, count]) => ({ date, count }));
  }
}