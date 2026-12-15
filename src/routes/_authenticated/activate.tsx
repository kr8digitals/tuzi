import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { OfferCountdown, PlanCards, TesterSeats } from "@/components/launch-offer";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { accessKind, planPrice, type Plan } from "@/lib/access";
import { benefits, brand, formatNaira } from "@/lib/brand";
import {
  accessQuery,
  latestPendingPaymentReference,
  pricingQuery,
  profileQuery,
} from "@/lib/data";
import { startPaystackPayment, verifyPaystackPayment } from "@/lib/payments.functions";
import { openPaystackCheckout } from "@/lib/paystack";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/activate")({
  head: () => ({
    meta: [
      { title: `Activate your tutor — ${brand.name}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context: { queryClient } }) => {
    await Promise.all([
      queryClient.ensureQueryData(profileQuery),
      queryClient.fetchQuery(accessQuery),
      queryClient.ensureQueryData(pricingQuery),
    ]);
  },
  component: Activate,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Activate() {
  const queryClient = useQueryClient();
  const startPayment = useServerFn(startPaystackPayment);
  const verifyPayment = useServerFn(verifyPaystackPayment);
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const { data: pricing } = useSuspenseQuery(pricingQuery);
  const [checking, setChecking] = useState(false);
  const [payingPlan, setPayingPlan] = useState<string | null>(null);
  const [pendingReference, setPendingReference] = useState<string | null>(null);
  const kind = accessKind(access);
  const agent = profile.agent_name || "Your tutor";
  const student = profile.preferred_name;

  const defaultPlanId = useMemo(() => {
    const chosen = profile.chosen_plan && pricing.plans.find((p) => p.id === profile.chosen_plan);
    if (chosen) return chosen.id;
    const popular = pricing.plans.find((p) => p.badge);
    return popular?.id ?? pricing.plans[0]?.id ?? "";
  }, [pricing.plans, profile.chosen_plan]);
  const [selectedPlanId, setSelectedPlanId] = useState(defaultPlanId);
  const selectedPlan =
    pricing.plans.find((p) => p.id === selectedPlanId) ?? pricing.plans[0] ?? null;

  async function recheck() {
    setChecking(true);
    try {
      // After a reload the page no longer remembers the payment, so look up the newest unconfirmed one.
      const reference = pendingReference ?? (await latestPendingPaymentReference());
      if (reference) {
        const result = await verifyPayment({ data: { reference } }).catch(() => null);
        if (result?.ok) toast.success("Payment confirmed. Your tutor is active.");
      }
      await queryClient.invalidateQueries({ queryKey: accessQuery.queryKey });
      const fresh = await queryClient.fetchQuery(accessQuery);
      if (accessKind(fresh) === "none")
        toast("Not activated yet. We'll switch you on as soon as it's confirmed.");
    } finally {
      setChecking(false);
    }
  }

  async function verify(reference: string) {
    const result = await verifyPayment({ data: { reference } });
    if (result.ok) {
      await queryClient.invalidateQueries({ queryKey: accessQuery.queryKey });
      await queryClient.invalidateQueries({ queryKey: pricingQuery.queryKey });
      setPendingReference(null);
      toast.success("Payment confirmed. Your tutor is active.");
      return true;
    }
    if (result.status === "pending") {
      toast(
        "Your payment is still being confirmed. If you completed it, tap 'I've been activated' in a moment.",
      );
    } else if (result.error) {
      toast.error(result.error);
    }
    return false;
  }

  async function pay(plan: Plan) {
    if (payingPlan) return;
    setPayingPlan(plan.id);
    try {
      const started = await startPayment({ data: { plan: plan.id } });
      if (!started.ok) {
        toast.error(started.error);
        return;
      }
      setPendingReference(started.reference);
      const result = await openPaystackCheckout({
        accessCode: started.accessCode,
        reference: started.reference,
      });
      if (result.status === "cancelled") {
        // A bank transfer can land after the window is closed, so check once before giving up.
        const check = await verifyPayment({ data: { reference: started.reference } });
        if (check.ok) await verify(started.reference);
        else toast("Payment not completed. You can try again when you're ready.");
        return;
      }
      await verify(result.reference);
    } catch (err) {
      console.error("payment flow failed", err);
      toast.error(
        err instanceof Error ? err.message : "We couldn't start the payment. Please try again.",
      );
    } finally {
      setPayingPlan(null);
    }
  }

  const next = profile.onboarded ? (
    <Button asChild variant="chunky" size="xl">
      <Link to="/dashboard">Start learning</Link>
    </Button>
  ) : (
    <Button asChild variant="chunky" size="xl">
      <Link to="/onboarding">Create my tutor</Link>
    </Button>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex items-start gap-3">
        <Mascot color={profile.agent_avatar} mood="cheer" className="size-16 shrink-0" />
        <div className="rounded-3xl rounded-tl-md bg-muted px-4 py-3">
          {kind === "none" ? (
            <>
              <p className="font-bold">
                {profile.onboarded
                  ? `I'm all set${student ? `, ${student}` : ""}! Activate me and let's start learning.`
                  : "Activate now and your tutor is ready to teach the moment you create it."}
              </p>
              <p className="text-muted-foreground">
                One payment unlocks every feature — no limits on lectures, lessons, quizzes or
                chats.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold">
                {kind === "tester"
                  ? "You've got a free tester seat — everything is unlocked."
                  : kind === "admin"
                    ? "You're an admin — everything is unlocked."
                    : "You're activated — everything is unlocked."}
              </p>
              <p className="text-muted-foreground">
                {kind === "tester"
                  ? "Use every feature and tell us what works, what doesn't and what breaks."
                  : kind === "paid" && access.paid_until
                    ? `Your access runs until ${new Date(access.paid_until).toLocaleDateString("en-NG", { dateStyle: "long" })}.`
                    : `${agent} is ready when you are.`}
              </p>
            </>
          )}
        </div>
      </div>

      {kind === "none" ? (
        <div className="card-pop mt-6 space-y-5 p-6 text-center sm:p-8">
          <h1 className="text-3xl font-extrabold">
            Activate {profile.onboarded ? agent : "your tutor"}
          </h1>
          {pricing.campaign.active && pricing.campaign.ends_at ? (
            <OfferCountdown endsAt={pricing.campaign.ends_at} offset={pricing.offset} />
          ) : null}
          <PlanCards
            pricing={pricing}
            action={(plan) => (
              <Button
                type="button"
                variant={selectedPlanId === plan.id ? "chunky" : "outline"}
                className={cn(
                  "w-full rounded-2xl font-bold",
                  selectedPlanId !== plan.id && "border-2",
                )}
                onClick={() => setSelectedPlanId(plan.id)}
              >
                {selectedPlanId === plan.id ? "Selected" : "Choose this plan"}
              </Button>
            )}
          />

          <div className="rounded-3xl bg-secondary p-4 text-left text-secondary-foreground">
            <p className="font-bold">
              {selectedPlan
                ? `${selectedPlan.name} plan · ${formatNaira(planPrice(selectedPlan).amount)}${
                    planPrice(selectedPlan).launch ? " launch price" : " / month"
                  }`
                : "Choose a plan to continue"}
            </p>
            <p className="text-sm">
              {selectedPlan
                ? `Pay securely with Paystack. Your plan switches on as soon as payment is confirmed.`
                : "Select a plan above, then pay securely with Paystack."}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="chunky"
              size="xl"
              onClick={() => selectedPlan && void pay(selectedPlan)}
              disabled={!selectedPlan || payingPlan !== null}
            >
              {payingPlan
                ? "Opening payment…"
                : selectedPlan
                  ? `Pay ${formatNaira(planPrice(selectedPlan).amount)}`
                  : "Choose a plan"}
            </Button>
            <Button
              variant="outline"
              size="xl"
              className="rounded-2xl border-2 font-bold"
              onClick={() => void recheck()}
              disabled={checking || payingPlan !== null}
            >
              {checking ? "Checking…" : "I've been activated"}
            </Button>
          </div>

          {pendingReference ? (
            <p className="text-sm text-muted-foreground">
              Payment reference: <span className="font-mono">{pendingReference}</span>. If you
              already paid, use “I've been activated”.
            </p>
          ) : null}

          <div className="flex flex-wrap justify-center gap-3">
            {!profile.onboarded ? (
              <Button
                asChild
                variant="outline"
                size="xl"
                className="rounded-2xl border-2 font-bold"
              >
                <Link to="/onboarding">Create my tutor first</Link>
              </Button>
            ) : (
              <Button
                asChild
                variant="outline"
                size="xl"
                className="rounded-2xl border-2 font-bold"
              >
                <Link to="/settings">Settings</Link>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 flex justify-center">{next}</div>
      )}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {benefits.map((benefit) => (
          <li key={benefit.title} className="card-pop p-4">
            <p className="flex items-center gap-2 font-bold">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-4" />
              </span>
              {benefit.title}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{benefit.body}</p>
          </li>
        ))}
      </ul>

      {kind === "none" ? (
        <div className="mt-6">
          <TesterSeats info={pricing} />
        </div>
      ) : null}
    </div>
  );
}
