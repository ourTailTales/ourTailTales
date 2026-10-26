import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type FakeResult } from "@/test/fake-supabase";

const queue: FakeResult[] = [];
let fake = fakeSupabase(queue);
const alertOps = vi.fn();
const createPrintJob = vi.fn();
const cancelPrintJob = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  STORAGE_BUCKET: "ourtailtales-orders",
  supabaseAdmin: () => fake.client,
}));
vi.mock("@/lib/ops/alert", () => ({ alertOps: (...args: unknown[]) => alertOps(...args) }));
vi.mock("@/lib/lulu/client", async (original) => ({
  ...(await original<typeof import("@/lib/lulu/client")>()),
  findPrintJobByExternalId: vi.fn(async () => null),
  createPrintJob: (...args: unknown[]) => createPrintJob(...args),
  cancelPrintJob: (...args: unknown[]) => cancelPrintJob(...args),
}));

import { submitPaidOrderToLulu } from "@/lib/order/submit-print";

const order = {
  id: "order-1",
  status: "paid",
  email: "a@example.com",
  pet_name: "Biscuit",
  total_pages: 54,
  quantity: 1,
  interior_path: "orders/order-1/frozen-interior.pdf",
  cover_path: "orders/order-1/frozen-cover.pdf",
  lulu_print_job_id: null,
};
const shipping = {
  name: "Ada",
  phone: "4155550134",
  street1: "12 Market St",
  street2: null,
  city: "Austin",
  state: "TX",
  postcode: "78701",
  shipping_level: "MAIL",
};
const signed = { data: { signedUrl: "https://signed" }, error: null };

beforeEach(() => {
  queue.length = 0;
  fake = fakeSupabase(queue);
  alertOps.mockReset();
  createPrintJob.mockReset();
  createPrintJob.mockResolvedValue({ id: 777, status: { name: "CREATED" } });
  cancelPrintJob.mockReset();
  cancelPrintJob.mockResolvedValue(true);
});

describe("submitPaidOrderToLulu", () => {
  it("does not print an order that is no longer paid", async () => {
    queue.push({ data: { ...order, status: "canceled" }, error: null });
    await submitPaidOrderToLulu("order-1");
    expect(createPrintJob).not.toHaveBeenCalled();
  });

  it("looks again just before printing, and stops for a refund that landed meanwhile", async () => {
    queue.push({ data: order, error: null });
    queue.push({ data: shipping, error: null });
    queue.push(signed, signed);
    queue.push({ data: { status: "canceled", lulu_print_job_id: null }, error: null });
    await submitPaidOrderToLulu("order-1");
    expect(createPrintJob).not.toHaveBeenCalled();
  });

  it("records the job only against an order still paid, and cancels it at Lulu otherwise", async () => {
    queue.push({ data: order, error: null });
    queue.push({ data: shipping, error: null });
    queue.push(signed, signed);
    queue.push({ data: { status: "paid", lulu_print_job_id: null }, error: null });
    // The conditional record matches nothing: a refund cancelled the order
    // between the last look and the job being made.
    queue.push({ data: [], error: null });
    queue.push({ data: { status: "canceled", lulu_print_job_id: null }, error: null });

    await submitPaidOrderToLulu("order-1");

    expect(createPrintJob).toHaveBeenCalledOnce();
    const record = fake.chains.find((chain) =>
      chain.calls.some(([method]) => method === "update"),
    );
    expect(record?.calls).toContainEqual(["eq", ["status", "paid"]]);
    expect(cancelPrintJob).toHaveBeenCalledWith("777");
    expect(alertOps).toHaveBeenCalledWith(
      expect.stringContaining("refunded or disputed meanwhile"),
      expect.anything(),
    );
  });

  it("records a job for an order that is still paid", async () => {
    queue.push({ data: order, error: null });
    queue.push({ data: shipping, error: null });
    queue.push(signed, signed);
    queue.push({ data: { status: "paid", lulu_print_job_id: null }, error: null });
    queue.push({ data: [{ id: "order-1" }], error: null });

    await submitPaidOrderToLulu("order-1");

    expect(cancelPrintJob).not.toHaveBeenCalled();
    expect(alertOps).not.toHaveBeenCalled();
  });
});
