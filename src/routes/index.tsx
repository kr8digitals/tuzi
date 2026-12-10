import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, Check, Headphones, Mic, Users } from "lucide-react";

import { LaunchPrice, TesterSeats } from "@/components/launch-offer";

import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { offerOpen } from "@/lib/access";
import { benefits, brand, formatNaira, launchSaving, pricing } from "@/lib/brand";
import { launchInfoQuery } from "@/lib/data";

const title = `${brand.name} — ${brand.tagline}`;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: brand.description },
      { property: "og:title", content: title },
      { property: "og:description", content: brand.description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: Mic,
    title: "It sits in class with you",
    body: "Record a lecture and your tutor turns it into clear notes, a summary and a lesson — so nothing said in class is lost.",
  },
  {
    icon: Headphones,
    title: "It teaches you again, your way",
    body: "Ask it to teach from scratch, revise fast or prepare you for exams. It explains with examples until it clicks.",
  },
  {
    icon: BookOpenCheck,
    title: "It checks you really know it",
    body: "Every lecture comes with a practice quiz. Your tutor explains each answer and remembers what you found hard.",
  },
  {
    icon: Users,
    title: "It knows your courses",
    body: "Set it up for your university, department and level. One tutor covers every course you take.",
  },
];

const STEPS = [
  ["Meet your tutor", "Name it, pick its look and tell it what you study."],
  ["Record or add a lecture", "Capture the class, or paste your notes."],
  ["Learn and get quizzed", "Read the lesson, chat about it, then test yourself."],
];

function Landing() {
  const { data: launch } = useQuery(launchInfoQuery);
  const endsAt = launch?.offer_ends_at ?? null;
  const offer = offerOpen(endsAt);
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-8">
        <Link to="/" className="flex items-center gap-2">
          <Mascot className="size-10" />
          <span className="font-display text-2xl font-extrabold">{brand.name}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="rounded-2xl font-bold">
            <Link to="/auth">Sign in</Link>
          </Button>
          <Button asChild variant="chunky">
            <Link to="/auth" search={{ mode: "signup" }}>
              Get started
            </Link>
          </Button>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pt-16">
          <div>
            <a
              href="#pricing"
              className="mb-4 inline-flex rounded-full bg-sun px-3 py-1 text-sm font-bold text-sun-foreground"
            >
              {offer
                ? `Launch offer: first month ${formatNaira(pricing.launchOffer)} instead of ${formatNaira(pricing.monthly)}`
                : "For university students"}
            </a>
            <h1 className="text-5xl leading-[1.02] font-extrabold md:text-7xl">
              Your personal AI tutor, from lecture to exam.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              {brand.name} learns with you in class, then teaches and quizzes you anytime. Never
              fall behind on a lecture again.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="chunky" size="xl">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Create my tutor
                </Link>
              </Button>
              <Button asChild variant="outline" size="xl" className="rounded-2xl border-2 font-bold">
                <a href="#how">See how it works</a>
              </Button>
            </div>
          </div>
          <div className="card-pop relative p-6">
            <div className="flex items-start gap-3">
              <Mascot mood="cheer" className="size-16" />
              <div className="rounded-3xl rounded-tl-md bg-muted px-4 py-3">
                <p className="font-bold">Hi! I'm your tutor.</p>
                <p className="text-muted-foreground">
                  I listened to today's Mechanics class. Ready for a 5-minute recap?
                </p>
              </div>
            </div>
            <div className="mt-4 ml-auto w-fit rounded-3xl rounded-tr-md bg-primary px-4 py-3 font-medium text-primary-foreground">
              Yes — and quiz me after.
            </div>
            <div className="mt-4 flex items-start gap-3">
              <Mascot className="size-10" />
              <div className="rounded-3xl rounded-tl-md bg-muted px-4 py-3">
                <p>
                  Deal. Think of force as a <strong>push that changes motion</strong>. Now, what
                  happens to acceleration if the mass doubles?
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-secondary/60 py-16">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 sm:grid-cols-2 md:px-8">
            {FEATURES.map(({ icon: Icon, title: heading, body }) => (
              <div key={heading} className="card-pop p-6">
                <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Icon className="size-6" />
                </div>
                <h2 className="text-xl font-bold">{heading}</h2>
                <p className="mt-2 text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <h2 className="text-3xl font-extrabold md:text-4xl">Three steps to a better semester</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(([heading, body], i) => (
              <li key={heading} className="card-pop p-6">
                <span className="flex size-10 items-center justify-center rounded-full bg-sun font-display text-lg font-extrabold text-sun-foreground">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-xl font-bold">{heading}</h3>
                <p className="mt-1 text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="pricing" className="mx-auto max-w-3xl scroll-mt-6 px-4 pb-20 md:px-8">
          <div className="card-pop space-y-6 p-6 text-center sm:p-8">
            <div>
              <h2 className="text-3xl font-extrabold md:text-4xl">
                {offer ? "Get in at the launch price" : "Simple student pricing"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-muted-foreground">
                {offer
                  ? `Students who join now pay less than half for their first month. Wait, and it's ${formatNaira(pricing.monthly)} from day one — ${formatNaira(launchSaving.amount)} more.`
                  : "One plan. Everything included. No limits."}
              </p>
            </div>
            <LaunchPrice launch={offer} endsAt={endsAt} />
            <ul className="mx-auto grid max-w-xl gap-3 text-left sm:grid-cols-2">
              {benefits.map((benefit) => (
                <li key={benefit.title} className="flex gap-2">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-4" />
                  </span>
                  <span>
                    <span className="block font-bold">{benefit.title}</span>
                    <span className="block text-sm text-muted-foreground">{benefit.body}</span>
                  </span>
                </li>
              ))}
            </ul>
            <TesterSeats info={launch} />
            <div>
              <Button asChild variant="chunky" size="xl">
                <Link to="/auth" search={{ mode: "signup" }}>
                  {launch && launch.tester_seats_left > 0 ? "Claim a free seat" : "Create my tutor"}
                </Link>
              </Button>
              <p className="mt-3 text-sm text-muted-foreground">
                Create and personalise your tutor first. You only pay when it's ready to teach.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-border py-8 text-center text-sm text-muted-foreground">
        {brand.name} is a study aid. It supports your learning and does not guarantee grades.
      </footer>
    </div>
  );
}
