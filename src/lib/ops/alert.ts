import { emailFrom, resendClient } from "@/lib/email/resend";
import { SITE_URL, readEnv } from "@/lib/env";

/** How long either channel may take. Alerts run inside webhooks and cron runs. */
const ALERT_TIMEOUT_MS = 6_000;

/**
 * Tells a person when an order needs one.
 *
 * Everything that can strand a paid order already had somewhere to record
 * itself: a `needs_review` status, a `review_reason`, a line in the log. None
 * of that reaches anybody. A customer's money is taken, their book stops
 * moving, and the only way to find out is to go looking at the right row on
 * the right day. The first time anyone hears about it is the support email,
 * and by then it has been a week.
 *
 * So this sends mail. It is deliberately the crudest possible channel, and
 * deliberately best effort: nothing here may ever throw into a webhook or a
 * cron run, because the thing it is reporting on is already worse than a
 * failed alert.
 *
 * Set `OPS_ALERT_EMAIL` to receive them. Unset, this logs and returns, which
 * is exactly what happened before, so nothing regresses if it is never
 * configured.
 *
 * Mail is not enough on its own. These alerts exist mostly for the days
 * something is broken, and one of the things that breaks is mail: a sender
 * that is not verified is refused for every address but the account owner's,
 * and the refusal arrives as a returned `{ error }`, never a throw. That used
 * to be read as success. So the result is checked, and a second channel can
 * be set beside it: `OPS_ALERT_WEBHOOK_URL`, posted `{ text }`, which is what
 * a Slack or Discord incoming webhook takes.
 */
export async function alertOps(
  subject: string,
  detail: Record<string, string | number | null | undefined>,
): Promise<void> {
  const lines = Object.entries(detail)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}: ${String(value)}`);
  const text = [subject, "", ...lines, "", SITE_URL].join("\n");

  console.error(`[ourTailTales] OPS: ${subject}`, detail);

  await Promise.all([alertByEmail(subject, text), alertByWebhook(text)]);
}

async function alertByEmail(subject: string, text: string): Promise<void> {
  const to = readEnv("OPS_ALERT_EMAIL");
  if (!to) return;

  try {
    const client = resendClient();
    if (!client) {
      console.error("[ourTailTales] Ops alert not emailed: RESEND_API_KEY is not set.");
      return;
    }
    const { error } = await withinAlertTime(
      client.emails.send({
        from: emailFrom(),
        to,
        subject: `[ourTailTales] ${subject}`,
        text,
      }),
    );
    if (error) {
      console.error("[ourTailTales] Resend refused the ops alert", error);
    }
  } catch (error) {
    // The alert failing is not worth failing the run it was reporting on.
    console.error("[ourTailTales] Could not send the ops alert", error);
  }
}

async function alertByWebhook(text: string): Promise<void> {
  const url = readEnv("OPS_ALERT_WEBHOOK_URL");
  if (!url) return;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `[ourTailTales] ${text}` }),
      signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error("[ourTailTales] Ops alert webhook answered", response.status);
    }
  } catch (error) {
    console.error("[ourTailTales] Could not post the ops alert", error);
  }
}

function withinAlertTime<T>(work: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Ops alert timed out after ${ALERT_TIMEOUT_MS}ms`)),
      ALERT_TIMEOUT_MS,
    );
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
