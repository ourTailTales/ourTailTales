import { coverDimensionsFromLulu } from "@/lib/book/coverGeometry";
import { readEnv, requireEnv } from "@/lib/env";
import type { ShippingAddress } from "@/types/order";

/**
 * Lulu Print API client.
 *
 * Server-only: the client key and secret are never sent to the browser, and
 * every Lulu call is proxied through a route handler.
 */

const SANDBOX_BASE = "https://api.sandbox.lulu.com";
const PRODUCTION_BASE = "https://api.lulu.com";

const TOKEN_PATH = "/auth/realms/glasstree/protocol/openid-connect/token";

/** Refresh a little early so a request never races expiry. */
const TOKEN_SAFETY_WINDOW_MS = 60_000;

const PT_PER_INCH = 72;

let cachedToken: { value: string; expiresAt: number } | null = null;

export function luluBaseUrl(): string {
  return readEnv("LULU_ENV") === "production" ? PRODUCTION_BASE : SANDBOX_BASE;
}

/**
 * The book we sell, as Lulu names it: 8.5 x 8.5in square (`0850X0850`), full
 * colour (`FC`), premium quality (`PRE`), hardcover casewrap (`CW`), 80#
 * coated white paper at 444 pages to the inch (`080CW444`), matte cover
 * (`MXX`). The package `docs/AI_AGENT_HANDOFF.md` verified, the one every
 * page and cover is designed for, and the one the price and the delivery
 * quote on the site were checked against (`lib/offer.ts`).
 *
 * Set in code, not read from the environment. It used to come only from
 * `LULU_POD_PACKAGE_ID`, a sensitive variable nobody can read back, so
 * nothing could show which book production was buying: a gloss, standard
 * colour or paperback package would have been quoted, charged and printed
 * without a word. Production's own answers for the cover (19 x 10.25in at
 * 24 pages, 19.25 at 124, 19.688 at 304, read 29 November 2026) match Lulu's
 * template for this package, but they cannot tell colour, paper or finish
 * apart. Now they need not.
 */
export const HARDCOVER_POD_PACKAGE_ID = "0850X0850.FC.PRE.CW.080CW444.MXX";

let reportedOtherPackage = false;

export function luluPodPackageId(): string {
  // A different package still set in the environment is said, once, and
  // never used: changing the book is a change to this file and its designs.
  const configured = readEnv("LULU_POD_PACKAGE_ID")?.trim();
  if (configured && configured !== HARDCOVER_POD_PACKAGE_ID && !reportedOtherPackage) {
    reportedOtherPackage = true;
    console.error(
      `[ourTailTales] LULU_POD_PACKAGE_ID is "${configured}", but every book is ordered as ${HARDCOVER_POD_PACKAGE_ID}.`,
    );
    void import("@/lib/ops/alert")
      .then(({ alertOps }) =>
        alertOps("LULU_POD_PACKAGE_ID differs from the book we sell", {
          environment: configured,
          ordered: HARDCOVER_POD_PACKAGE_ID,
          note: "Books are ordered as the package in code. Remove or correct the variable.",
        }),
      )
      .catch(() => undefined);
  }
  return HARDCOVER_POD_PACKAGE_ID;
}

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;

  const [key, secret] = requireEnv("LULU_CLIENT_KEY", "LULU_CLIENT_SECRET");
  const basic = Buffer.from(`${key}:${secret}`).toString("base64");

  const response = await fetch(`${luluBaseUrl()}${TOKEN_PATH}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
    cache: "no-store",
    signal: AbortSignal.timeout(LULU_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new LuluError(
      `Lulu authentication failed (${response.status}). Check LULU_CLIENT_KEY and LULU_CLIENT_SECRET.`,
      response.status,
      TOKEN_PATH,
    );
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };

  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000 - TOKEN_SAFETY_WINDOW_MS,
  };
  return cachedToken.value;
}

/**
 * A Lulu call that was answered with an error.
 *
 * Carries the status and the path that was asked for, so a caller can tell
 * "this print job does not exist" from every other way a call can fail. The
 * message alone could not: a failed sign-in and a 404 from some other endpoint
 * read the same to anything matching on text.
 */
/** How long any one call to the printer may take. */
const LULU_TIMEOUT_MS = 15_000;

export class LuluError extends Error {
  readonly status: number;
  readonly path: string;

  constructor(message: string, status: number, path: string) {
    super(message);
    this.name = "LuluError";
    this.status = status;
    this.path = path;
  }
}

/** The path one print job is read from. */
export function printJobPath(printJobId: string): string {
  return `/print-jobs/${printJobId}/`;
}

/**
 * Whether this error is Lulu saying it has no such print job.
 *
 * True only for a 404 on that job's own path. A sign-in failure, a 404 from
 * the lookup by order id, or anything that is not a Lulu answer at all is a
 * failure to ask, not an answer, and must never flag a healthy order.
 */
export function isMissingPrintJobError(
  error: unknown,
  printJobId: string | null | undefined,
): boolean {
  if (!printJobId) return false;
  return (
    error instanceof LuluError &&
    error.status === 404 &&
    error.path === printJobPath(printJobId)
  );
}

async function luluFetch<T>(
  path: string,
  init: RequestInit & { authenticated?: boolean } = {},
): Promise<T> {
  const { authenticated = true, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");
  if (authenticated) {
    headers.set("Authorization", `Bearer ${await accessToken()}`);
  }

  const response = await fetch(`${luluBaseUrl()}${path}`, {
    ...rest,
    headers,
    cache: "no-store",
    // A stalled printer must fail as an error the caller can turn into a
    // hold, not run the whole function out of time after the order is paid.
    signal: rest.signal ?? AbortSignal.timeout(LULU_TIMEOUT_MS),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new LuluError(
      `Lulu ${path} failed (${response.status}): ${text.slice(0, 400)}`,
      response.status,
      path,
    );
  }
  return (text ? JSON.parse(text) : {}) as T;
}

/* ------------------------------ cover dimensions ----------------------------- */

export type CoverDimensions = {
  /** PDF points (1/72 in). Converted from Lulu's inch response. */
  width: number;
  height: number;
  unit: "pt";
  /** Raw Lulu calculator values for validation / fixtures. */
  widthInches: number;
  heightInches: number;
};

/**
 * The one true source for cover size. Never guess a spine width — it depends on
 * the exact paper stock behind `pod_package_id` and the interior page count.
 *
 * Lulu is queried in inches (per Print API contract); we convert to PDF points
 * for `pdf-lib`.
 */
export async function fetchCoverDimensions(
  interiorPageCount: number,
): Promise<CoverDimensions> {
  const data = await luluFetch<{
    width: string;
    height: string;
    unit: string;
  }>("/cover-dimensions/", {
    method: "POST",
    body: JSON.stringify({
      pod_package_id: luluPodPackageId(),
      interior_page_count: interiorPageCount,
      unit: "inch",
    }),
  });

  // Asked for in inches, but read in whatever unit the answer names, and
  // checked against the casewrap it should be: every panel on the cover is
  // placed by subtracting from this total, so a wrong one must stop here.
  const { widthInches, heightInches } = coverDimensionsFromLulu(data);

  return {
    width: widthInches * PT_PER_INCH,
    height: heightInches * PT_PER_INCH,
    unit: "pt",
    widthInches,
    heightInches,
  };
}

/* ------------------------------ shipping + cost ------------------------------ */

/** Levels we surface at checkout when Lulu returns them for the destination. */
export const OFFERED_SHIPPING_LEVELS = [
  "MAIL",
  "GROUND",
  "GROUND_HD",
  "PRIORITY_MAIL",
  "EXPEDITED",
] as const;

export type OfferedShippingLevel = (typeof OFFERED_SHIPPING_LEVELS)[number];

export const SHIPPING_LEVEL_LABELS: Record<string, string> = {
  MAIL: "Economy mail",
  GROUND: "Ground",
  GROUND_HD: "Ground (home delivery)",
  PRIORITY_MAIL: "Priority mail",
  EXPEDITED: "Expedited",
};

export function isOfferedShippingLevel(level: string): level is OfferedShippingLevel {
  return (OFFERED_SHIPPING_LEVELS as readonly string[]).includes(level);
}

export type LuluShippingOption = {
  id: number;
  level: string;
  cost_excl_tax: string | null;
  currency: string | null;
  traceable: boolean;
  total_days_min?: number;
  total_days_max?: number;
  min_delivery_date?: string;
  max_delivery_date?: string;
};

export async function fetchShippingOptions(
  pageCount: number,
  address: ShippingAddress,
  quantity = 1,
): Promise<LuluShippingOption[]> {
  return luluFetch<LuluShippingOption[]>("/shipping-options/", {
    method: "POST",
    body: JSON.stringify({
      currency: "USD",
      line_items: [
        {
          page_count: pageCount,
          pod_package_id: luluPodPackageId(),
          quantity,
        },
      ],
      shipping_address: {
        country: address.country,
        city: address.city,
        postcode: address.postcode,
        // Lulu's schema names this `state` here and `state_code` elsewhere.
        state: address.state,
        state_code: address.state,
        street1: address.street1,
      },
    }),
  });
}

export type LuluSuggestedAddress = {
  street1?: string | null;
  street2?: string | null;
  city?: string | null;
  state_code?: string | null;
  postcode?: string | null;
  country_code?: string | null;
};

export type LuluCostCalculation = {
  line_item_costs?: { total_cost_excl_discounts?: string }[];
  shipping_cost?: { total_cost_excl_tax?: string; total_cost_incl_tax?: string };
  total_tax?: string;
  total_cost_excl_tax?: string;
  total_cost_incl_tax?: string;
  warnings?: { type?: string; message?: string }[];
  shipping_address?: {
    warnings?: { type?: string; message?: string }[];
    suggested_address?: LuluSuggestedAddress;
  };
};

export async function calculatePrintJobCost(args: {
  pageCount: number;
  address: ShippingAddress;
  shippingLevel: string;
  email: string;
  /** Copies of the book in the parcel. One unless the order says otherwise. */
  quantity?: number;
}): Promise<LuluCostCalculation> {
  return luluFetch<LuluCostCalculation>("/print-job-cost-calculations/", {
    method: "POST",
    body: JSON.stringify({
      line_items: [
        {
          page_count: args.pageCount,
          pod_package_id: luluPodPackageId(),
          quantity: args.quantity ?? 1,
        },
      ],
      shipping_address: toLuluAddress(args.address, args.email),
      shipping_option: args.shippingLevel,
      // Stated, as `fetchShippingOptions` already states it. Left out, Lulu
      // answers in the account's default currency and the number is charged
      // as US cents regardless, which on a non-USD account is an FX-sized
      // error on every shipping charge and nothing anywhere says so.
      currency: "USD",
    }),
  });
}

/* -------------------------------- print jobs -------------------------------- */

export type LuluPrintJob = {
  id: number;
  external_id?: string;
  status?: { name: string; message?: string };
  line_items?: {
    status?: { name: string; messages?: Record<string, unknown> };
    tracking_id?: string | null;
    tracking_urls?: string[] | string | null;
    carrier_name?: string | null;
  }[];
  /** Not part of Lulu's schema. Read as a last resort by `trackingUrlsOf`. */
  tracking_id?: string | null;
  tracking_urls?: string[] | string | null;
};

/**
 * Every tracking link a print job carries.
 *
 * Lulu puts tracking on each line item, never on the job itself: on the line
 * item directly in a print job, and under `status.messages` in a status
 * change (`line_item_statuses[].messages` in a webhook). This used to read a
 * top-level `tracking_urls` that Lulu never sends, so every shipped order
 * showed no tracking and the shipped email linked to our own page instead.
 * A link can arrive as one string or a list, so both are accepted.
 */
export function trackingUrlsOf(job: {
  line_items?: readonly unknown[] | null;
  line_item_statuses?: readonly unknown[] | null;
  tracking_urls?: unknown;
} | null | undefined): string[] {
  if (!job) return [];
  const found: string[] = [];
  const take = (value: unknown): void => {
    if (typeof value === "string" && value.trim()) found.push(value.trim());
    else if (Array.isArray(value)) value.forEach(take);
  };
  const messagesOf = (entry: Record<string, unknown>): Record<string, unknown> | null => {
    const fromStatus = (entry.status as { messages?: unknown } | undefined)?.messages;
    const messages = entry.messages ?? fromStatus;
    return messages && typeof messages === "object"
      ? (messages as Record<string, unknown>)
      : null;
  };
  for (const list of [job.line_items, job.line_item_statuses]) {
    for (const entry of list ?? []) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      take(item.tracking_urls);
      take(messagesOf(item)?.tracking_urls);
    }
  }
  if (found.length === 0) take(job.tracking_urls);
  return [...new Set(found)];
}

/**
 * Submit one print job. Interior/cover are line-item source URLs (live schema),
 * not nested under printable_normalization.
 */
export async function createPrintJob(args: {
  orderId: string;
  /**
   * What Lulu files the job under. The order id, except for a reprint, which
   * needs an id of its own: Lulu would otherwise hand back the rejected job.
   */
  externalId?: string;
  title: string;
  pageCount: number;
  interiorUrl: string;
  coverUrl: string;
  address: ShippingAddress;
  email: string;
  shippingLevel: string;
  /** Copies to print. One unless the order says otherwise. */
  quantity?: number;
}): Promise<LuluPrintJob> {
  const [contactEmail] = requireEnv("LULU_CONTACT_EMAIL");

  return luluFetch<LuluPrintJob>("/print-jobs/", {
    method: "POST",
    body: JSON.stringify({
      contact_email: contactEmail,
      external_id: args.externalId ?? args.orderId,
      line_items: [
        {
          external_id: `${args.externalId ?? args.orderId}-book`,
          title: args.title,
          quantity: args.quantity ?? 1,
          pod_package_id: luluPodPackageId(),
          interior: { source_url: args.interiorUrl },
          cover: { source_url: args.coverUrl },
        },
      ],
      shipping_address: toLuluAddress(args.address, args.email),
      shipping_level: args.shippingLevel,
    }),
  });
}

export async function fetchPrintJob(printJobId: string): Promise<LuluPrintJob> {
  return luluFetch<LuluPrintJob>(printJobPath(printJobId), {
    method: "GET",
  });
}

/**
 * The print job we filed under this order id, if Lulu has one.
 *
 * Asked through `search`, which Lulu documents as matching `external_id`
 * among other fields. This used to send `?external_id=`, which is not one of
 * Lulu's list filters at all: an unknown filter is ignored, so the answer was
 * simply the newest hundred jobs. Fine while the shop had fewer than a
 * hundred; after that, the job a lost response left behind was not on the
 * page, the lookup said "none", and the book was printed a second time.
 *
 * The returned job's `external_id` is still checked rather than assumed,
 * because `search` also matches other fields. Taking `results[0]` on trust
 * could attach a different customer's print job to this order, record their
 * tracking against it, mark it submitted, and never print this book at all. A
 * wrong answer here is worse than no answer, so anything that does not match
 * is no answer.
 */
export async function findPrintJobByExternalId(
  externalId: string,
): Promise<LuluPrintJob | null> {
  const data = await luluFetch<{ results?: LuluPrintJob[] }>(
    `/print-jobs/?search=${encodeURIComponent(externalId)}&page_size=100`,
    { method: "GET" },
  );
  return (
    (data.results ?? []).find((job) => job.external_id === externalId) ?? null
  );
}

/**
 * Asks Lulu to cancel a print job.
 *
 * Lulu allows it only while the job is `CREATED`, `UNPAID` or
 * `PRODUCTION_DELAYED`; past that the book is at the press. Returns whether
 * Lulu accepted. Never throws: the caller is already handling a refund or a
 * race, and a failed cancel is something to tell a person, not to crash on.
 */
export async function cancelPrintJob(printJobId: string): Promise<boolean> {
  try {
    await luluFetch(`${printJobPath(printJobId)}status/`, {
      method: "PUT",
      body: JSON.stringify({ name: "CANCELED" }),
    });
    return true;
  } catch (error) {
    console.error("[ourTailTales] Lulu would not cancel print job", printJobId, error);
    return false;
  }
}

function toLuluAddress(address: ShippingAddress, email: string) {
  return {
    name: address.name,
    email,
    street1: address.street1,
    street2: address.street2 || undefined,
    city: address.city,
    state_code: address.state,
    postcode: address.postcode,
    country_code: address.country,
    phone_number: address.phone,
  };
}

/* ------------------------------ status mapping ------------------------------ */

/**
 * Lulu print-job status -> ourTailTales order status.
 *
 * Every status in Lulu's published list is named here. `ERROR` (a problem at
 * the press) used to fall through to "unknown" and be ignored, leaving the
 * order on "submitted" for ever; it is a hold now, like a rejection.
 * `UNPAID` stays "submitted", but the nightly reconcile alerts when a job sits
 * in it, because that means Lulu could not charge the card on file and
 * nothing will be printed until somebody pays.
 */
export function mapLuluStatus(
  luluStatus: string,
):
  | "submitted"
  | "production"
  | "shipped"
  | "delivered"
  | "rejected"
  | "canceled"
  | null {
  switch (luluStatus) {
    case "CREATED":
    case "UNPAID":
    case "PAYMENT_IN_PROGRESS":
    case "PRODUCTION_DELAYED":
    case "PRODUCTION_READY":
      return "submitted";
    case "IN_PRODUCTION":
      return "production";
    case "SHIPPED":
      return "shipped";
    case "DELIVERED":
      return "delivered";
    case "REJECTED":
    case "ERROR":
      return "rejected";
    case "CANCELED":
      return "canceled";
    default:
      return null;
  }
}

/** Lulu statuses in which a job can still be cancelled through the API. */
export const LULU_CANCELLABLE = new Set(["CREATED", "UNPAID", "PRODUCTION_DELAYED"]);
