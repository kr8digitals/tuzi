import { z } from "zod";

// Client-safe access and pricing rules. Prices, plans and features come from the server
// (`pricing_info`, `my_access`, `price_quote`); nothing here decides what is charged.

const accessSchema = z.object({
  is_tester: z.boolean(),
  paid_until: z.string().nullable(),
  first_paid_at: z.string().nullable(),
  is_admin: z.boolean(),
  plan: z.string().nullable(),
  features: z.array(z.string()),
  upgrade_tip_due: z.boolean(),
});
export type Access = z.infer<typeof accessSchema>;

const NO_ACCESS: Access = {
  is_tester: false,
  paid_until: null,
  first_paid_at: null,
  is_admin: false,
  plan: null,
  features: [],
  upgrade_tip_due: false,
};

export function parseAccess(value: unknown): Access {
  const parsed = accessSchema.safeParse(value);
  return parsed.success ? parsed.data : NO_ACCESS;
}

export type AccessKind = "admin" | "tester" | "paid" | "none";

// Free tester seats and admins are always in; everyone else needs a paid period that has not ended.
export function accessKind(access: Access, now: Date = new Date()): AccessKind {
  if (access.is_admin) return "admin";
  if (access.is_tester) return "tester";
  if (access.paid_until && new Date(access.paid_until).getTime() > now.getTime()) return "paid";
  return "none";
}

export const hasAccess = (access: Access, now: Date = new Date()) => accessKind(access, now) !== "none";

// A feature is usable only when the server lists it for the student's plan.
export const canUse = (access: Access, feature: string) => access.features.includes(feature);

// Shared lessons open with lecture catch-up or the Mother Agent; the map needs the Mother Agent.
export const canUseNetwork = (access: Access) =>
  access.is_admin || canUse(access, "shared_catchup") || canUse(access, "mother_agent");
export const canSeeNetworkMap = (access: Access) => access.is_admin || canUse(access, "mother_agent");

const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  positioning: z.string(),
  price: z.number(),
  launch_price: z.number().nullable(),
  storage_gb: z.number(),
  badge: z.string(),
  rank: z.number(),
});
export type Plan = z.infer<typeof planSchema>;

const featureSchema = z.object({
  key: z.string(),
  label: z.string(),
  detail: z.string(),
  min_plan: z.string(),
  live: z.boolean(),
});
export type Feature = z.infer<typeof featureSchema>;

const pricingSchema = z.object({
  server_now: z.string(),
  campaign: z.object({ active: z.boolean(), name: z.string(), ends_at: z.string().nullable() }),
  tester_seats: z.number(),
  tester_seats_left: z.number(),
  plans: z.array(planSchema),
  features: z.array(featureSchema),
});
export type Pricing = z.infer<typeof pricingSchema>;

export const NO_PRICING: Pricing = {
  server_now: new Date(0).toISOString(),
  campaign: { active: false, name: "", ends_at: null },
  tester_seats: 0,
  tester_seats_left: 0,
  plans: [],
  features: [],
};

export function parsePricing(value: unknown): Pricing {
  const parsed = pricingSchema.safeParse(value);
  return parsed.success ? parsed.data : NO_PRICING;
}

// What a plan shows: the launch price only when the server sent one, with the exact saving.
export function planPrice(plan: Pick<Plan, "price" | "launch_price">) {
  const launch = plan.launch_price !== null && plan.launch_price < plan.price;
  const amount = launch && plan.launch_price !== null ? plan.launch_price : plan.price;
  const saving = plan.price - amount;
  const percent = plan.price > 0 ? Math.round((saving / plan.price) * 10000) / 100 : 0;
  return { amount, regular: plan.price, launch, saving, percent };
}

// A plan's own features, and the plan below it whose features it also includes.
export function planFeatures(pricing: Pick<Pricing, "plans" | "features">, planId: string) {
  const plan = pricing.plans.find((p) => p.id === planId);
  const below = plan
    ? pricing.plans.filter((p) => p.rank < plan.rank).sort((a, b) => b.rank - a.rank)[0]
    : undefined;
  return { own: pricing.features.filter((f) => f.min_plan === planId), includes: below ?? null };
}

export function nextPlan(pricing: Pick<Pricing, "plans">, planId: string | null): Plan | null {
  const current = pricing.plans.find((p) => p.id === planId);
  const higher = pricing.plans.filter((p) => p.rank > (current?.rank ?? 0)).sort((a, b) => a.rank - b.rank);
  return higher[0] ?? null;
}

const quoteSchema = z.object({
  plan: z.string(),
  amount: z.number(),
  launch: z.boolean(),
  regular: z.number(),
  days: z.number(),
});
export type Quote = z.infer<typeof quoteSchema>;
export const parseQuote = (value: unknown): Quote | null => quoteSchema.safeParse(value).data ?? null;

// The tutor ends a reply with [[upgrade:<plan>]] when a higher plan would help; the tag never shows.
const UPGRADE_TAG = /\[\[upgrade:([a-z0-9_-]+)\]\]/gi;
export function splitUpgradeTag(text: string): { text: string; plan: string | null } {
  let plan: string | null = null;
  const clean = text.replace(UPGRADE_TAG, (_match, id: string) => {
    plan = id.toLowerCase();
    return "";
  });
  return { text: clean.replace(/\[\[upgrade[^\]]*$/i, "").trimEnd(), plan };
}

// Time left on the campaign by the server's clock: `offset` is server time minus this device's time.
export function campaignTimeLeft(endsAt: string | null, offset: number, deviceNow: number): number {
  if (!endsAt) return 0;
  return Math.max(0, new Date(endsAt).getTime() - (deviceNow + offset));
}
