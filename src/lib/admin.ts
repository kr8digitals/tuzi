import { z } from "zod";

// Shapes of the admin dashboard's data, read leniently so one odd value never breaks the page.

const n = z.number().catch(0);
const text = z.string().catch("");
const when = z.string().nullable().catch(null);

const overviewSchema = z.object({
  students: n,
  new_this_week: n,
  tutors_created: n,
  testers: n,
  paying: n,
  expired: n,
  awaiting_activation: n,
  universities: n,
  lectures: n,
  recorded_minutes: n,
  quizzes_taken: n,
  quiz_average: n,
  tutor_messages: n,
  active_this_week: n,
  revenue_30d: n,
  by_plan: z.record(z.string(), z.number()).catch({}),
  funnel: z.object({
    signed_up: n,
    started_setup: n,
    studies_given: n,
    tutor_named: n,
    tutor_created: n,
    plan_chosen: n,
    paid: n,
  }),
  campaign: z.object({
    active: z.boolean().catch(false),
    name: text,
    hours: n,
    planned_at: when,
    started_at: when,
    ends_at: when,
    subscriptions: n,
    revenue: n,
    saved: n,
    signups: n,
  }),
  tips: z.object({ shown: n, dismissed: n, opened: n, off: n }),
  tester_seats: n,
  upgrade_cooldown_days: n,
  upgrade_tips_enabled: z.boolean().catch(true),
  server_now: z.string(),
});
export type Overview = z.infer<typeof overviewSchema>;
export const parseOverview = (value: unknown): Overview => overviewSchema.parse(value);

const catalogSchema = z.object({
  plans: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      positioning: z.string(),
      price: z.number(),
      launch_price: z.number(),
      storage_gb: z.number(),
      badge: z.string(),
      rank: z.number(),
    }),
  ),
  features: z.array(
    z.object({ key: z.string(), label: z.string(), detail: z.string(), min_plan: z.string(), live: z.boolean() }),
  ),
});
export type Catalog = z.infer<typeof catalogSchema>;
export const parseCatalog = (value: unknown): Catalog => catalogSchema.parse(value);

const auditSchema = z.array(
  z.object({
    id: z.string(),
    actor_email: z.string(),
    action: z.string(),
    details: z.record(z.string(), z.unknown()).catch({}),
    created_at: z.string(),
  }),
);
export type AuditEntry = z.infer<typeof auditSchema>[number];
export const parseAudit = (value: unknown): AuditEntry[] => auditSchema.parse(value);

const ACTIONS: Record<string, string> = {
  "campaign.save": "Changed the launch campaign",
  "campaign.activate": "Started the launch campaign",
  "campaign.end": "Ended the launch campaign early",
  "plan.update": "Changed a plan",
  "feature.update": "Changed a feature",
  "settings.save": "Changed launch settings",
  "access.tester_on": "Gave a tester seat",
  "access.tester_off": "Removed a tester seat",
  "access.add_month": "Added a paid month",
  "access.end_paid": "Ended paid access",
  "access.set_plan": "Changed a student's plan",
};
export const describeAction = (action: string) => ACTIONS[action] ?? action;
