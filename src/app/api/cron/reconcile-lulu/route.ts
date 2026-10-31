import { authorizeCron } from "@/lib/cron/auth";
import { reconcileLulu } from "@/lib/cron/reconcile-lulu";
import { routeError } from "@/lib/env";

/**
 * The reconcile on its own: payments whose webhook never came, then print
 * jobs. Runs from the second cron entry, twelve hours away from the daily
 * run, so a paying customer whose webhook was lost waits half a day at most
 * rather than a whole one. Also callable by hand.
 */
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const denied = authorizeCron(request);
  if (denied) return denied;

  try {
    return Response.json(await reconcileLulu({ deadline: Date.now() + 50_000 }));
  } catch (error) {
    return routeError(error, "Lulu reconciliation failed.");
  }
}
