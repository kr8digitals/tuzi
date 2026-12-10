import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { LaunchPrice, TesterSeats } from "@/components/launch-offer";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { accessKind, priceFor } from "@/lib/access";
import { benefits, brand, formatNaira } from "@/lib/brand";
import { accessQuery, launchInfoQuery, profileQuery } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/activate")({
  head: () => ({ meta: [{ title: `Activate your tutor — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient } }) => {
    await Promise.all([
      queryClient.ensureQueryData(profileQuery),
      queryClient.fetchQuery(accessQuery),
      queryClient.ensureQueryData(launchInfoQuery),
    ]);
  },
  component: Activate,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Activate() {
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const { data: launch } = useSuspenseQuery(launchInfoQuery);
  const [checking, setChecking] = useState(false);
  const kind = accessKind(access);
  const price = priceFor(access);
  const agent = profile.agent_name || "Your tutor";
  const student = profile.preferred_name;

  async function recheck() {
    setChecking(true);
    await queryClient.invalidateQueries({ queryKey: accessQuery.queryKey });
    const fresh = await queryClient.fetchQuery(accessQuery);
    setChecking(false);
    if (accessKind(fresh) === "none") toast("Not activated yet. We'll switch you on as soon as it's confirmed.");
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
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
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
                One payment unlocks every feature — no limits on lectures, lessons, quizzes or chats.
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
          <h1 className="text-3xl font-extrabold">Activate {profile.onboarded ? agent : "your tutor"}</h1>
          <LaunchPrice launch={price.launch} endsAt={access.offer_ends_at} />
          <div className="rounded-3xl bg-secondary p-4 text-left text-secondary-foreground">
            <p className="font-bold">Payment for {formatNaira(price.amount)} opens here shortly.</p>
            <p className="text-sm">
              Your account{profile.onboarded ? `, ${agent}` : ""} and your{" "}
              {price.launch ? "launch price" : "place"} are saved. Once your payment is confirmed, every
              feature switches on.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="chunky" size="xl" onClick={recheck} disabled={checking}>
              {checking ? "Checking…" : "I've been activated"}
            </Button>
            {!profile.onboarded ? (
              <Button asChild variant="outline" size="xl" className="rounded-2xl border-2 font-bold">
                <Link to="/onboarding">Create my tutor first</Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="xl" className="rounded-2xl border-2 font-bold">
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
          <TesterSeats info={launch} />
        </div>
      ) : null}
    </div>
  );
}
