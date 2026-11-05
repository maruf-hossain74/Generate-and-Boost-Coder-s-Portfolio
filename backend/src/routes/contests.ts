import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../../prisma/client";
import { clerkAuth } from "../middleware/clerkAuth";
import { sendResponse, sendError, validateParams, validateBody, validateQuery, successResponse } from "../types/api-response";
import { ContestQuerySchema, ContestReminderRequestSchema } from "@cpfolio/shared-types/api";

const router = Router();

router.get("/upcoming", validateQuery(ContestQuerySchema), async (req: Request, res: Response) => {
  try {
    const { platform, upcoming, past } = req.validatedQuery as { platform?: string; upcoming?: boolean; past?: boolean };

    const where: any = { isActive: true };

    if (upcoming !== false && past !== true) {
      where.startTime = { gt: new Date() };
    } else if (past === true && upcoming !== true) {
      where.startTime = { lt: new Date() };
    }

    if (platform) where.platform = platform;

    const contests = await prisma.contest.findMany({
      where,
      orderBy: { startTime: "asc" },
    });

    return sendResponse(res, successResponse({ contests }));
  } catch (err) {
    console.error("Upcoming contests error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.get("/reminders", clerkAuth, async (req: Request, res: Response) => {
  try {
    const reminders = await prisma.contestReminder.findMany({
      where: { userId: req.user.id },
      include: {
        contest: {
          select: {
            platform: true,
            name: true,
            startTime: true,
            url: true,
            duration: true,
          },
        },
      },
    });

    return sendResponse(res, successResponse({ reminders }));
  } catch (err) {
    console.error("Reminders fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

const ContestParamsSchema = z.object({
  id: z.string(),
});

router.post("/:id/reminder", clerkAuth, validateParams(ContestParamsSchema), async (req: Request, res: Response) => {
  try {
    const { id } = req.validatedParams as { id: string };

    const contest = await prisma.contest.findUnique({
      where: { id },
    });
    if (!contest) {
      return sendError(res, "Contest not found", 404);
    }

    if (new Date(contest.startTime) < new Date()) {
      return sendError(res, "Contest has already started", 400);
    }

    const reminderTime = new Date(contest.startTime.getTime() - 60 * 60 * 1000);

    const reminder = await prisma.contestReminder.upsert({
      where: {
        userId_contestId: {
          userId: req.user.id,
          contestId: contest.id,
        },
      },
      update: { reminderTime, isSent: false },
      create: {
        userId: req.user.id,
        contestId: contest.id,
        reminderTime,
        isSent: false,
      },
    });

    return sendResponse(res, successResponse({ reminder }), 201);
  } catch (err: any) {
    if (err.code === "P2002") {
      return sendError(res, "Reminder already set", 409);
    }
    console.error("Reminder create error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.delete("/:id/reminder", clerkAuth, validateParams(ContestParamsSchema), async (req: Request, res: Response) => {
  try {
    const { id } = req.validatedParams as { id: string };

    const result = await prisma.contestReminder.deleteMany({
      where: {
        userId: req.user.id,
        contestId: id,
      },
    });

    if (result.count === 0) {
      return sendError(res, "Reminder not found", 404);
    }

    return sendResponse(res, successResponse({ message: "Reminder removed" }));
  } catch (err) {
    console.error("Reminder delete error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;