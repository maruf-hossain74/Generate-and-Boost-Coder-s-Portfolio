import { Router, Request, Response } from "express";
import { Webhook } from "svix";
import prisma from "../../db/prisma";
import { sendResponse, sendError, successResponse } from "../../lib/api-response";

const router = Router();

router.post("/clerk", async (req: Request, res: Response) => {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    console.error("CLERK_WEBHOOK_SECRET not set");
    return sendError(res, "Webhook secret not configured", 400);
  }

  const svix_id = req.headers["svix-id"] as string;
  const svix_timestamp = req.headers["svix-timestamp"] as string;
  const svix_signature = req.headers["svix-signature"] as string;

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return sendError(res, "Missing svix headers", 400);
  }

  const payload = JSON.stringify(req.body);
  const wh = new Webhook(WEBHOOK_SECRET);

  let evt: any;
  try {
    evt = wh.verify(payload, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    });
  } catch (err) {
    console.error("Webhook verification failed:", err);
    return sendError(res, "Invalid signature", 400);
  }

  const { type, data } = evt;

  try {
    switch (type) {
      case "user.created": {
        const displayName =
          `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User";
        await prisma.user.upsert({
          where: { clerkId: data.id },
          update: {
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            cpfolioId: data.username || data.id,
            displayName,
            clerkName: displayName,
            avatar: data.image_url || "",
          },
          create: {
            clerkId: data.id,
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            cpfolioId: data.username || data.id,
            displayName,
            clerkName: displayName,
            avatar: data.image_url || "",
            provider: "clerk",
          },
        });
        console.log(`User created: ${data.id}`);
        break;
      }

      case "user.updated": {
        const displayName =
          `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User";
        const existing = await prisma.user.findUnique({
          where: { clerkId: data.id },
          select: { displayName: true, clerkName: true },
        });
        // Keep a name customized inside CPFolio; only mirror Clerk while the
        // stored name still matches the last Clerk-provided one.
        let customized = false;
        if (existing?.displayName && existing.clerkName) {
          customized = existing.displayName !== existing.clerkName;
        }

        await prisma.user.upsert({
          where: { clerkId: data.id },
          update: {
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            // Never reset the portfolio slug on profile edits.
            ...(customized ? {} : { displayName }),
            clerkName: displayName,
            avatar: data.image_url || "",
          },
          create: {
            clerkId: data.id,
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            cpfolioId: data.username || data.id,
            displayName,
            clerkName: displayName,
            avatar: data.image_url || "",
            provider: "clerk",
          },
        });
        console.log(`User updated: ${data.id}`);
        break;
      }

      case "user.deleted": {
        const user = await prisma.user.findUnique({
          where: { clerkId: data.id },
        });
        if (user) {
          await prisma.$transaction([
            prisma.userStats.deleteMany({ where: { userId: user.id } }),
            prisma.platformConnection.deleteMany({ where: { userId: user.id } }),
            prisma.dailySubmission.deleteMany({ where: { userId: user.id } }),
            prisma.contestReminder.deleteMany({ where: { userId: user.id } }),
            prisma.leaderboardCache.deleteMany({ where: { userId: user.id } }),
            prisma.ratingHistory.deleteMany({ where: { userId: user.id } }),
            prisma.user.delete({ where: { id: user.id } }),
          ]);
          console.log(`User deleted: ${data.id}`);
        }
        break;
      }

      default:
        console.log(`Unhandled webhook type: ${type}`);
    }

    return sendResponse(res, successResponse({ received: true }));
  } catch (err) {
    console.error("Webhook handler error:", err);
    return sendError(res, "Webhook handler failed", 500);
  }
});

export default router;
