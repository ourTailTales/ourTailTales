import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const retrieve = vi.fn();
const cancel = vi.fn();
const alertOps = vi.fn();
let secretKey = "sk_live_x";

vi.mock("@/lib/supabase/server", () => ({
  STORAGE_BUCKET: "ourtailtales-orders",
  orderAssetPath: (id: string, kind: string) => `orders/${id}/${kind}.pdf`,
  supabaseAdmin: () => fake.client,
}));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({ paymentIntents: { retrieve, cancel } }),
  isLiveKey: (key: string) => /^(sk|pk|rk)_live_/.test(key),
}));
vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return {
    ...actual,
    readEnv: (name: string) => (name === "STRIPE_SECRET_KEY" ? secretKey : actual.readEnv(name)),
  };
});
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
  secretKey = "sk_live_x";
});

const TEST_MODE_ANSWER =
  "No such payment_intent: 'pi_t'; a similar object exists in test mode, but a live mode key was used to make this request.";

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

  it("closes an order left over from test mode, which the live key cannot read", async () => {
    queue.push({ data: [unpaid("t", "pi_t")], error: null });
    queue.push({ data: [], error: null });
    retrieve.mockRejectedValue(new Error(TEST_MODE_ANSWER));
    queue.push({ data: [{ id: "t" }], error: null }); // closed
    queue.push({ data: null, error: null }); // storage remove
    queue.push({ data: null, error: null }); // paths cleared

    expect(await cleanupAssets()).toMatchObject({ orders: 1 });
    expect(cancel).not.toHaveBeenCalled();
  });

  it("keeps an unreadable payment when the server itself is on test keys", async () => {
    secretKey = "sk_test_x";
    queue.push({ data: [unpaid("t", "pi_t")], error: null });
    queue.push({ data: [], error: null });
    retrieve.mockRejectedValue(new Error(TEST_MODE_ANSWER));

    expect(await cleanupAssets()).toEqual({ deleted: 0, orders: 0 });
  });

  it("asks for the oldest orders first, a batch at a time", async () => {
    queue.push({ data: [], error: null });
    queue.push({ data: [], error: null });
    await cleanupAssets();
    for (const chain of fake.chains.slice(0, 2)) {
      expect(chain.calls).toContainEqual(["order", ["created_at", { ascending: true }]]);
      expect(chain.calls).toContainEqual(["limit", [50]]);
    }
  });

  it("stops starting orders at its deadline", async () => {
    queue.push({ data: [unpaid("a", "pi_a"), unpaid("b", "pi_b")], error: null });
    queue.push({ data: [], error: null });
    expect(await cleanupAssets(Date.now() - 1)).toEqual({ deleted: 0, orders: 0, outOfTime: true });
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("clears each order's paths as it goes, so one storage failure keeps only its own", async () => {
    const finished = (id: string) => ({ ...unpaid(id, null), status: "shipped" });
    queue.push({ data: [], error: null });
    queue.push({ data: [finished("f1"), finished("f2")], error: null });
    queue.push({ data: null, error: { message: "storage down" } }); // f1 storage remove fails
    queue.push({ data: null, error: null }); // f2 storage remove
    queue.push({ data: null, error: null }); // f2 paths cleared

    expect(await cleanupAssets()).toMatchObject({ orders: 1 });
    const cleared = fake.chains.filter((chain) =>
      chain.calls.some(([method, args]) => method === "update" && JSON.stringify(args).includes("interior_path")),
    );
    expect(cleared).toHaveLength(1);
    expect(cleared[0]!.calls).toContainEqual(["eq", ["id", "f2"]]);
  });
});
