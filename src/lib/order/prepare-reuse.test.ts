import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reusableOrder } from "@/lib/order/prepare";

const store = new Map<string, string>();
const fetchMock = vi.fn();

beforeEach(() => {
  store.clear();
  fetchMock.mockReset();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const remember = (overrides: Record<string, unknown> = {}) =>
  store.set(
    "ott.openOrder",
    JSON.stringify({ key: "book-a", orderId: "o1", orderToken: "tok", savedAt: Date.now(), ...overrides }),
  );
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("reusableOrder", () => {
  it("goes on with the open order for the same book", async () => {
    remember();
    answer({ payable: false, open: true });
    expect(await reusableOrder("book-a")).toEqual({ orderId: "o1", orderToken: "tok" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/orders/payable?orderId=o1&reuse=1");
    expect(init.headers).toEqual({ "x-order-token": "tok" });
  });

  it("starts afresh for a book that has changed, without asking the server", async () => {
    remember();
    expect(await reusableOrder("book-b")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts afresh once the order is paid or closed, and forgets it", async () => {
    remember();
    answer({ payable: false, open: false });
    expect(await reusableOrder("book-a")).toBeNull();
    expect(store.has("ott.openOrder")).toBe(false);
  });

  it("starts afresh after a few days, or when the server cannot be asked", async () => {
    remember({ savedAt: Date.now() - 4 * 24 * 60 * 60 * 1000 });
    expect(await reusableOrder("book-a")).toBeNull();

    remember();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await reusableOrder("book-a")).toBeNull();

    remember();
    answer({ error: "Unknown order." }, 404);
    expect(await reusableOrder("book-a")).toBeNull();
  });
});
