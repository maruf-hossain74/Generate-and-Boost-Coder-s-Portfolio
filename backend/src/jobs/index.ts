import cron from "node-cron";
import { syncAllUsers } from "../modules/sync/sync.service";
import { refreshContests } from "../modules/contests/contest.service";
import { processReminders } from "../modules/contests/reminder.service";

export function scheduleJobs(): void {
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
}
