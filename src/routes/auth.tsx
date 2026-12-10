import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { GoogleButton } from "@/components/google-button";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";

type Mode = "signin" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: "signup" } =>
    s["mode"] === "signup" ? { mode: "signup" } : {},
  head: () => ({
    meta: [
      { title: `Sign in — ${brand.name}` },
      { name: "description", content: `Sign in or create your ${brand.name} account.` },
      { property: "og:title", content: `Sign in — ${brand.name}` },
      { property: "og:description", content: `Sign in or create your ${brand.name} account.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(search.mode === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await navigate({ to: "/dashboard", replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) await navigate({ to: "/dashboard", replace: true });
        else setNotice(`We sent a confirmation link to ${email}. Open it to finish creating your account.`);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice(`If ${email} has an account, a link to set a new password is on its way.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.redirected) return;
    setBusy(false);
    if (result.error) {
      toast.error("Google sign-in didn't finish. Please try again.");
      return;
    }
    await navigate({ to: "/dashboard", replace: true });
  }

  const heading =
    mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your tutor" : "Reset your password";

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <Mascot className="size-12" />
          <span className="font-display text-3xl font-extrabold">{brand.name}</span>
        </Link>
        <div className="card-pop p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold">{heading}</h1>
          <p className="mt-1 text-muted-foreground">
            {mode === "forgot"
              ? "Enter your email and we'll send you a link."
              : "Your tutor is ready when you are."}
          </p>

          {notice ? (
            <p role="status" className="mt-5 rounded-2xl bg-secondary p-4 font-medium text-secondary-foreground">
              {notice}
            </p>
          ) : null}

          {mode !== "forgot" ? (
            <>
              <div className="mt-6">
                <GoogleButton onClick={google} disabled={busy} />
              </div>
              <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground">
                <span className="h-0.5 flex-1 bg-border" />
                or
                <span className="h-0.5 flex-1 bg-border" />
              </div>
            </>
          ) : (
            <div className="mt-6" />
          )}

          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 rounded-2xl border-2"
              />
            </div>
            {mode !== "forgot" ? (
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 rounded-2xl border-2"
                />
              </div>
            ) : null}
            <Button type="submit" variant="chunky" size="xl" className="w-full" disabled={busy}>
              {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
            </Button>
          </form>

          <div className="mt-5 flex flex-col items-center gap-2 text-sm">
            {mode === "signin" ? (
              <>
                <button type="button" className="font-bold text-primary" onClick={() => setMode("forgot")}>
                  Forgot your password?
                </button>
                <button type="button" className="text-muted-foreground" onClick={() => setMode("signup")}>
                  New here? <span className="font-bold text-primary">Create an account</span>
                </button>
              </>
            ) : (
              <button type="button" className="text-muted-foreground" onClick={() => setMode("signin")}>
                Already have an account? <span className="font-bold text-primary">Sign in</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
