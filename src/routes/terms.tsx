import { Link, createFileRoute } from "@tanstack/react-router";

import { brand } from "@/lib/brand";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: `Terms of Service — ${brand.name}` },
      { name: "description", content: `Terms of Service for ${brand.name}.` },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 md:px-8">
        <Link to="/" className="font-display text-2xl font-extrabold">
          {brand.name}
        </Link>
        <Link to="/privacy" className="text-sm font-bold text-primary">
          Privacy Policy
        </Link>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-16 md:px-8">
        <h1 className="text-4xl font-extrabold">Terms of Service</h1>
        <p className="mt-2 text-muted-foreground">Last updated: 12 December 2026</p>

        <div className="mt-8 space-y-6 text-foreground/90">
          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">1. About {brand.name}</h2>
            <p className="mt-2 text-muted-foreground">
              {brand.name} is an AI-powered study aid for university students. It helps you record
              lectures, generate notes, practise with quizzes, and learn through an AI tutor.{" "}
              {brand.name} is a learning support tool and does not guarantee grades, exam outcomes,
              or academic results.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">2. Your account</h2>
            <p className="mt-2 text-muted-foreground">
              You are responsible for keeping your account secure and for activity under your
              account. You must provide accurate information and use {brand.name} for your own
              personal study only. Do not share accounts or use automated systems to abuse the
              service.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">3. Acceptable use</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Use {brand.name} for lawful personal learning and revision.</li>
              <li>Do not upload or share content you do not have the right to use.</li>
              <li>Do not use the service to cheat on live exams, tests, or graded assessments.</li>
              <li>Do not attempt to disrupt, reverse engineer, or misuse the platform.</li>
              <li>Do not upload harmful, abusive, or infringing material.</li>
            </ul>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">4. Lecture recording consent</h2>
            <p className="mt-2 text-muted-foreground">
              You may only record a lecture or class when you have permission to do so and when the
              recording complies with your institution's rules and applicable law. You are
              responsible for obtaining any required consent from lecturers and participants.{" "}
              {brand.name} processes recordings to create study materials for you.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">5. AI-generated content</h2>
            <p className="mt-2 text-muted-foreground">
              Lessons, summaries, quizzes, and tutor responses are AI-generated study aids. They may
              contain mistakes or omissions. Always verify important information against your
              official course materials, lecturer guidance, and trusted academic sources.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">6. Plans, payments, and access</h2>
            <p className="mt-2 text-muted-foreground">
              Paid plans, launch offers, features, and limits are shown in the app and may change as
              described in the product. Payments are processed through our payment provider. Access
              is granted according to the plan you purchased and the status of your account.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">7. Shared content</h2>
            <p className="mt-2 text-muted-foreground">
              If you choose to share study materials to the Mother Agent network, you confirm you
              have the right to share them. Shared materials may be anonymised and used to help
              other eligible students learn. Shared content may be reviewed, removed, or moderated.
              Unless otherwise stated in the product, shared content is retained for up to 12 months
              for learning-network use and moderation.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">8. Termination</h2>
            <p className="mt-2 text-muted-foreground">
              We may suspend or terminate access where necessary to protect the service, users, or
              comply with law. You may stop using {brand.name} at any time.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">9. Contact</h2>
            <p className="mt-2 text-muted-foreground">
              For questions about these terms, contact the {brand.name} team through the official
              support channel.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
