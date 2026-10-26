import { describe, expect, it } from "vitest";

import { addressBlock } from "@/lib/rate-limit";

describe("addressBlock", () => {
  it("leaves an IPv4 address as it is", () => {
    expect(addressBlock("203.0.113.7")).toBe("203.0.113.7");
  });

  it("counts every address in an IPv6 /64 as one caller", () => {
    const a = addressBlock("2001:db8:abcd:12:1111:2222:3333:4444");
    const b = addressBlock("2001:db8:abcd:12:ffff::1");
    expect(a).toBe(b);
    expect(a).toBe("2001:db8:abcd:12::/64");
  });

  it("expands :: before cutting", () => {
    expect(addressBlock("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(addressBlock("2001:0db8:0000:0042::9")).toBe("2001:db8:0:42::/64");
  });

  it("tells different /64s apart", () => {
    expect(addressBlock("2001:db8:0:1::1")).not.toBe(addressBlock("2001:db8:0:2::1"));
  });
});
