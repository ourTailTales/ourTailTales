/**
 * Keeps the screen on while something the customer is waiting for runs.
 *
 * Writing a book takes a minute or two, which is longer than most phones stay
 * awake untouched. When the screen locked, iOS suspended the page and killed
 * the requests in flight, and the customer came back to a book with half its
 * chapters missing. A wake lock is the browser's own way to ask for the
 * screen to stay on; it is let go by the browser whenever the page is hidden,
 * so it is asked for again each time the page comes back while the work is
 * still running.
 *
 * Feature-detected throughout. A browser without it (Firefox, older Safari)
 * simply gets no lock, and the "keep this screen open" line beside the
 * progress bar is what is left to do the job.
 */
type WakeLockSentinelLike = {
  released: boolean;
  release: () => Promise<void>;
};

type WakeLockLike = {
  request: (type: "screen") => Promise<WakeLockSentinelLike>;
};

export function holdScreenAwake(): () => void {
  if (typeof navigator === "undefined" || typeof document === "undefined") {
    return () => undefined;
  }
  const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock;
  if (!wakeLock || typeof wakeLock.request !== "function") return () => undefined;

  let sentinel: WakeLockSentinelLike | null = null;
  let holding = true;

  const take = (): void => {
    if (!holding || document.visibilityState !== "visible") return;
    if (sentinel && !sentinel.released) return;
    wakeLock.request("screen").then(
      (taken) => {
        if (holding) {
          sentinel = taken;
        } else {
          // Let go while the request was in flight.
          void taken.release().catch(() => undefined);
        }
      },
      () => {
        // Refused: low battery, a page not in the foreground, a permissions
        // policy. The work carries on regardless.
      },
    );
  };

  const onVisible = (): void => {
    if (document.visibilityState === "visible") take();
  };

  take();
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    holding = false;
    document.removeEventListener("visibilitychange", onVisible);
    if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    sentinel = null;
  };
}
