import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const retrieve = vi.fn();
const cancel = vi.fn();
const alertOps = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  STORAGE_BUCKET: "ourtailtales-orders",
  orderAssetPath: (id: string, kind: string) => `orders/${id}/${kind}.pdf`,
  supabaseAdmin: () => fake.client,
}));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({ paymentIntents: { retrieve, cancel } }),
}));
vi.mock("@/lib/ops/alert", () => ({ alertOps: (...args: unknown[]) => alertOps(...args) }));
vi.mock("@/lib/order/checkout-access", () => ({ EXPIRED_CHECKOUT_REASON: "expired" }));

import { cleanupAssets } from "@/lib/cron/cleanup-assets";

const unpaid = (id: string, intent: string | null) => ({
  id,
  status: "pending_payment",
  interior_path: `orders/${id}/interior.pdf`,
  cover_path: `orders/${id}/cover.pdf`,
  stripe_payment_intent_id: intent,
});

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  retrieve.mockReset();
  cancel.mockReset();
  alertOps.mockReset();
});

describe("cleanupAssets on abandoned checkouts", () => {
  it("cancels the open payment and closes the order before deleting its files", async () => {
    queue.push({ data: [unpaid("a", "pi_a")], error: null });
    queue.push({ data: [], error: null });
    retrieve.mockResolvedValue({ id: "pi_a", status: "requires_payment_method" });
    queue.push({ data: [{ id: "a" }], error: null }); // closed
    queue.push({ data: null, error: null }); // storage remove
    queue.push({ data: null, error: null }); // paths cleared

    const result = await cleanupAssets();

    expect(cancel).toHaveBeenCalledWith("pi_a", { cancellation_reason: "abandoned" });
    expect(result).toMatchObject({ orders: 1 });
    const close = fake.chains.find((chain) =>
      chain.calls.some(([method, args]) => method === "update" && JSON.stringify(args).includes("canceled")),
    );
    expect(close?.calls).toContainEqual(["eq", ["status", "pending_payment"]]);
  });

  it("keeps the files of an order whose payment went through, and says so", async () => {
    queue.push({ data: [unpaid("b", "pi_b")], error: null });
    queue.push({ data: [], error: null });
    retrieve.mockResolvedValue({ id: "pi_b", status: "succeeded" });

    const result = await cleanupAssets();

    expect(cancel).not.toHaveBeenCalled();
    expect(result).toEqual({ deleted: 0, orders: 0 });
    expect(alertOps).toHaveBeenCalledWith(
      "An unpaid order's payment has gone through",
      expect.anything(),
    );
  });

  it("keeps an order whose payment could not be read, for another night", async () => {
    queue.push({ data: [unpaid("c", "pi_c")], error: null });
    queue.push({ data: [], error: null });
    retrieve.mockRejectedValue(new Error("Stripe is down"));

    expect(await cleanupAssets()).toEqual({ deleted: 0, orders: 0 });
  });
});
