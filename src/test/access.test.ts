import { describe, expect, it } from "vitest";

import { accessKind, hasAccess, priceFor, type Access } from "@/lib/access";

const now = new Date("2026-12-10T12:00:00Z");
const base: Access = {
  is_tester: false,
  paid_until: null,
  first_paid_at: null,
  is_admin: false,
  offer_ends_at: null,
};

describe("access", () => {
  it("lets free tester seats in without payment", () => {
    expect(hasAccess({ ...base, is_tester: true }, now)).toBe(true);
  });
  it("keeps students who have not paid out", () => {
    expect(hasAccess(base, now)).toBe(false);
  });
  it("lets a paid student in until the paid period ends", () => {
    expect(accessKind({ ...base, paid_until: "2026-12-20T00:00:00Z" }, now)).toBe("paid");
    expect(hasAccess({ ...base, paid_until: "2026-12-01T00:00:00Z" }, now)).toBe(false);
  });
});

describe("price", () => {
  it("charges ₦3,500 for the first month", () => {
    expect(priceFor(base, now)).toEqual({ amount: 3500, launch: true });
  });
  it("charges ₦7,500 for every month after the first", () => {
    expect(priceFor({ ...base, first_paid_at: "2026-11-10T00:00:00Z" }, now)).toEqual({
      amount: 7500,
      launch: false,
    });
  });
  it("charges ₦7,500 once the launch offer has ended", () => {
    expect(priceFor({ ...base, offer_ends_at: "2026-12-09T00:00:00Z" }, now).amount).toBe(7500);
    expect(priceFor({ ...base, offer_ends_at: "2026-12-11T00:00:00Z" }, now).amount).toBe(3500);
  });
});
