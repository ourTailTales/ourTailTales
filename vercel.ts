import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  crons: [
    // The Hobby plan allows two cron jobs at one run per day, so
    // `api/cron/daily` runs every job in sequence rather than each needing a
    // schedule of its own. The individual routes still exist and can be called
    // by hand while debugging.
    { path: "/api/cron/daily", schedule: "0 3 * * *" },
    // The second entry the plan allows: the reconcile again, twelve hours
    // later. It is the job that rescues paid orders whose webhook never
    // arrived, so it is the one worth running twice. On a paid plan, make
    // this hourly ("0 * * * *").
    { path: "/api/cron/reconcile-lulu", schedule: "0 15 * * *" },
  ],
};
