import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Loader2, Volume2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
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
import {
  voiceForPlan,
  voicesForPlan,
  describeVoicePlanBenefits,
  type PlanId,
} from "@/lib/voices";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [{ title: `Settings — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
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
    upgrade_tips: profile.upgrade_tips,
  });
  const [previewing, setPreviewing] = useState<string | null>(null);
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const planId: PlanId =
    access.plan === "pro" || access.plan === "premium" ? access.plan : "starter";
  const planName = planId === "premium" ? "Premium" : planId === "pro" ? "Pro" : "Starter";
  const availableVoices = voicesForPlan(planId);
  const [byokProvider, setByokProvider] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("tuzi.byok.provider") || "" : "",
  );
  const [byokKey, setByokKey] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("tuzi.byok.key") || "" : "",
  );
  const [studyGoal, setStudyGoal] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("tuzi.custom.goal") || "" : "",
  );
  const [studyFocus, setStudyFocus] = useState(() =>
    typeof window !== "undefined"
      ? localStorage.getItem("tuzi.custom.focus") || "understanding"
      : "understanding",
  );
  const voiceId = voiceForPlan((profile as { agent_voice?: string | null }).agent_voice, planId).id;

  const chooseVoice = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("profiles")
        .update({ agent_voice: id, updated_at: new Date().toISOString() } as never)
        .eq("id", profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileQuery.queryKey });
      toast.success("Voice saved");
    },
    onError: () => toast.error("The voice could not be saved."),
  });

  async function previewVoice(id: string, name: string) {
    previewAudio.current?.pause();
    if (previewing === id) {
      setPreviewing(null);
      return;
    }
    setPreviewing(id);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({
          text: `Hi ${profile.preferred_name || "there"}, I'm ${form.agent_name || brand.defaultAgentName}. This is the ${name} voice. Shall we study?`,
          voiceId: id,
        }),
      });
      if (!response.ok) throw new Error("preview failed");
      const audio = new Audio(URL.createObjectURL(await response.blob()));
      previewAudio.current = audio;
      audio.onended = () => setPreviewing(null);
      audio.onerror = () => setPreviewing(null);
      await audio.play();
    } catch {
      setPreviewing(null);
      toast.error("That voice could not be played. Please try again.");
    }
  }
  const set = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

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
      for (const table of [
        "chat_messages",
        "quiz_attempts",
        "quizzes",
        "lectures",
        "courses",
      ] as const) {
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

  const exportMine = useMutation({
    mutationFn: async () => {
      const [courses, lectures, quizzes, attempts, messages] = await Promise.all([
        supabase.from("courses").select("*").order("created_at"),
        supabase.from("lectures").select("*").order("created_at"),
        supabase.from("quizzes").select("*").order("created_at"),
        supabase.from("quiz_attempts").select("*").order("created_at"),
        supabase.from("chat_messages").select("*").order("created_at"),
      ]);
      const payload = {
        exported_at: new Date().toISOString(),
        profile,
        courses: courses.data ?? [],
        lectures: lectures.data ?? [],
        quizzes: quizzes.data ?? [],
        quiz_attempts: attempts.data ?? [],
        chat_messages: messages.data ?? [],
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tuzi-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: () => toast.error("Your data could not be exported."),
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
            <Input
              id="agent_name"
              value={form.agent_name}
              onChange={(e) => set("agent_name", e.target.value)}
              className="h-11 rounded-2xl border-2"
            />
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
                    form.agent_tone === value
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Voice</p>
                <p className="text-xs text-muted-foreground">
                  {describeVoicePlanBenefits(planId)}. Pick the voice you want{" "}
                  {form.agent_name || "Tuzi"} to use.
                </p>
              </div>
              <p className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
                {planName}
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {availableVoices.map((v) => {
                const selected = voiceId === v.id;
                return (
                  <div
                    key={v.id}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border-2 p-2",
                      selected ? "border-primary bg-secondary" : "border-border",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-label={`Use the ${v.name} voice`}
                      disabled={chooseVoice.isPending}
                      onClick={() => chooseVoice.mutate(v.id)}
                      className="min-w-0 rounded-xl px-2 py-1 text-left"
                    >
                      <p className="font-bold">{v.name}</p>
                      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {v.gender === "neutral"
                          ? "Default"
                          : `${v.gender}${v.accent !== "neutral" ? ` · ${v.accent}` : ""}`}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">{v.description}</p>
                    </button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="shrink-0 rounded-xl"
                      aria-label={`Listen to the ${v.name} voice`}
                      onClick={() => void previewVoice(v.id, v.name)}
                    >
                      {previewing === v.id ? <Loader2 className="animate-spin" /> : <Volume2 />}
                    </Button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Your voice choice is saved to your account and follows you on every device.
            </p>
          </div>
        </section>

        <section className="card-pop space-y-4 p-5">
          <h2 className="text-xl font-bold">About you</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  className="h-11 rounded-2xl border-2"
                />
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

      <section className="card-pop mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-5">
        <div className="min-w-0">
          <Label htmlFor="upgrade-tips" className="text-base font-bold">
            Study upgrade tips
          </Label>
          <p className="text-sm text-muted-foreground">
            Let {profile.agent_name || "your tutor"} occasionally suggest a higher plan when it
            would genuinely help.
          </p>
        </div>
        <Switch
          id="upgrade-tips"
          checked={form.upgrade_tips}
          onCheckedChange={(checked) => {
            setForm((prev) => ({ ...prev, upgrade_tips: checked }));
            void supabase
              .from("profiles")
              .update({ upgrade_tips: checked, updated_at: new Date().toISOString() })
              .eq("id", profile.id)
              .then(({ error }) => {
                if (error) toast.error("Could not save preference.");
                else void queryClient.invalidateQueries({ queryKey: profileQuery.queryKey });
              });
          }}
        />
      </section>

      <section className="card-pop mt-4 space-y-4 p-5">
        <h2 className="text-xl font-bold">Privacy</h2>
        <p className="text-muted-foreground">
          Your lectures, lessons and chats are private to you. Lecture audio is not kept after it
          has been written up.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            className="rounded-2xl border-2 font-bold"
            onClick={() => exportMine.mutate()}
            disabled={exportMine.isPending}
          >
            {exportMine.isPending ? "Exporting…" : "Export my data"}
          </Button>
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
        <div className="flex flex-wrap gap-4 text-sm font-bold">
          <Link to="/terms" className="text-primary hover:underline">
            Terms of Service
          </Link>
          <Link to="/privacy" className="text-primary hover:underline">
            Privacy Policy
          </Link>
        </div>
      </section>

      <section className="card-pop mt-6 space-y-4 p-5">
        <h2 className="text-xl font-bold">Advanced tutor customisation</h2>
        <p className="text-sm text-muted-foreground">Shape how Tuzi teaches you. These preferences are saved on this device now.</p>
        <div className="space-y-1.5">
          <Label htmlFor="study-goal">Study goal</Label>
          <Input
            id="study-goal"
            value={studyGoal}
            onChange={(e) => {
              setStudyGoal(e.target.value);
              localStorage.setItem("tuzi.custom.goal", e.target.value);
            }}
            placeholder="e.g. Pass PHY 101, understand calculus, prepare for finals"
            className="h-11 rounded-2xl border-2"
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Teaching focus</p>
          <div className="flex flex-wrap gap-2">
            {([
              ["understanding", "Understand deeply"],
              ["exam", "Exam prep"],
              ["speed", "Fast revision"],
              ["simple", "Explain simply"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={studyFocus === value}
                onClick={() => {
                  setStudyFocus(value);
                  localStorage.setItem("tuzi.custom.focus", value);
                }}
                className={cn(
                  "rounded-2xl border-2 px-4 py-2 font-bold",
                  studyFocus === value ? "border-primary bg-secondary text-secondary-foreground" : "border-border",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card-pop mt-6 space-y-4 p-5">
        <h2 className="text-xl font-bold">Bring your own AI brain</h2>
        <p className="text-sm text-muted-foreground">
          Premium feature setup. Save your preferred provider/model here. For production, Lovable should store keys securely server-side and route requests through a protected proxy (never expose keys in the browser).
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="byok-provider">Provider / model</Label>
            <Input
              id="byok-provider"
              value={byokProvider}
              onChange={(e) => {
                setByokProvider(e.target.value);
                localStorage.setItem("tuzi.byok.provider", e.target.value);
              }}
              placeholder="e.g. OpenAI GPT-4o, Gemini, Claude"
              className="h-11 rounded-2xl border-2"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="byok-key">API key (local draft)</Label>
            <Input
              id="byok-key"
              type="password"
              value={byokKey}
              onChange={(e) => {
                setByokKey(e.target.value);
                localStorage.setItem("tuzi.byok.key", e.target.value);
              }}
              placeholder="Paste key (stored locally for now)"
              className="h-11 rounded-2xl border-2"
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Security note: local browser storage is not secure enough for production API keys. Lovable must move this to encrypted server-side storage.</p>
      </section>

      <section className="card-pop mt-6 space-y-4 p-5">
        <h2 className="text-xl font-bold">More</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link to="/study-plan" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Weekly study plan</Link>
          <Link to="/offline" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Offline lessons</Link>
          <Link to="/analytics" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Progress analytics</Link>
          <Link to="/support" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Priority support</Link>
          <Link to="/study-files" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Study files</Link>
          <Link to="/import" className="rounded-2xl border-2 border-border p-4 font-bold hover:border-primary">Import tutorial (link/YouTube)</Link>
        </div>
      </section>

      <Button variant="ghost" className="mt-6 rounded-2xl font-bold" onClick={() => void signOut()}>
        Sign out
      </Button>
    </AppShell>
  );
}
