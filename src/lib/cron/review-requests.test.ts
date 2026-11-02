import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const sendReviewRequestEmail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => fake.client }));
vi.mock("@/lib/email/send", () => ({
  sendReviewRequestEmail: (...args: unknown[]) => sendReviewRequestEmail(...args),
}));

import { sendReviewRequests } from "@/lib/cron/review-requests";

const NOW = () => new Date("2026-11-25T03:00:00Z");
const dueOrder = {
  id: "order-1",
  email: "sam@example.com",
  pet_name: "Biscuit",
  status: "shipped",
  submitted_at: "2026-11-02T10:00:00.000Z",
  review_requested_at: null,
};

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  sendReviewRequestEmail.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sendReviewRequests", () => {
  it("skips, with a log line, while the column does not exist", async () => {
    queue.push({
      data: null,
      error: { code: "42703", message: "column orders.review_requested_at does not exist" },
    });
    await expect(sendReviewRequests(Infinity, NOW)).resolves.toEqual({ skipped: "column missing", asked: 0 });
    expect(sendReviewRequestEmail).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalled();
  });

  it("still throws on any other database error", async () => {
    queue.push({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(sendReviewRequests(Infinity, NOW)).rejects.toThrow("timeout");
  });

  it("claims the order, then sends one email", async () => {
    queue.push({ data: [dueOrder], error: null });
    queue.push({ data: { id: "order-1" }, error: null });
    sendReviewRequestEmail.mockResolvedValue({ sent: true });

    await expect(sendReviewRequests(Infinity, NOW)).resolves.toEqual({ due: 1, asked: 1, failed: 0 });
    expect(sendReviewRequestEmail).toHaveBeenCalledWith({ to: "sam@example.com", petName: "Biscuit" });

    const claim = fake.chains[1]!;
    expect(claim.calls[0]).toEqual(["update", [{ review_requested_at: "2026-11-25T03:00:00.000Z" }]]);
    expect(claim.calls).toContainEqual(["is", ["review_requested_at", null]]);
  });

  it("does not send when another run claimed the order first", async () => {
    queue.push({ data: [dueOrder], error: null });
    queue.push({ data: null, error: null });
    await expect(sendReviewRequests(Infinity, NOW)).resolves.toEqual({ due: 1, asked: 0, failed: 0 });
    expect(sendReviewRequestEmail).not.toHaveBeenCalled();
  });

  it("clears the claim when the email could not be sent, so tomorrow tries again", async () => {
    queue.push({ data: [dueOrder], error: null });
    queue.push({ data: { id: "order-1" }, error: null });
    queue.push({ data: null, error: null });
    sendReviewRequestEmail.mockResolvedValue({ sent: false, reason: "not_configured" });

    await expect(sendReviewRequests(Infinity, NOW)).resolves.toEqual({ due: 1, asked: 0, failed: 1 });
    const release = fake.chains[2]!;
    expect(release.calls[0]).toEqual(["update", [{ review_requested_at: null }]]);
  });

  it("leaves orders that are not due yet alone", async () => {
    queue.push({ data: [{ ...dueOrder, submitted_at: "2026-11-20T10:00:00.000Z" }], error: null });
    await expect(sendReviewRequests(Infinity, NOW)).resolves.toEqual({ due: 0, asked: 0, failed: 0 });
    expect(fake.chains).toHaveLength(1);
  });
});
