import express from "express";
import cors from "cors";

import { env } from "./config/env";
import { clerkAuth } from "./middleware/clerkAuth";
import userRoutes from "./modules/user/user.routes";
import { portfolioRoutes } from "./modules/portfolio/portfolio.routes";
import platformRoutes from "./modules/platforms/platforms.routes";
import leaderboardRoutes from "./modules/leaderboard/leaderboard.routes";
import contestRoutes from "./modules/contests/contests.routes";
import statsRoutes from "./modules/stats/stats.routes";
import webhookRoutes from "./modules/webhooks/webhooks.routes";

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.corsOrigins.includes(origin)) {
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
app.use("/api/user/portfolio", portfolioRoutes);
app.use("/api/user", clerkAuth, userRoutes);
app.use("/api/platforms", clerkAuth, platformRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/contests", clerkAuth, contestRoutes);
app.use("/api/stats", clerkAuth, statsRoutes);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
