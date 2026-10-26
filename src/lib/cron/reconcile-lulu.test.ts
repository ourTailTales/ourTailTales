import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const retrieve = vi.fn();
const sessions: unknown[] = [];
const fulfillPaidIntent = vi.fn();
const grantDigitalAccess = vi.fn();
const alertOps = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => fake.client }));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({
    paymentIntents: { retrieve },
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
  fake = fakeSupabase(queue);
  retrieve.mockReset();
  fulfillPaidIntent.mockReset();
  grantDigitalAccess.mockReset();
  alertOps.mockReset();
});

describe("reconcileLulu recovers payments whose webhook never came", () => {
  it("fulfils an unpaid order whose payment succeeded, and releases a paid PDF", async () => {
    queue.push({ data: [{ id: "o1", stripe_payment_intent_id: "pi_1" }, { id: "o2", stripe_payment_intent_id: "pi_2" }], error: null });
    retrieve.mockImplementation(async (id: string) => ({
      id,
      status: id === "pi_1" ? "succeeded" : "requires_payment_method",
    }));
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

    expect(fulfillPaidIntent).toHaveBeenCalledOnce();
    expect(fulfillPaidIntent.mock.calls[0]?.[0]).toMatchObject({ id: "pi_1" });
    expect(grantDigitalAccess).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ recoveredHardcover: 1, recoveredDigital: 1 });
  });

  it("stops starting work once its time is up", async () => {
    queue.push({ data: [{ id: "o1", stripe_payment_intent_id: "pi_1" }], error: null });
    queue.push({ data: [], error: null });
    const result = await reconcileLulu({ deadline: Date.now() - 1 });
    expect(retrieve).not.toHaveBeenCalled();
    expect(result).toMatchObject({ outOfTime: true });
  });
});
