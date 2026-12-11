import { useEffect, useState, type ReactNode } from "react";
import { Check, Clock } from "lucide-react";

import { campaignTimeLeft, planFeatures, planPrice, type Plan, type Pricing } from "@/lib/access";
import { formatNaira } from "@/lib/brand";
import { cn } from "@/lib/utils";

function parts(ms: number) {
  const total = Math.floor(ms / 1000);
  return [
    [Math.floor(total / 86400), "days"],
    [Math.floor((total % 86400) / 3600), "hrs"],
    [Math.floor((total % 3600) / 60), "min"],
    [total % 60, "sec"],
  ] as const;
}

// Live countdown to the end of the launch offer, by the server's clock (`offset`).
export function OfferCountdown({ endsAt, offset }: { endsAt: string; offset: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return null;
  const left = campaignTimeLeft(endsAt, offset, now);
  if (left <= 0) return null;
  return (
    <div role="timer" aria-label="Time left on the launch offer">
      <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-coral">
        <Clock className="size-4" /> Launch prices end in
      </p>
      <div className="mt-2 flex justify-center gap-2">
        {parts(left).map(([value, label]) => (
          <div key={label} className="w-16 rounded-2xl border-2 border-border bg-background py-2">
            <p className="font-display text-2xl font-extrabold tabular-nums">{String(value).padStart(2, "0")}</p>
            <p className="text-xs font-bold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const Soon = () => (
  <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-xs font-bold text-muted-foreground">Soon</span>
);

// The three plans side by side, with launch prices only while the server says the offer runs.
export function PlanCards({ pricing, action }: { pricing: Pricing; action?: (plan: Plan) => ReactNode }) {
  const uploadsLive = pricing.features.some((f) => f.key === "uploads" && f.live);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {pricing.plans.map((plan) => {
        const price = planPrice(plan);
        const { own, includes } = planFeatures(pricing, plan.id);
        return (
          <div key={plan.id} className={cn("card-pop flex flex-col p-6 text-left", plan.badge && "border-primary")}>
            {plan.badge ? (
              <span className="mb-3 w-fit rounded-full bg-primary px-3 py-1 text-xs font-extrabold text-primary-foreground">
                {plan.badge}
              </span>
            ) : null}
            <h3 className="text-2xl font-extrabold">{plan.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{plan.positioning}</p>
            <div className="mt-4">
              {price.launch ? (
                <>
                  <p className="inline-flex rounded-full bg-coral px-3 py-1 text-sm font-extrabold text-background">
                    {price.percent}% off · save {formatNaira(price.saving)}
                  </p>
                  <p className="mt-2 font-display leading-none font-extrabold">
                    <span className="mr-2 text-xl text-muted-foreground line-through decoration-coral decoration-2">
                      {formatNaira(price.regular)}
                    </span>
                    <span className="text-5xl">{formatNaira(price.amount)}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    first month, then {formatNaira(price.regular)} a month
                  </p>
                </>
              ) : (
                <p className="font-display text-5xl font-extrabold">
                  {formatNaira(price.amount)}
                  <span className="text-base font-bold text-muted-foreground"> / month</span>
                </p>
              )}
            </div>
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {includes ? <li className="font-bold">Everything in {includes.name}, plus:</li> : null}
              {own
                .filter((f) => f.key !== "uploads")
                .map((f) => (
                  <li key={f.key} className="flex gap-2" title={f.detail}>
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>
                      {f.label}
                      {f.live ? null : <Soon />}
                    </span>
                  </li>
                ))}
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  {plan.storage_gb} GB storage for your study files
                  {uploadsLive ? null : <Soon />}
                </span>
              </li>
            </ul>
            {action ? <div className="mt-5">{action(plan)}</div> : null}
          </div>
        );
      })}
    </div>
  );
}

// Real number of free tester seats still open; hidden once they are gone.
export function TesterSeats({ info }: { info: Pick<Pricing, "tester_seats" | "tester_seats_left"> | undefined }) {
  if (!info || info.tester_seats_left <= 0) return null;
  const taken = info.tester_seats - info.tester_seats_left;
  return (
    <div className="rounded-3xl bg-sun p-4 text-sun-foreground">
      <p className="font-extrabold">
        {info.tester_seats_left} of {info.tester_seats} free tester seats left
      </p>
      <p className="text-sm font-medium">
        The first {info.tester_seats} students to sign up use everything free and help us find what to fix.
      </p>
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: info.tester_seats }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < taken ? "bg-sun-foreground" : "bg-sun-foreground/25"}`} />
        ))}
      </div>
    </div>
  );
}
