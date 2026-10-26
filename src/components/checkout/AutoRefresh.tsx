"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/**
 * Re-reads the page a few times while a payment is being confirmed.
 *
 * The order page is rendered on the server from the order's status, and the
 * status only changes when Stripe's webhook lands, which is usually a second
 * or two after the customer arrives. Without this they would sit looking at a
 * page that had not caught up until they thought to reload it.
 */
export function AutoRefresh({
  everyMs = 3000,
  times = 20,
  fallback = null,
}: {
  everyMs?: number;
  times?: number;
  /**
   * Shown once the refreshes run out. Without it the page kept saying it
   * "updates by itself" long after it had stopped, to somebody who had paid.
   */
  fallback?: ReactNode;
}) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let remaining = times;
    const timer = window.setInterval(() => {
      remaining -= 1;
      router.refresh();
      if (remaining <= 0) {
        window.clearInterval(timer);
        setGaveUp(true);
      }
    }, everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs, router, times]);

  return gaveUp ? fallback : null;
}
