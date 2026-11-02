import { authorizeCron } from "@/lib/cron/auth";
import { cleanupAssets } from "@/lib/cron/cleanup-assets";
import { expireDrafts } from "@/lib/cron/expire-drafts";
import { fulfillOrders } from "@/lib/cron/fulfill-orders";
import { processVideos } from "@/lib/cron/process-videos";
import { reapAbandonedUploads } from "@/lib/cron/reap-uploads";
import { reconcileLulu } from "@/lib/cron/reconcile-lulu";
import { sendReviewRequests } from "@/lib/cron/review-requests";
import { isConfigured, routeError } from "@/lib/env";
import { videoMemoriesEnabled } from "@/lib/video-memory/flag";

/**
 * Every scheduled job, in one invocation.
 *
 * The Vercel Hobby plan allows two cron entries, once a day each. Rather than
 * pay for more, every job runs here in sequence — one entry, one schedule,
 * the same work.
 *
 * Three properties make that safe. Every job is incremental (batch caps,
 * attempt counters, retry timestamps), so a run that stops early simply
 * resumes tomorrow. Every job is isolated, so one failure cannot rob the rest
 * of their turn. And the whole thing runs to a wall-clock budget, because a
 * function killed mid-job is the one outcome worth engineering against.
 */

/**
 * The Hobby ceiling under Fluid compute (`fluid: true` in vercel.ts).
 * Functions are killed at this point regardless.
 */
export const maxDuration = 300;

/**
 * Stop starting new jobs with this much of the budget gone, leaving room for
 * the one in flight to finish and for the response to be written. A minute
 * of slack: one Lulu or Stripe call can take fifteen seconds on a bad day.
 */
const BUDGET_MS = 240_000;

/** Left for the three cleanup jobs after the reconcile, which runs first. */
const RESERVED_FOR_CLEANUP_MS = 60_000;

type JobOutcome = {
  job: string;
  status: "ok" | "failed" | "skipped";
  ms?: number;
  result?: Record<string, unknown>;
  error?: string;
  reason?: string;
};

/**
 * Ordered so the jobs that rescue paying customers always get their turn, and
 * always run before anything that deletes files. The reconcile recovers
 * payments whose webhook never arrived; it used to run after the cleanup,
 * which could already have deleted the print files of the very order it was
 * about to rescue. It is given most of the budget, and its own deadline,
 * because it is the one job whose length grows with the number of orders.
 *
 * The two Video Memory jobs are gated on the feature flag first
 * (`VIDEO_MEMORIES_ENABLED`, see `lib/video-memory/flag`) and then on their
 * own keys, so with the feature off they spend no budget doing nothing.
 */
const JOBS: {
  name: string;
  /** `deadline` is epoch ms; a job that can stop part way should stop by then. */
  run: (deadline: number) => Promise<Record<string, unknown>>;
  enabled?: () => boolean;
  disabledReason?: string;
}[] = [
  {
    name: "reconcile-lulu",
    run: (deadline) => reconcileLulu({ deadline: deadline - RESERVED_FOR_CLEANUP_MS }),
  },
  { name: "expire-drafts", run: expireDrafts },
  { name: "cleanup-assets", run: (deadline) => cleanupAssets(deadline) },
  { name: "reap-uploads", run: reapAbandonedUploads },
  // One review ask per order, about five days after the book should have
  // arrived. Skips itself, with a log line, until its column exists.
  { name: "review-requests", run: (deadline) => sendReviewRequests(deadline) },
  {
    name: "process-videos",
    run: processVideos,
    enabled: () => videoMemoriesEnabled() && isConfigured("VIDEO_MEMORY_WRAP_KEY"),
    disabledReason: "Video Memories off or not configured",
  },
  {
    name: "fulfill-orders",
    run: fulfillOrders,
    enabled: () =>
      videoMemoriesEnabled() &&
      isConfigured("VIDEO_MEMORY_WRAP_KEY", "TURBO_PAYMENT_KEY"),
    disabledReason: "Video Memories off or archival not configured",
  },
];

export async function GET(request: Request): Promise<Response> {
  const denied = authorizeCron(request);
  if (denied) return denied;

  try {
    const startedAt = Date.now();
    const outcomes: JobOutcome[] = [];

    for (const job of JOBS) {
      if (job.enabled && !job.enabled()) {
        outcomes.push({
          job: job.name,
          status: "skipped",
          reason: job.disabledReason,
        });
        continue;
      }

      if (Date.now() - startedAt > BUDGET_MS) {
        outcomes.push({
          job: job.name,
          status: "skipped",
          reason: "out of time this run; will run tomorrow",
        });
        continue;
      }

      const jobStartedAt = Date.now();
      try {
        const result = await job.run(startedAt + BUDGET_MS);
        outcomes.push({
          job: job.name,
          status: "ok",
          ms: Date.now() - jobStartedAt,
          result,
        });
      } catch (error) {
        // Logged and recorded, never rethrown: the remaining jobs still deserve
        // their turn, and a red cron in Vercel would hide which one broke.
        console.error(`[ourTailTales] Cron job failed: ${job.name}`, error);
        outcomes.push({
          job: job.name,
          status: "failed",
          ms: Date.now() - jobStartedAt,
          error: error instanceof Error ? error.message : "unknown",
        });
      }
    }

    return Response.json({
      ms: Date.now() - startedAt,
      ran: outcomes.filter((o) => o.status === "ok").length,
      failed: outcomes.filter((o) => o.status === "failed").length,
      skipped: outcomes.filter((o) => o.status === "skipped").length,
      jobs: outcomes,
    });
  } catch (error) {
    return routeError(error, "The daily run failed.");
  }
}
