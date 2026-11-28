import { Router, Request, Response } from "express";
import prisma from "../../db/prisma";
import { clerkAuth } from "../../middleware/clerkAuth";
import { sendResponse, sendError, validateBody, successResponse } from "../../lib/api-response";
import { AuthUpdateProfileRequestSchema } from "@cpfolio/contracts/api";

const router = Router();

router.get("/profile", clerkAuth, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        clerkId: true,
        email: true,
        cpfolioId: true,
        displayName: true,
        avatar: true,
        bio: true,
        badges: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return sendError(res, "User not found", 404);
    }

    return sendResponse(res, successResponse({ user }));
  } catch (err) {
    console.error("Profile fetch error:", err);
    return sendError(res, "Server error", 500);
  }
});

router.put(
  "/profile",
  clerkAuth,
  validateBody(AuthUpdateProfileRequestSchema),
  async (req: Request, res: Response) => {
    try {
      const { displayName, bio, cpfolioId, avatar, badges } = req.validatedBody;

      if (cpfolioId) {
        const existing = await prisma.user.findFirst({
          where: { cpfolioId, NOT: { id: req.user.id } },
        });
        if (existing) {
          return sendError(res, "CPFolio ID already taken", 409);
        }
      }

      const updates: Record<string, unknown> = {};
      if (displayName !== undefined) updates.displayName = displayName;
      if (bio !== undefined) updates.bio = bio;
      if (cpfolioId !== undefined) updates.cpfolioId = cpfolioId;
      if (avatar !== undefined) updates.avatar = avatar;
      if (badges !== undefined) updates.badges = badges;

      const user = await prisma.user.update({
        where: { id: req.user.id },
        data: updates,
      });

      const { clerkId: _clerkId, providerId: _providerId, ...safeUser } = user;
      return sendResponse(res, successResponse({ user: safeUser }));
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "P2002") {
        return sendError(res, "CPFolio ID already taken", 409);
      }
      console.error("Profile update error:", err);
      return sendError(res, "Server error", 500);
    }
  }
);

router.delete("/account", clerkAuth, async (req: Request, res: Response) => {
  try {
    await prisma.$transaction([
      prisma.userStats.deleteMany({ where: { userId: req.user.id } }),
      prisma.platformConnection.deleteMany({ where: { userId: req.user.id } }),
      prisma.dailySubmission.deleteMany({ where: { userId: req.user.id } }),
      prisma.contestReminder.deleteMany({ where: { userId: req.user.id } }),
      prisma.leaderboardCache.deleteMany({ where: { userId: req.user.id } }),
      prisma.ratingHistory.deleteMany({ where: { userId: req.user.id } }),
      prisma.user.delete({ where: { id: req.user.id } }),
    ]);

    return sendResponse(res, successResponse({ message: "Account deleted successfully" }));
  } catch (err) {
    console.error("Account deletion error:", err);
    return sendError(res, "Server error", 500);
  }
});

export default router;
