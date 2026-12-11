import { describe, expect, it } from "vitest";

import {
  accessKind,
  campaignTimeLeft,
  canUse,
  hasAccess,
  nextPlan,
  planFeatures,
  planPrice,
  splitUpgradeTag,
  type Access,
  type Plan,
} from "@/lib/access";

const now = new Date("2026-12-10T12:00:00Z");
const base: Access = {
  is_tester: false,
  paid_until: null,
  first_paid_at: null,
  is_admin: false,
  plan: null,
  features: [],
  upgrade_tip_due: false,
};
const plan = (id: string, rank: number, price: number, launch_price: number | null): Plan => ({
  id,
  name: id,
  positioning: "",
  price,
  launch_price,
  storage_gb: 5,
  badge: "",
  rank,
});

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
  it("opens only the features the server lists for the plan", () => {
    const starter = { ...base, plan: "starter", features: ["quizzes"] };
    expect(canUse(starter, "quizzes")).toBe(true);
    expect(canUse(starter, "mother_agent")).toBe(false);
  });
});

describe("launch prices", () => {
  it("gives every plan 53.33% off with the exact saving", () => {
    expect(planPrice(plan("starter", 1, 7500, 3500))).toMatchObject({ amount: 3500, saving: 4000, percent: 53.33 });
    expect(planPrice(plan("pro", 2, 12000, 5600))).toMatchObject({ amount: 5600, saving: 6400, percent: 53.33 });
    expect(planPrice(plan("premium", 3, 25000, 11667))).toMatchObject({ amount: 11667, saving: 13333, percent: 53.33 });
  });
  it("shows the regular price when the server sends no launch price", () => {
    expect(planPrice(plan("starter", 1, 7500, null))).toEqual({
      amount: 7500,
      regular: 7500,
      launch: false,
      saving: 0,
      percent: 0,
    });
  });
  it("counts down by the server clock, not the device clock", () => {
    const ends = "2026-12-15T12:00:00Z";
    const device = new Date("2026-12-01T00:00:00Z").getTime(); // device clock set back
    const offset = now.getTime() - device;
    expect(campaignTimeLeft(ends, offset, device)).toBe(5 * 24 * 3600 * 1000);
    expect(campaignTimeLeft("2026-12-10T11:00:00Z", offset, device)).toBe(0);
  });
});

describe("plans", () => {
  const pricing = {
    plans: [plan("starter", 1, 7500, null), plan("pro", 2, 12000, null), plan("premium", 3, 25000, null)],
    features: [
      { key: "quizzes", label: "Quizzes", detail: "", min_plan: "starter", live: true },
      { key: "analytics", label: "Analytics", detail: "", min_plan: "pro", live: false },
    ],
  };
  it("lists a plan's own features on top of the plan below", () => {
    const pro = planFeatures(pricing, "pro");
    expect(pro.own.map((f) => f.key)).toEqual(["analytics"]);
    expect(pro.includes?.id).toBe("starter");
  });
  it("recommends the next plan up and nothing above the top plan", () => {
    expect(nextPlan(pricing, "starter")?.id).toBe("pro");
    expect(nextPlan(pricing, "premium")).toBeNull();
  });
});

describe("upgrade tips", () => {
  it("takes the upgrade tag out of the tutor's reply", () => {
    expect(splitUpgradeTag("Pro includes that.\n[[upgrade:pro]]")).toEqual({ text: "Pro includes that.", plan: "pro" });
    expect(splitUpgradeTag("Just a lesson.")).toEqual({ text: "Just a lesson.", plan: null });
    expect(splitUpgradeTag("Half way [[upgrade:pr").text).toBe("Half way");
  });
});
