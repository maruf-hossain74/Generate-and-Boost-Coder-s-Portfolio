import { FetcherConfig, FetcherError, FetcherPlatformData, FetcherResult, PLATFORM_CONFIGS, SyncServiceConfig, SyncUserResult, SyncAllResult } from "@cpfolio/shared-types/fetchers";
import { Platform } from "@cpfolio/shared-types/models";

export type { FetcherConfig, FetcherError, FetcherPlatformData, FetcherResult, SyncServiceConfig, SyncUserResult, SyncAllResult, Platform };

export const PLATFORM_CONFIGS_TYPED = PLATFORM_CONFIGS;

export interface PlatformFetcher {
  fetch(handle: string, userId: string): Promise<FetcherResult<FetcherPlatformData>>;
  validateHandle(handle: string): Promise<boolean>;
  getConfig(): FetcherConfig;
}

export class RateLimiter {
  private tokens: Map<string, number> = new Map();
  private lastRefill: Map<string, number> = new Map();

  async acquire(platform: Platform): Promise<void> {
    const config = PLATFORM_CONFIGS_TYPED[platform];
    if (!config) return;

    const now = Date.now();
    const key = platform;
    const { requests, windowMs } = config.rateLimit;

    let currentTokens = this.tokens.get(key) ?? requests;
    let lastRefillTime = this.lastRefill.get(key) ?? now;

    const elapsed = now - lastRefillTime;
    if (elapsed >= windowMs) {
      currentTokens = requests;
      lastRefillTime = now;
    } else {
      const tokensToAdd = Math.floor((elapsed / windowMs) * requests);
      currentTokens = Math.min(requests, currentTokens + tokensToAdd);
    }

    if (currentTokens < 1) {
      const waitTime = windowMs - elapsed;
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return this.acquire(platform);
    }

    this.tokens.set(key, currentTokens - 1);
    this.lastRefill.set(key, lastRefillTime);
  }
}

export const rateLimiter = new RateLimiter();

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries: number; baseDelay: number; platform: Platform; handle: string }
): Promise<FetcherResult<T>> {
  const { maxRetries, baseDelay, platform, handle } = options;
  let lastError: Error | null = null;
  const startTime = Date.now();

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const data = await fn();
      return {
        data,
        error: null,
        retries: attempt,
        durationMs: Date.now() - startTime,
      };
    } catch (err) {
      lastError = err as Error;
      
      const isRetryable = isRetryableError(err);
      if (!isRetryable || attempt === maxRetries) {
        break;
      }

      const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 1000;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  const fetcherError: FetcherError = {
    code: classifyError(lastError),
    message: lastError?.message || "Unknown error",
    platform,
    handle,
    timestamp: new Date(),
    retryable: isRetryableError(lastError),
  };

  return {
    data: null,
    error: fetcherError,
    retries: maxRetries,
    durationMs: Date.now() - startTime,
  };
}

function isRetryableError(err: unknown): boolean {
  if (!err) return false;
  const error = err as any;
  if (error.code === "ECONNRESET" || error.code === "ETIMEDOUT" || error.code === "ENOTFOUND") return true;
  if (error.response?.status === 429) return true;
  if (error.response?.status >= 500) return true;
  return false;
}

function classifyError(err: unknown): FetcherError["code"] {
  if (!err) return "UNKNOWN";
  const error = err as any;
  if (error.code === "ECONNRESET" || error.code === "ETIMEDOUT" || error.code === "ENOTFOUND") return "NETWORK_ERROR";
  if (error.response?.status === 429) return "RATE_LIMITED";
  if (error.response?.status === 404) return "NOT_FOUND";
  if (error.response?.status === 401 || error.response?.status === 403) return "UNAUTHORIZED";
  if (error instanceof SyntaxError || error.message.includes("JSON")) return "PARSE_ERROR";
  return "UNKNOWN";
}

export function createFetcherError(
  code: FetcherError["code"],
  message: string,
  platform: Platform,
  handle: string,
  options: { statusCode?: number; responseBody?: string; retryable?: boolean } = {}
): FetcherError {
  return {
    code,
    message,
    platform,
    handle,
    timestamp: new Date(),
    retryable: options.retryable ?? (code === "NETWORK_ERROR" || code === "RATE_LIMITED"),
    statusCode: options.statusCode,
    responseBody: options.responseBody,
  };
}