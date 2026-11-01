import { describe, expect, it } from "vitest";

import { MAX_REBUILDS_PER_DAY, nextRebuildAt, rebuildsLeft } from "@/lib/book/rebuild-limit";

const HOUR = 60 * 60 * 1000;
const now = 100 * 24 * HOUR;

describe("making a book again, a few times a day", () => {
  it("allows the full number on a book never made again", () => {
    expect(rebuildsLeft([], now)).toBe(MAX_REBUILDS_PER_DAY);
    expect(nextRebuildAt([], now)).toBeNull();
  });

  it("counts only the last day", () => {
    expect(rebuildsLeft([now - 25 * HOUR, now - 2 * HOUR], now)).toBe(MAX_REBUILDS_PER_DAY - 1);
  });

  it("stops at the limit and says when the oldest one stops counting", () => {
    const times = [now - 5 * HOUR, now - 3 * HOUR, now - HOUR];
    expect(rebuildsLeft(times, now)).toBe(0);
    expect(nextRebuildAt(times, now)).toBe(now - 5 * HOUR + 24 * HOUR);
  });
});
