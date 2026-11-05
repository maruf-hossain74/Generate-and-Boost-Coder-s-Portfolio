import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../prisma/client";
import { clerkAuth } from "../middleware/clerkAuth";
import { syncUser } from "../services/syncService";
import { sendResponse, sendError, validateBody, validateParams, successResponse } from "../types/api-response";
import {
  PlatformConnectRequestSchema,
  PlatformValidateRequestSchema,
} from "@cpfolio/shared-types/api";
import { PlatformSchema } from "@cpfolio/shared-types/models";
import { getFetcher } from "../services/fetchers";

const router = Router();

const PLATFORM_URLS: Record<string, (handle: string) => string> = {
  leetcode: (handle) => `https://leetcode.com/u/${handle}/`,
  codeforces: (handle) => `https://codeforces.com/profile/${handle}`,
  hackerrank: (handle) => `https://www.hackerrank.com/profile/${handle}`,
  codechef: (handle) => `https://www.codechef.com/users/${handle}`,
  atcoder: (handle) => `https://atcoder.jp/users/${handle}`,
  geeksforgeeks: (handle) => `https://www.geeksforgeeks.org/user/${handle}/`,
  github: (handle) => `https://github.com/${handle}`,
  toph: (handle) => `https://toph.co/u/${handle}`,
};

router.get("/", clerkAuth, async (req: Request, res: Response) => {
  try {
    const platforms = await prisma.platformConnection.findMany({
      where: { userId: req.user.id },
    });
    return sendResponse(res, successResponse({ platforms }));
  } catch (err) {
    console.error("Platforms fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.post("/connect", clerkAuth, validateBody(PlatformConnectRequestSchema), async (req: Request, res: Response) => {
  try {
    const { platform, handle } = req.validatedBody;

    const fetcher = getFetcher(platform);
    if (!fetcher) {
      return sendError(res, "Invalid platform", 400);
    }

    const isValid = await fetcher.validateHandle(handle);
    if (!isValid) {
      return sendError(res, `Could not verify handle on ${platform}`, 400);
    }

    const profileUrl = PLATFORM_URLS[platform]?.(handle) || "";

    const connection = await prisma.platformConnection.upsert({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
      update: {
        handle,
        profileUrl,
        isConnected: true,
        lastSyncedAt: new Date(),
      },
      create: {
        userId: req.user.id,
        platform,
        handle,
        profileUrl,
        isConnected: true,
        lastSyncedAt: new Date(),
      },
    });

    const count = await prisma.platformConnection.count({
      where: { userId: req.user.id, isConnected: true },
    });
    await prisma.userStats.upsert({
      where: { userId: req.user.id },
      update: { platformsConnected: count },
      create: { userId: req.user.id, platformsConnected: count },
    });

    return sendResponse(res, successResponse({ platform: connection }));
  } catch (err: any) {
    if (err.code === "P2002") {
      return sendError(res, "Platform already connected", 409);
    }
    console.error("Platform connect error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.post("/validate", clerkAuth, validateBody(PlatformValidateRequestSchema), async (req: Request, res: Response) => {
  try {
    const { platform, handle } = req.validatedBody;

    const fetcher = getFetcher(platform);
    if (!fetcher) {
      return sendError(res, "Invalid platform", 400);
    }

    const isValid = await fetcher.validateHandle(handle);
    if (!isValid) {
      return sendResponse(res, successResponse({ valid: false }));
    }

    const profileUrl = PLATFORM_URLS[platform]?.(handle) || "";
    return sendResponse(res, successResponse({ valid: true, profileUrl }));
  } catch (err) {
    console.error("Platform validate error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.put("/sync", clerkAuth, async (req: Request, res: Response) => {
  try {
    const platforms = await prisma.platformConnection.findMany({
      where: { userId: req.user.id, isConnected: true },
    });

    if (platforms.length === 0) {
      return sendResponse(res, successResponse({ message: "No platforms connected", platformsSynced: 0 }));
    }

    await syncUser(req.user.id);

    const updated = await prisma.platformConnection.findMany({
      where: { userId: req.user.id, isConnected: true },
    });

    return sendResponse(res, successResponse({
      message: "Sync completed",
      platformsSynced: updated.length,
    }));
  } catch (err) {
    console.error("Sync error:", err);
    return sendError(res, "Server error", 500);
  }
});

const PlatformParamsSchema = z.object({
  platform: PlatformSchema,
});

router.delete("/:platform", clerkAuth, validateParams(PlatformParamsSchema), async (req: Request, res: Response) => {
  try {
    const { platform } = req.validatedParams as { platform: string };

    const connection = await prisma.platformConnection.findUnique({
      where: {
        userId_platform: {
          userId: req.user.id,
          platform,
        },
      },
    });
    if (!connection) {
      return sendError(res, "Platform not connected", 404);
    }

    await prisma.platformConnection.update({
      where: { id: connection.id },
      data: {
        isConnected: false,
        handle: "",
        profileUrl: "",
        lastSyncedAt: null,
      },
    });

    const count = await prisma.platformConnection.count({
      where: { userId: req.user.id, isConnected: true },
    });
    await prisma.userStats.upsert({
      where: { userId: req.user.id },
      update: { platformsConnected: count },
      create: { userId: req.user.id, platformsConnected: count },
    });

    return sendResponse(res, successResponse({ message: `Disconnected from ${platform}` }));
  } catch (err) {
    console.error("Platform disconnect error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;