import { describe, expect, it } from "vitest";

import { DELIVERY_BUSINESS_DAYS } from "@/lib/offer";
import {
  LATE_LIMIT_DAYS,
  REVIEW_DELAY_DAYS,
  addBusinessDays,
  dueForReviewRequest,
  estimatedDeliveryAt,
  oldestSubmittedToConsider,
  reviewDueAt,
  selectForReviewRequest,
  type ReviewCandidate,
} from "@/lib/review/request";

const DAY = 24 * 60 * 60 * 1000;

const order = (overrides: Partial<ReviewCandidate> = {}): ReviewCandidate => ({
  id: "order-1",
  email: "sam@example.com",
  pet_name: "Biscuit",
  status: "shipped",
  // A Monday.
  submitted_at: "2026-11-02T10:00:00.000Z",
  review_requested_at: null,
  ...overrides,
});

describe("addBusinessDays", () => {
  it("skips weekends", () => {
    // Friday + 1 business day is Monday.
    expect(addBusinessDays(new Date("2026-11-06T10:00:00Z"), 1).toISOString()).toBe("2026-11-09T10:00:00.000Z");
    // Monday + 10 business days is the Monday two weeks on.
    expect(addBusinessDays(new Date("2026-11-02T10:00:00Z"), 10).toISOString()).toBe("2026-11-16T10:00:00.000Z");
  });

  it("starts from a weekend without counting it", () => {
    expect(addBusinessDays(new Date("2026-11-07T10:00:00Z"), 1).toISOString()).toBe("2026-11-09T10:00:00.000Z");
  });

  it("adds nothing for zero", () => {
    const at = new Date("2026-11-04T10:00:00Z");
    expect(addBusinessDays(at, 0).getTime()).toBe(at.getTime());
  });
});

describe("when the review ask is due", () => {
  const submitted = new Date("2026-11-02T10:00:00Z");

  it("expects the book by the slowest quoted delivery, printing included", () => {
    expect(estimatedDeliveryAt(submitted).toISOString()).toBe(
      addBusinessDays(submitted, DELIVERY_BUSINESS_DAYS.max).toISOString(),
    );
    // 13 business days after Monday 2 November is Thursday 19 November.
    expect(estimatedDeliveryAt(submitted).toISOString()).toBe("2026-11-19T10:00:00.000Z");
  });

  it("asks five days after that", () => {
    expect(REVIEW_DELAY_DAYS).toBe(5);
    expect(reviewDueAt(submitted).toISOString()).toBe("2026-11-24T10:00:00.000Z");
  });
});

describe("dueForReviewRequest", () => {
  const due = new Date("2026-11-24T10:00:00Z");

  it("asks a shipped or delivered order once it is due", () => {
    expect(dueForReviewRequest(order(), due)).toBe(true);
    expect(dueForReviewRequest(order({ status: "delivered" }), due)).toBe(true);
  });

  it("does not ask early", () => {
    expect(dueForReviewRequest(order(), new Date(due.getTime() - 1))).toBe(false);
  });

  it("asks only once", () => {
    expect(dueForReviewRequest(order({ review_requested_at: "2026-11-24T03:00:00Z" }), due)).toBe(false);
  });

  it("does not ask about a book that has not shipped, or was stopped", () => {
    for (const status of ["paid", "submitted", "production", "needs_review", "canceled", "rejected"]) {
      expect(dueForReviewRequest(order({ status }), due), status).toBe(false);
    }
  });

  it("needs an email address and a submitted time", () => {
    expect(dueForReviewRequest(order({ email: null }), due)).toBe(false);
    expect(dueForReviewRequest(order({ email: "not-an-address" }), due)).toBe(false);
    expect(dueForReviewRequest(order({ submitted_at: null }), due)).toBe(false);
    expect(dueForReviewRequest(order({ submitted_at: "nonsense" }), due)).toBe(false);
  });

  it("stops asking once the ask is long overdue, so old orders are never mailed", () => {
    expect(dueForReviewRequest(order(), new Date(due.getTime() + LATE_LIMIT_DAYS * DAY))).toBe(true);
    expect(dueForReviewRequest(order(), new Date(due.getTime() + LATE_LIMIT_DAYS * DAY + 1))).toBe(false);
  });

  it("looks back far enough in the query to find every order still in the window", () => {
    const now = new Date(due.getTime() + LATE_LIMIT_DAYS * DAY);
    expect(oldestSubmittedToConsider(now).getTime()).toBeLessThanOrEqual(Date.parse(order().submitted_at!));
  });
});

describe("selectForReviewRequest", () => {
  it("keeps the due orders and asks each address once per run", () => {
    const now = new Date("2026-11-25T10:00:00Z");
    const picked = selectForReviewRequest(
      [
        order({ id: "a" }),
        order({ id: "b", email: "SAM@example.com " }),
        order({ id: "c", email: "jo@example.com" }),
        order({ id: "d", email: "kim@example.com", status: "production" }),
        order({ id: "e", email: "lee@example.com", review_requested_at: "2026-11-24T03:00:00Z" }),
      ],
      now,
    );
    expect(picked.map((entry) => entry.id)).toEqual(["a", "c"]);
  });
});
