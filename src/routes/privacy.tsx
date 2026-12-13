import { Link, createFileRoute } from "@tanstack/react-router";

import { brand } from "@/lib/brand";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: `Privacy Policy — ${brand.name}` },
      { name: "description", content: `Privacy Policy for ${brand.name}.` },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 md:px-8">
        <Link to="/" className="font-display text-2xl font-extrabold">
          {brand.name}
        </Link>
        <Link to="/terms" className="text-sm font-bold text-primary">
          Terms of Service
        </Link>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-16 md:px-8">
        <h1 className="text-4xl font-extrabold">Privacy Policy</h1>
        <p className="mt-2 text-muted-foreground">Last updated: 12 December 2026</p>

        <div className="mt-8 space-y-6 text-foreground/90">
          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">1. Who we are</h2>
            <p className="mt-2 text-muted-foreground">
              {brand.name} provides an AI study assistant for students. This policy explains how we
              handle personal data when you use the service.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">2. Data we collect</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
              <li>Account data: email address and sign-in information.</li>
              <li>
                Profile data: name, institution, faculty, department, programme, level, semester,
                and tutor preferences.
              </li>
              <li>
                Study data: courses, lecture transcripts/notes you provide, generated
                lessons/summaries/quizzes, quiz attempts, and tutor chat messages.
              </li>
              <li>
                Payment data: plan, payment references, status, and related transaction records
                handled with our payment provider.
              </li>
              <li>
                Technical data needed to operate the service, secure accounts, and troubleshoot
                issues.
              </li>
            </ul>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">3. How we use data</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
              <li>To create and operate your account and tutor.</li>
              <li>To transcribe lectures, generate study materials, and provide tutoring.</li>
              <li>To process payments and manage subscriptions/access.</li>
              <li>To improve reliability, safety, and support.</li>
              <li>To communicate important service updates where permitted.</li>
            </ul>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">4. Recording and audio</h2>
            <p className="mt-2 text-muted-foreground">
              When you record a lecture, you confirm you have the required permission/consent. Audio
              recordings are used to produce transcripts and study materials. As described in the
              product, lecture audio is not kept after it has been written up unless a feature
              explicitly states otherwise.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">5. NDPA and lawful basis</h2>
            <p className="mt-2 text-muted-foreground">
              Where the Nigeria Data Protection Act (NDPA) applies, we process personal data in line
              with applicable lawful bases, including performance of a contract (providing the
              service you request), legitimate interests (security and service improvement), legal
              obligations, and consent where required.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">6. Sharing and processors</h2>
            <p className="mt-2 text-muted-foreground">
              We may use trusted service providers to operate {brand.name} (for example hosting,
              authentication, AI processing, and payments). They process data on our instructions
              and only as needed to provide the service. We do not sell personal data.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">7. Shared learning network</h2>
            <p className="mt-2 text-muted-foreground">
              If you choose to share content to the Mother Agent network, shared materials may be
              made available to eligible students for learning. Shared content should be anonymised
              where appropriate and is subject to moderation. Unless otherwise stated, shared
              content is retained for up to 12 months.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">8. Your rights and choices</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
              <li>You can access and update key profile information in settings.</li>
              <li>You can export your study data from settings (where available).</li>
              <li>You can delete your study data from settings.</li>
              <li>
                You may request account/data deletion support through official support channels.
              </li>
            </ul>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">9. Security</h2>
            <p className="mt-2 text-muted-foreground">
              We take reasonable technical and organisational measures to protect data. No system is
              perfectly secure, so you should also protect your account credentials.
            </p>
          </section>

          <section className="card-pop p-6">
            <h2 className="text-xl font-bold">10. Contact</h2>
            <p className="mt-2 text-muted-foreground">
              For privacy questions or requests, contact the {brand.name} team through the official
              support channel.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
