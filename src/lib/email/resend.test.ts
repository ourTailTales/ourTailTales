import { describe, expect, it } from "vitest";

import { senderIsSandbox } from "@/lib/email/resend";

describe("senderIsSandbox", () => {
  it("recognises Resend's shared onboarding sender", () => {
    expect(senderIsSandbox("ourTailTales <onboarding@resend.dev>")).toBe(true);
    expect(senderIsSandbox("onboarding@resend.dev")).toBe(true);
  });

  it("passes a sender on our own domain", () => {
    expect(senderIsSandbox("ourTailTales <hello@ourtailtales.com>")).toBe(false);
  });
});
