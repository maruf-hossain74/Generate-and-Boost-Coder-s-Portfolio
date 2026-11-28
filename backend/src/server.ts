import "dotenv/config";

import app from "./app";
import { env } from "./config/env";
import prisma from "./db/prisma";
import { scheduleJobs } from "./jobs";

const start = async (): Promise<void> => {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected successfully");

    scheduleJobs();

    app.listen(env.PORT, () => {
      console.log(`Server running on port ${env.PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

start();
