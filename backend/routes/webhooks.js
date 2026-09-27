const express = require("express");
const { Webhook } = require("svix");
const prisma = require("../prisma/client");

const router = express.Router();

router.post("/clerk", async (req, res) => {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    console.error("CLERK_WEBHOOK_SECRET not set");
    return res.status(400).json({ error: "Webhook secret not configured" });
  }

  const svix_id = req.headers["svix-id"];
  const svix_timestamp = req.headers["svix-timestamp"];
  const svix_signature = req.headers["svix-signature"];

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return res.status(400).json({ error: "Missing svix headers" });
  }

  const payload = JSON.stringify(req.body);
  const wh = new Webhook(WEBHOOK_SECRET);

  let evt;
  try {
    evt = wh.verify(payload, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    });
  } catch (err) {
    console.error("Webhook verification failed:", err);
    return res.status(400).json({ error: "Invalid signature" });
  }

  const { type, data } = evt;

  try {
    switch (type) {
      case "user.created": {
        await prisma.user.upsert({
          where: { clerkId: data.id },
          update: {
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            codefolioId: data.username || data.id,
            displayName: `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User",
            avatar: data.image_url || "",
          },
          create: {
            clerkId: data.id,
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            codefolioId: data.username || data.id,
            displayName: `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User",
            avatar: data.image_url || "",
            provider: "clerk",
          },
        });
        console.log(`User created: ${data.id}`);
        break;
      }

      case "user.updated": {
        await prisma.user.upsert({
          where: { clerkId: data.id },
          update: {
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            codefolioId: data.username || data.id,
            displayName: `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User",
            avatar: data.image_url || "",
          },
          create: {
            clerkId: data.id,
            email: data.email_addresses?.[0]?.email_address || `${data.id}@clerk.user`,
            codefolioId: data.username || data.id,
            displayName: `${data.first_name || ""} ${data.last_name || ""}`.trim() || data.username || "User",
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

    res.json({ received: true });
  } catch (err) {
    console.error("Webhook handler error:", err);
    res.status(500).json({ error: "Webhook handler failed" });
  }
});

module.exports = router;