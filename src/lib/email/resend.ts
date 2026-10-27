import { Resend } from "resend";

import { readEnv } from "@/lib/env";
import { deploymentEnvironment } from "@/lib/stripe";

/**
 * Single Resend client, server-only.
 *
 * Returns null when `RESEND_API_KEY` is unset rather than throwing. Email is
 * never the point of a request here — it follows a book that has already been
 * made or an order that has already been paid for — so a missing key degrades
 * to "no mail sent" instead of failing the thing the customer actually asked
 * for. It is still loud in the log.
 */
let cached: Resend | null = null;

export function resendClient(): Resend | null {
  const apiKey = readEnv("RESEND_API_KEY");
  if (!apiKey) return null;
  cached ??= new Resend(apiKey);
  return cached;
}

/** Verified sender. Resend's shared onboarding domain is the dev fallback. */
export function emailFrom(): string {
  return readEnv("EMAIL_FROM") ?? "ourTailTales <onboarding@resend.dev>";
}

/**
 * Whether mail is going out from Resend's shared onboarding domain.
 *
 * That sender delivers only to the Resend account's owner. Everything else is
 * refused, and the refusal comes back as an `{ error }` rather than a throw,
 * so a production site left on it looks healthy while no customer receives
 * anything: not the free pages, not the PDF link, not the order confirmation.
 */
export function senderIsSandbox(from: string = emailFrom()): boolean {
  return /@resend\.dev>?\s*$/i.test(from.trim());
}

let sandboxWarned = false;

/**
 * Says so, once per instance, when production is sending from the sandbox.
 *
 * A log line and not a refusal: the account owner's own address still
 * receives mail from it, and the ops alerts may well be going there.
 */
export function warnIfSandboxSenderInProduction(): void {
  if (sandboxWarned) return;
  if (deploymentEnvironment() !== "production" || !senderIsSandbox()) return;
  sandboxWarned = true;
  console.error(
    "[ourTailTales] EMAIL_FROM is Resend's onboarding sender in production. " +
      "Customer email will NOT be delivered. Verify ourtailtales.com in Resend and set EMAIL_FROM.",
  );
}
