import express from "express";
import cors from "cors";
import cron from "node-cron";
import "dotenv/config";

import prisma from "./prisma/client";
import { clerkAuth } from "./src/middleware/clerkAuth";
import userRoutes, { publicUserRoutes } from "./src/routes/user";
import platformRoutes from "./src/routes/platforms";
import leaderboardRoutes from "./src/routes/leaderboard";
import contestRoutes from "./src/routes/contests";
import statsRoutes from "./src/routes/stats";
import webhookRoutes from "./src/routes/webhooks";
import { syncAllUsers } from "./src/services/syncService";
import { refreshContests } from "./src/services/contestService";
import { processReminders } from "./src/services/reminderService";

const app = express();
const PORT = process.env.PORT || 5000;
const CORS_ORIGINS = (process.env.CORS_ORIGIN || "http://localhost:4000,http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || CORS_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  })
);
app.use(express.json());

app.use((req, res, next) => {
  res.on("finish", () => {
    console.log(`[http] ${req.method} ${req.originalUrl} -> ${res.statusCode}`);
  });
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", message: "CPFolio API is running" });
});

app.use("/api/webhooks", webhookRoutes);
app.use("/api/user/portfolio", publicUserRoutes);
app.use("/api/user", clerkAuth, userRoutes);
app.use("/api/platforms", clerkAuth, platformRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/contests", clerkAuth, contestRoutes);
app.use("/api/stats", clerkAuth, statsRoutes);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

const start = async (): Promise<void> => {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected successfully");

    cron.schedule("*/30 * * * *", () => {
      console.log("[Cron] Starting sync for all users...");
      syncAllUsers();
    });

    cron.schedule("0 */2 * * *", () => {
      console.log("[Cron] Refreshing contests...");
      refreshContests();
    });

    cron.schedule("*/5 * * * *", () => {
      processReminders();
    });

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

start();