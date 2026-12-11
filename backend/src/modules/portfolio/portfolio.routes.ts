import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../db/prisma";
import { sendResponse, sendError, validateParams, validateQuery, successResponse } from "../../lib/api-response";
import { TtlCache } from "../../lib/ttlCache";
import { PlatformSchema } from "@cpfolio/contracts/models";
import {
  getActivity,
  getPlatformRatingHistory,
  getPortfolio,
  getRatingHistories,
  getSubmissions,
} from "./portfolio.service";

export const portfolioRoutes = Router();

const PORTFOLIO_CACHE_TTL_MS = 60_000;
const portfolioCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const ratingCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const activityCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);
const submissionsCache = new TtlCache<unknown>(PORTFOLIO_CACHE_TTL_MS);

/**
 * Drops cached portfolio payloads after a manual sync. Without this the app
 * keeps serving the pre-sync snapshot for up to a minute.
 */
export function clearPortfolioCache(cpfolioId: string): void {
  portfolioCache.delete(cpfolioId);
  ratingCache.delete(cpfolioId);
  submissionsCache.delete(cpfolioId);
  // Activity keys are `${cpfolioId}:${year ?? "all"}`; drop the whole map.
  activityCache.clear();
}

portfolioRoutes.get("/:cpfolioId", async (req: Request, res: Response) => {
  try {
    const cpfolioId = String(req.params.cpfolioId);

    const cached = portfolioCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const payload = await getPortfolio(cpfolioId);
    if (!payload) {
      return sendError(res, "User not found", 404);
    }

    portfolioCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Portfolio fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

portfolioRoutes.get("/:cpfolioId/rating-history", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const cached = ratingCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const user = await prisma.user.findUnique({ where: { cpfolioId } });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const histories = await getRatingHistories(user.id);
    const payload = { histories };
    ratingCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Portfolio rating history error:", err);
    return sendError(res, "Server error", 500);
  }
});

portfolioRoutes.get("/:cpfolioId/submissions", async (req: Request, res: Response) => {
  try {
    const { cpfolioId } = req.params as { cpfolioId: string };

    const cached = submissionsCache.get(cpfolioId);
    if (cached !== undefined) {
      return sendResponse(res, successResponse(cached));
    }

    const user = await prisma.user.findUnique({
      where: { cpfolioId },
      select: { id: true },
    });
    if (!user) {
      return sendError(res, "User not found", 404);
    }

    const payload = await getSubmissions(user.id);
    submissionsCache.set(cpfolioId, payload);
    return sendResponse(res, successResponse(payload));
  } catch (err) {
    console.error("Portfolio submissions error:", err);
    return sendError(res, "Server error", 500);
  }
});

const ActivityQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});portfolioRoutes.get(
  "/:cpfolioId/activity",
  validateQuery(ActivityQuerySchema),
  async (req: Request, res: Response) => {
    try {
      const { cpfolioId } = req.params as { cpfolioId: string };
      const { year } = req.validatedQuery as { year?: number };

      // No year = every year on record, so that is its own cache entry.
      const cacheKey = `${cpfolioId}:${year ?? "all"}`;
      const cached = activityCache.get(cacheKey);
      if (cached !== undefined) {
        return sendResponse(res, successResponse(cached));
      }

      const user = await prisma.user.findUnique({ where: { cpfolioId } });
      if (!user) {
        return sendError(res, "User not found", 404);
      }

      const payload = await getActivity(user.id, year);
      activityCache.set(cacheKey, payload);
      return sendResponse(res, successResponse(payload));
    } catch (err) {
      console.error("Portfolio activity error:", err);
      return sendError(res, "Server error", 500);
    }
  }
);

const RatingHistoryParamsSchema = z.object({
  cpfolioId: z.string(),
  platform: PlatformSchema,
});

portfolioRoutes.get(
  "/:cpfolioId/rating-history/:platform",
  validateParams(RatingHistoryParamsSchema),
  async (req: Request, res: Response) => {
    try {
      const { cpfolioId, platform } = req.validatedParams as {
        cpfolioId: string;
        platform: string;
      };

      const user = await prisma.user.findUnique({ where: { cpfolioId } });
      if (!user) {
        return sendError(res, "User not found", 404);
      }

      const history = await getPlatformRatingHistory(user.id, platform);
      return sendResponse(res, successResponse({ platform, history }));
    } catch (err) {
      console.error("Rating history fetch error:", err);
      return sendError(res, "Server error", 500);
    }
  }
);
