import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { accessQuery, profileQuery, requireActive } from "@/lib/data";
import { brand } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/support")({
  head: () => ({
    meta: [{ title: `Support — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
  },
  component: SupportPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SupportPage() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const priority = access.plan === "premium" || access.is_admin;

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold">Support</h1>
      <p className="mt-1 text-muted-foreground">
        Need help? We’re here. {priority ? "You have priority support." : "We’ll get back to you as quickly as possible."}
      </p>

      {priority ? (
        <div className="card-pop mt-6 border-primary bg-secondary p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="size-6 text-primary" />
            <div>
              <p className="font-extrabold">Priority support active</p>
              <p className="text-sm text-muted-foreground">Premium/Admin accounts get faster response handling.</p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <a className="card-pop block p-6" href="https://wa.me/2348125687509" target="_blank" rel="noreferrer noopener">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <MessageCircle className="size-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold">WhatsApp</h2>
          <p className="mt-2 text-muted-foreground">Chat with the Tuzi team on WhatsApp.</p>
          <p className="mt-3 font-bold text-primary">+234 812 568 7509</p>
        </a>

        <a className="card-pop block p-6" href={`mailto:hello@tuziapp.com?subject=${encodeURIComponent(`Tuzi support (${profile.preferred_name || "student"})`)}`}>
          <div className="flex size-12 items-center justify-center rounded-2xl bg-sun text-sun-foreground">
            <Mail className="size-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold">Email</h2>
          <p className="mt-2 text-muted-foreground">Send us details and we’ll help you sort it out.</p>
          <p className="mt-3 font-bold text-primary">hello@tuziapp.com</p>
        </a>
      </div>

      <div className="card-pop mt-6 p-6">
        <h2 className="text-xl font-bold">Common help</h2>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          <li>• Can’t record? Allow microphone access in your browser.</li>
          <li>• Payment confirmed but not active? Use “I’ve been activated” on the Activate page.</li>
          <li>• Lesson failed? Open the lecture and tap “Make my lesson”.</li>
          <li>• Need to change plan/voice? Go to Settings.</li>
        </ul>
      </div>
    </AppShell>
  );
}
