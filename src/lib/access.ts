import { z } from "zod";

import { pricing } from "@/lib/brand";

// Client-safe access rules: who may use the app, and what the next payment costs.

const accessSchema = z.object({
  is_tester: z.boolean(),
  paid_until: z.string().nullable(),
  first_paid_at: z.string().nullable(),
  is_admin: z.boolean(),
  offer_ends_at: z.string().nullable(),
});
export type Access = z.infer<typeof accessSchema>;

const NO_ACCESS: Access = {
  is_tester: false,
  paid_until: null,
  first_paid_at: null,
  is_admin: false,
  offer_ends_at: null,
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

export function offerOpen(offerEndsAt: string | null, now: Date = new Date()): boolean {
  return !offerEndsAt || new Date(offerEndsAt).getTime() > now.getTime();
}

// The launch price applies to a student's first month only, and only while the offer is open.
export function priceFor(
  access: Pick<Access, "first_paid_at" | "offer_ends_at">,
  now: Date = new Date(),
): { amount: number; launch: boolean } {
  const launch = !access.first_paid_at && offerOpen(access.offer_ends_at, now);
  return { amount: launch ? pricing.launchOffer : pricing.monthly, launch };
}

const launchSchema = z.object({
  tester_seats: z.number(),
  tester_seats_left: z.number(),
  offer_ends_at: z.string().nullable(),
});
export type LaunchInfo = z.infer<typeof launchSchema>;

export function parseLaunchInfo(value: unknown): LaunchInfo {
  const parsed = launchSchema.safeParse(value);
  return parsed.success ? parsed.data : { tester_seats: 0, tester_seats_left: 0, offer_ends_at: null };
}
