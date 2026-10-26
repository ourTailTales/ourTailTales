import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const alertOps = vi.fn();
const sendDigitalPurchaseEmail = vi.fn();
const refundsCreate = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => fake.client }));
vi.mock("@/lib/ops/alert", () => ({ alertOps: (...args: unknown[]) => alertOps(...args) }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/lib/email/send", () => ({
  sendDigitalPurchaseEmail: (...args: unknown[]) => sendDigitalPurchaseEmail(...args),
}));
vi.mock("@/lib/stripe", () => ({
  stripeClient: () => ({ refunds: { create: (...args: unknown[]) => refundsCreate(...args) } }),
}));

import { grantDigitalAccess } from "@/lib/drafts/grant-digital";

const session = (overrides: Partial<Stripe.Checkout.Session> = {}) =>
  ({
    id: "cs_test_1",
    payment_status: "paid",
    payment_intent: "pi_second",
    amount_total: 1500,
    currency: "usd",
    customer_details: { email: "buyer@example.com" },
    metadata: { draftId: "draft-1", draftSecret: "secret", chapterCount: "5" },
    ...overrides,
  }) as unknown as Stripe.Checkout.Session;

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  alertOps.mockReset();
  sendDigitalPurchaseEmail.mockReset();
  sendDigitalPurchaseEmail.mockResolvedValue({ sent: true });
  refundsCreate.mockReset();
  refundsCreate.mockResolvedValue({ id: "re_1" });
});

describe("grantDigitalAccess", () => {
  it("does nothing for a session that has not been paid", async () => {
    expect(await grantDigitalAccess(session({ payment_status: "unpaid" }))).toBe("unpaid");
    expect(fake.chains).toHaveLength(0);
  });

  it("releases the file only where it still exists, and emails the buyer", async () => {
    queue.push({ data: { id: "draft-1", pet_name: "Biscuit" }, error: null });
    expect(await grantDigitalAccess(session())).toBe("granted");

    const claim = fake.chains[0]!.calls;
    expect(claim).toContainEqual(["is", ["digital_purchased_at", null]]);
    expect(claim).toContainEqual(["not", ["clean_pdf_storage_path", "is", null]]);
    expect(sendDigitalPurchaseEmail).toHaveBeenCalledOnce();
    expect(alertOps).not.toHaveBeenCalled();
  });

  it("tells a person when the buyer's email was refused", async () => {
    queue.push({ data: { id: "draft-1", pet_name: "Biscuit" }, error: null });
    sendDigitalPurchaseEmail.mockResolvedValue({ sent: false, reason: "domain not verified" });
    expect(await grantDigitalAccess(session())).toBe("granted");
    expect(alertOps).toHaveBeenCalledWith(
      "A PDF buyer's email was not delivered",
      expect.objectContaining({ reason: "domain not verified" }),
    );
  });

  it("refunds a second payment for a book already bought", async () => {
    queue.push({ data: null, error: null });
    queue.push({
      data: {
        digital_purchased_at: "2026-10-01T00:00:00Z",
        chapter_count: 5,
        clean_pdf_storage_path: "drafts/draft-1/clean.pdf",
        digital_stripe_payment_intent_id: "pi_first",
      },
      error: null,
    });
    expect(await grantDigitalAccess(session())).toBe("already");
    expect(refundsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: "pi_second" }),
      { idempotencyKey: "duplicate-digital-pi_second" },
    );
    expect(alertOps).toHaveBeenCalledWith("A PDF was paid for twice", expect.anything());
  });

  it("is quiet for a redelivery of the payment that bought it", async () => {
    queue.push({ data: null, error: null });
    queue.push({
      data: {
        digital_purchased_at: "2026-10-01T00:00:00Z",
        chapter_count: 5,
        clean_pdf_storage_path: "drafts/draft-1/clean.pdf",
        digital_stripe_payment_intent_id: "pi_second",
      },
      error: null,
    });
    expect(await grantDigitalAccess(session())).toBe("already");
    expect(refundsCreate).not.toHaveBeenCalled();
    expect(alertOps).not.toHaveBeenCalled();
  });

  it("holds, and says so, when the file was swept away before the payment landed", async () => {
    queue.push({ data: null, error: null });
    queue.push({
      data: {
        digital_purchased_at: null,
        chapter_count: 5,
        clean_pdf_storage_path: null,
        digital_stripe_payment_intent_id: null,
      },
      error: null,
    });
    expect(await grantDigitalAccess(session())).toBe("held");
    expect(alertOps).toHaveBeenCalledWith(
      "A PDF was paid for but its file is gone",
      expect.anything(),
    );
  });
});
