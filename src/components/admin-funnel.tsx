import type { Overview } from "@/lib/admin";
import { formatNaira } from "@/lib/brand";

function pct(value: number, total: number) {
  if (total <= 0) return "0%";
  return `${Math.round((value / total) * 100)}%`;
}

function bar(value: number, total: number) {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, (value / total) * 100));
}

export function AdminFunnel({ overview }: { overview: Overview }) {
  const f = overview.funnel;
  const steps: [string, number, string][] = [
    ["Signed up", f.signed_up, "Created an account"],
    ["Started setup", f.started_setup, "Began creating their tutor"],
    ["Studies given", f.studies_given, "Reached the studies step"],
    ["Tutor named", f.tutor_named, "Reached the tutor naming step"],
    ["Tutor created", f.tutor_created, "Finished setup"],
    ["Plan chosen", f.plan_chosen, "Selected a plan or paid"],
    ["Paid", f.paid, "Completed first payment"],
  ];
  const top = Math.max(f.signed_up, 1);

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold">Sign-up funnel</h2>
          <p className="text-sm text-muted-foreground">
            Where students drop off between sign-up and first payment.
          </p>
        </div>
        <div className="card-pop space-y-4 p-5">
          {steps.map(([label, value, note], index) => {
            const prev = index === 0 ? value : (steps[index - 1]?.[1] ?? value);
            const dropped = Math.max(prev - value, 0);
            return (
              <div
                key={label}
                className="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_7rem] sm:items-center"
              >
                <div>
                  <p className="font-bold">{label}</p>
                  <p className="text-xs text-muted-foreground">{note}</p>
                </div>
                <div className="h-4 rounded-full bg-muted">
                  <div
                    className="h-4 rounded-full bg-primary transition-all"
                    style={{ width: `${bar(value, top)}%` }}
                    aria-hidden
                  />
                </div>
                <div className="text-sm sm:text-right">
                  <span className="font-bold">{value}</span>{" "}
                  <span className="text-muted-foreground">{pct(value, top)}</span>
                  {index > 0 && dropped > 0 ? (
                    <p className="text-xs text-muted-foreground">-{dropped} from previous</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card-pop p-5">
          <h2 className="text-xl font-bold">Campaign results</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Launch-offer performance (from the campaign record).
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {[
              [
                "Status",
                overview.campaign.active
                  ? "Active"
                  : overview.campaign.started_at
                    ? "Ended"
                    : "Not started",
              ],
              ["Subscriptions", String(overview.campaign.subscriptions)],
              ["Revenue", formatNaira(overview.campaign.revenue)],
              ["Discount given", formatNaira(overview.campaign.saved)],
              ["Signups during campaign", String(overview.campaign.signups)],
              ["Campaign hours", String(overview.campaign.hours)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-muted p-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="card-pop p-5">
          <h2 className="text-xl font-bold">Upgrade prompts</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            How students respond to upgrade suggestions.
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {[
              ["Shown", String(overview.tips.shown)],
              ["Dismissed", String(overview.tips.dismissed)],
              ["Opened", String(overview.tips.opened)],
              ["Tips turned off", String(overview.tips.off)],
              ["Upgrade tips enabled", overview.upgrade_tips_enabled ? "Yes" : "No"],
              ["Cooldown (days)", String(overview.upgrade_cooldown_days)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-muted p-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
