import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  // Next to the database. Supabase lives in Singapore, and a page that reads
  // it five times from the default Washington region paid the Pacific five
  // times over (two to three seconds for the library). From here the
  // visitor crosses once and every query after that is local.
  regions: ["sin1"],
  // Fluid compute, which new projects get by default; set here so the
  // function limits the routes rely on (300 seconds for the payment webhook
  // and the crons) cannot quietly fall back to the old 60-second Hobby cap.
  fluid: true,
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
