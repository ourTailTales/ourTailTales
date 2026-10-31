import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const retrieve = vi.fn();
const sessions: unknown[] = [];
const intents: unknown[] = [];
const fulfillPaidIntent = vi.fn();
const grantDigitalAccess = vi.fn();
const alertOps = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => fake.client }));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({
    paymentIntents: {
      retrieve,
      list: () => ({
        async *[Symbol.asyncIterator]() {
          yield* intents;
        },
      }),
    },
    checkout: {
      sessions: {
        list: () => ({
          async *[Symbol.asyncIterator]() {
            yield* sessions;
          },
        }),
      },
    },
  }),
}));
vi.mock("@/lib/order/fulfill-payment", () => ({
  fulfillPaidIntent: (...args: unknown[]) => fulfillPaidIntent(...args),
}));
vi.mock("@/lib/drafts/grant-digital", () => ({
  grantDigitalAccess: (...args: unknown[]) => grantDigitalAccess(...args),
}));
vi.mock("@/lib/ops/alert", () => ({ alertOps: (...args: unknown[]) => alertOps(...args) }));

import { reconcileLulu } from "@/lib/cron/reconcile-lulu";

beforeEach(() => {
  queue.length = 0;
  sessions.length = 0;
  intents.length = 0;
  fake = fakeSupabase(queue);
  retrieve.mockReset();
  fulfillPaidIntent.mockReset();
  grantDigitalAccess.mockReset();
  alertOps.mockReset();
});

describe("reconcileLulu recovers payments whose webhook never came", () => {
  it("fulfils an unpaid order whose payment succeeded, and releases a paid PDF", async () => {
    intents.push(
      { id: "pi_1", status: "succeeded", metadata: { orderId: "o1" } },
      { id: "pi_2", status: "requires_payment_method", metadata: { orderId: "o2" } },
      { id: "pi_3", status: "succeeded", metadata: { orderId: "o3" } },
      // A PDF purchase: a Checkout session's payment, with no order.
      { id: "pi_4", status: "succeeded", metadata: {} },
    );
    // Of the two succeeded orders only o1 is still waiting; o3 was paid by its webhook.
    queue.push({ data: [{ id: "o1" }], error: null });
    sessions.push(
      { id: "cs_1", payment_status: "paid", metadata: { draftId: "d1" } },
      { id: "cs_2", payment_status: "unpaid", metadata: { draftId: "d2" } },
    );
    grantDigitalAccess.mockResolvedValue("granted");
    // Open orders, then the two side passes, all empty.
    queue.push({ data: [], error: null });
    queue.push({ data: [], error: null });
    queue.push({ data: [], error: null });

    const result = await reconcileLulu({ deadline: Date.now() + 10_000 });

    const lookup = fake.chains[0]!.calls;
    expect(lookup).toContainEqual(["eq", ["status", "pending_payment"]]);
    expect(lookup).toContainEqual(["in", ["id", ["o1", "o3"]]]);
    expect(fulfillPaidIntent).toHaveBeenCalledOnce();
    expect(fulfillPaidIntent.mock.calls[0]?.[0]).toMatchObject({ id: "pi_1" });
    expect(grantDigitalAccess).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ recoveredHardcover: 1, recoveredDigital: 1 });
  });

  it("finds an older paid order behind any number of abandoned payment pages", async () => {
    for (let i = 0; i < 30; i += 1) {
      intents.push({ id: `pi_open_${i}`, status: "requires_payment_method", metadata: { orderId: `open_${i}` } });
    }
    intents.push({ id: "pi_old", status: "succeeded", metadata: { orderId: "old" } });
    queue.push({ data: [{ id: "old" }], error: null });
    queue.push({ data: [], error: null });
    queue.push({ data: [], error: null });
    queue.push({ data: [], error: null });

    const result = await reconcileLulu({ deadline: Date.now() + 10_000 });

    expect(fulfillPaidIntent.mock.calls[0]?.[0]).toMatchObject({ id: "pi_old" });
    expect(result).toMatchObject({ recoveredHardcover: 1 });
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("stops starting work once its time is up", async () => {
    intents.push({ id: "pi_1", status: "succeeded", metadata: { orderId: "o1" } });
    queue.push({ data: [], error: null });
    const result = await reconcileLulu({ deadline: Date.now() - 1 });
    expect(fulfillPaidIntent).not.toHaveBeenCalled();
    expect(result).toMatchObject({ outOfTime: true });
  });
});
