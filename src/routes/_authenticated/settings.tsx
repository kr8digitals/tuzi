import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { ConfirmButton } from "@/components/confirm-button";
import { AVATARS, Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTheme } from "@/hooks/use-theme";
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";
import { accessKind } from "@/lib/access";
import { accessQuery, profileQuery, requireOnboarded } from "@/lib/data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: `Settings — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient } }) => {
    await requireOnboarded(queryClient);
    await queryClient.ensureQueryData(accessQuery);
  },
  component: SettingsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const FIELDS = [
  ["preferred_name", "What your tutor calls you"],
  ["institution", "University"],
  ["faculty", "Faculty"],
  ["department", "Department"],
  ["program", "Programme"],
  ["level", "Level"],
  ["semester", "Semester"],
] as const;

function SettingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const kind = accessKind(access);
  const { dark, toggle } = useTheme();
  const [form, setForm] = useState({
    preferred_name: profile.preferred_name,
    institution: profile.institution,
    faculty: profile.faculty,
    department: profile.department,
    program: profile.program,
    level: profile.level,
    semester: profile.semester,
    agent_name: profile.agent_name,
    agent_avatar: profile.agent_avatar,
    agent_tone: profile.agent_tone,
  });
  const set = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ ...form, study_style: form.agent_tone, updated_at: new Date().toISOString() })
        .eq("id", profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileQuery.queryKey });
      toast.success("Saved");
    },
    onError: () => toast.error("Your changes could not be saved."),
  });

  const clearChat = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("chat_messages").delete().eq("user_id", profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Chat history cleared");
    },
    onError: () => toast.error("The chat history could not be cleared."),
  });

  const deleteData = useMutation({
    mutationFn: async () => {
      for (const table of ["chat_messages", "quiz_attempts", "quizzes", "lectures", "courses"] as const) {
        const { error } = await supabase.from(table).delete().eq("user_id", profile.id);
        if (error) throw error;
      }
      const { error } = await supabase.from("profiles").update({ xp: 0 }).eq("id", profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Your study data was deleted");
    },
    onError: () => toast.error("Your study data could not be deleted."),
  });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.preferred_name.trim() || !form.agent_name.trim()) {
      toast.error("Your name and your tutor's name can't be empty.");
      return;
    }
    save.mutate();
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold">Settings</h1>
      <section className="card-pop mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-5">
        <div className="min-w-0">
          <h2 className="text-xl font-bold">Membership</h2>
          <p className="text-muted-foreground">
            {kind === "tester"
              ? "Free tester seat — everything is unlocked."
              : kind === "admin"
                ? "Admin — everything is unlocked."
                : kind === "paid" && access.paid_until
                  ? `Active until ${new Date(access.paid_until).toLocaleDateString("en-NG", { dateStyle: "long" })}.`
                  : "Not activated yet."}
          </p>
        </div>
        <div className="flex gap-2">
          {access.is_admin ? (
            <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
              <Link to="/admin">Admin</Link>
            </Button>
          ) : null}
          {kind === "none" || kind === "paid" ? (
            <Button asChild variant="chunky">
              <Link to="/activate">{kind === "none" ? "Activate" : "View"}</Link>
            </Button>
          ) : null}
        </div>
      </section>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <section className="card-pop space-y-4 p-5">
          <h2 className="text-xl font-bold">Your tutor</h2>
          <div className="space-y-1.5">
            <Label htmlFor="agent_name">Tutor's name</Label>
            <Input id="agent_name" value={form.agent_name} onChange={(e) => set("agent_name", e.target.value)} className="h-11 rounded-2xl border-2" />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Look</p>
            <div className="flex flex-wrap gap-3">
              {AVATARS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`${color} look`}
                  aria-pressed={form.agent_avatar === color}
                  onClick={() => set("agent_avatar", color)}
                  className={cn(
                    "rounded-2xl border-2 p-2",
                    form.agent_avatar === color ? "border-primary bg-secondary" : "border-border",
                  )}
                >
                  <Mascot color={color} className="size-12" />
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Teaching style</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["encouraging", "Friendly and encouraging"],
                  ["formal", "Straight to the point"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.agent_tone === value}
                  onClick={() => set("agent_tone", value)}
                  className={cn(
                    "rounded-2xl border-2 px-4 py-2 font-bold",
                    form.agent_tone === value ? "border-primary bg-secondary text-secondary-foreground" : "border-border",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="card-pop space-y-4 p-5">
          <h2 className="text-xl font-bold">About you</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input id={key} value={form[key]} onChange={(e) => set(key, e.target.value)} className="h-11 rounded-2xl border-2" />
              </div>
            ))}
          </div>
        </section>

        <Button type="submit" variant="chunky" size="xl" disabled={save.isPending}>
          Save changes
        </Button>
      </form>

      <section className="card-pop mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-5">
        <div className="min-w-0">
          <Label htmlFor="dark-mode" className="text-base font-bold">
            Dark mode
          </Label>
          <p className="text-sm text-muted-foreground">Easier on the eyes for late-night study.</p>
        </div>
        <Switch id="dark-mode" checked={dark} onCheckedChange={toggle} />
      </section>

      <section className="card-pop mt-4 space-y-4 p-5">
        <h2 className="text-xl font-bold">Privacy</h2>
        <p className="text-muted-foreground">
          Your lectures, lessons and chats are private to you. Lecture audio is not kept after it has been
          written up.
        </p>
        <div className="flex flex-wrap gap-3">
          <ConfirmButton
            trigger={
              <Button variant="outline" className="rounded-2xl border-2 font-bold">
                Clear chat history
              </Button>
            }
            title="Clear your chat history?"
            description="Every message between you and your tutor will be removed for good."
            confirmLabel="Clear"
            onConfirm={() => clearChat.mutate()}
          />
          <ConfirmButton
            trigger={
              <Button variant="outline" className="rounded-2xl border-2 font-bold text-destructive">
                Delete my study data
              </Button>
            }
            title="Delete all your study data?"
            description="Your courses, lectures, lessons, quizzes, scores and chats will be removed for good. Your account stays."
            confirmLabel="Delete everything"
            onConfirm={() => deleteData.mutate()}
          />
        </div>
      </section>

      <Button variant="ghost" className="mt-6 rounded-2xl font-bold" onClick={() => void signOut()}>
        Sign out
      </Button>
    </AppShell>
  );
}
