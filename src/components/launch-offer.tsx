import { useEffect, useState } from "react";
import { Clock, Flame } from "lucide-react";

import type { LaunchInfo } from "@/lib/access";
import { formatNaira, launchSaving, pricing } from "@/lib/brand";

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return [
    [Math.floor(total / 86400), "days"],
    [Math.floor((total % 86400) / 3600), "hrs"],
    [Math.floor((total % 3600) / 60), "min"],
    [total % 60, "sec"],
  ] as const;
}

// Live countdown to the end of the launch offer. Renders nothing until the browser clock is read.
export function OfferCountdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return null;
  const left = new Date(endsAt).getTime() - now;
  if (left <= 0) return null;
  return (
    <div role="timer" aria-label="Time left on the launch offer">
      <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-coral">
        <Clock className="size-4" /> Launch price ends in
      </p>
      <div className="mt-2 flex justify-center gap-2">
        {parts(left).map(([value, label]) => (
          <div key={label} className="w-16 rounded-2xl border-2 border-border bg-background py-2">
            <p className="font-display text-2xl font-extrabold tabular-nums">
              {String(value).padStart(2, "0")}
            </p>
            <p className="text-xs font-bold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// The price block: launch price for the first month while it applies, the monthly price otherwise.
export function LaunchPrice({ launch, endsAt }: { launch: boolean; endsAt: string | null }) {
  if (!launch) {
    return (
      <p className="font-display text-5xl font-extrabold">
        {formatNaira(pricing.monthly)}
        <span className="text-lg font-bold text-muted-foreground"> / month</span>
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-coral px-3 py-1 text-sm font-extrabold text-background">
        <Flame className="size-4" /> Launch offer · {launchSaving.percent}% off your first month
      </p>
      <p className="font-display leading-none font-extrabold">
        <span className="mr-3 text-2xl text-muted-foreground line-through decoration-coral decoration-4">
          {formatNaira(pricing.monthly)}
        </span>
        <span className="text-6xl md:text-7xl">{formatNaira(pricing.launchOffer)}</span>
      </p>
      <p className="font-bold">
        You keep {formatNaira(launchSaving.amount)} in your pocket.{" "}
        <span className="text-muted-foreground">
          First month only — after that it's {formatNaira(pricing.monthly)} a month.
        </span>
      </p>
      {endsAt ? <OfferCountdown endsAt={endsAt} /> : null}
    </div>
  );
}

// Real number of free tester seats still open; hidden once they are gone.
export function TesterSeats({ info }: { info: LaunchInfo | undefined }) {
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
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${i < taken ? "bg-sun-foreground" : "bg-sun-foreground/25"}`}
          />
        ))}
      </div>
    </div>
  );
}
