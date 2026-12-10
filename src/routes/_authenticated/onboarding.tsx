import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Message, MessageContent } from "@/components/ai-elements/message";
import { AVATARS, Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";
import { profileQuery } from "@/lib/data";
import { parseCourses } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: `Meet your tutor — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context }) => {
    const profile = await context.queryClient.ensureQueryData(profileQuery);
    if (profile.onboarded) throw redirect({ to: "/dashboard" });
  },
  component: Onboarding,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Key =
  | "preferred_name"
  | "institution"
  | "faculty"
  | "department"
  | "program"
  | "level"
  | "semester"
  | "courses"
  | "agent_name"
  | "agent_avatar"
  | "agent_tone";
type Answers = Record<Key, string>;

type Step = {
  key: Key;
  label: string;
  ask: (a: Answers) => string;
  placeholder?: string;
  choices?: { value: string; label: string }[];
  multiline?: boolean;
  avatar?: boolean;
};

const STEPS: Step[] = [
  {
    key: "preferred_name",
    label: "Your name",
    ask: () => "Hi! I'm your new AI tutor. Before we start — what should I call you?",
    placeholder: "e.g. Ada",
  },
  {
    key: "institution",
    label: "University",
    ask: (a) => `Lovely to meet you, ${a.preferred_name}! Which university do you attend?`,
    placeholder: "Your university",
  },
  { key: "faculty", label: "Faculty", ask: () => "Which faculty are you in?", placeholder: "e.g. Engineering" },
  { key: "department", label: "Department", ask: () => "And your department?", placeholder: "e.g. Mechanical Engineering" },
  {
    key: "program",
    label: "Programme",
    ask: () => "What programme are you studying?",
    placeholder: "e.g. B.Eng Mechanical Engineering",
  },
  {
    key: "level",
    label: "Level",
    ask: () => "What level are you in?",
    choices: ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level", "600 Level", "Postgraduate"].map(
      (v) => ({ value: v, label: v }),
    ),
  },
  {
    key: "semester",
    label: "Semester",
    ask: () => "Which semester is it?",
    choices: ["First semester", "Second semester"].map((v) => ({ value: v, label: v })),
  },
  {
    key: "courses",
    label: "Courses",
    ask: () =>
      "Which courses are you taking this semester? List them with their codes, one per line or separated by commas.",
    placeholder: "PHY 101 - Mechanics\nMTH 102 - Calculus",
    multiline: true,
  },
  {
    key: "agent_name",
    label: "Tutor's name",
    ask: () => "Now the fun part. I'm yours, so you get to name me! What would you like to call me?",
    placeholder: `e.g. ${brand.defaultAgentName}`,
  },
  { key: "agent_avatar", label: "Tutor's look", ask: (a) => `${a.agent_name} it is! Pick a look for me.`, avatar: true },
  {
    key: "agent_tone",
    label: "Teaching style",
    ask: () => "Last one: how do you like to be taught?",
    choices: [
      { value: "encouraging", label: "Friendly and encouraging" },
      { value: "formal", label: "Straight to the point" },
    ],
  },
];

const EMPTY: Answers = {
  preferred_name: "",
  institution: "",
  faculty: "",
  department: "",
  program: "",
  level: "",
  semester: "",
  courses: "",
  agent_name: "",
  agent_avatar: "violet",
  agent_tone: "encouraging",
};

function display(step: Step, value: string) {
  if (step.avatar) return `The ${value} one`;
  return step.choices?.find((c) => c.value === value)?.label ?? value;
}

function Onboarding() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Answers>({ ...EMPTY, preferred_name: "" });
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const step = STEPS[index];
  const reviewing = !step;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [index]);

  function answer(value: string) {
    if (!step) return;
    const clean = value.trim();
    if (!clean) return;
    setAnswers((prev) => ({ ...prev, [step.key]: clean }));
    setDraft("");
    setIndex((i) => i + 1);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    answer(draft);
  }

  async function finish() {
    const courses = parseCourses(answers.courses);
    if (!answers.preferred_name.trim() || !answers.agent_name.trim()) {
      toast.error("Please fill in your name and your tutor's name.");
      return;
    }
    setSaving(true);
    try {
      const saved = await supabase
        .from("profiles")
        .update({
          preferred_name: answers.preferred_name.trim(),
          full_name: profile.full_name || answers.preferred_name.trim(),
          institution: answers.institution.trim(),
          faculty: answers.faculty.trim(),
          department: answers.department.trim(),
          program: answers.program.trim(),
          level: answers.level,
          semester: answers.semester,
          agent_name: answers.agent_name.trim(),
          agent_avatar: answers.agent_avatar,
          agent_tone: answers.agent_tone,
          study_style: answers.agent_tone,
          onboarded: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id);
      if (saved.error) throw saved.error;
      if (courses.length > 0) {
        const inserted = await supabase.from("courses").insert(courses);
        if (inserted.error) throw inserted.error;
      }
      await queryClient.invalidateQueries();
      await navigate({ to: "/dashboard", replace: true });
    } catch (error) {
      console.error(error);
      toast.error("We couldn't save your setup. Please try again.");
      setSaving(false);
    }
  }

  const set = (key: Key, value: string) => setAnswers((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4">
      <header className="flex items-center gap-3 py-4">
        <Mascot color={answers.agent_avatar} mood={reviewing ? "cheer" : "happy"} className="size-12" />
        <div>
          <p className="font-display text-xl font-extrabold">{answers.agent_name || "Your tutor"}</p>
          <p className="text-sm text-muted-foreground">
            {reviewing ? "All set — just check the details" : `Question ${index + 1} of ${STEPS.length}`}
          </p>
        </div>
        <Link to="/activate" className="ml-auto text-sm font-bold text-primary">
          Activate first
        </Link>
      </header>

      <div className="flex-1 space-y-4 pb-6">
        {STEPS.slice(0, index + 1).map((s, i) => (
          <div key={s.key} className="space-y-4">
            <Message from="assistant">
              <MessageContent>{s.ask(answers)}</MessageContent>
            </Message>
            {i < index ? (
              <Message from="user">
                <MessageContent className="whitespace-pre-wrap">
                  {display(s, answers[s.key])}
                </MessageContent>
              </Message>
            ) : null}
          </div>
        ))}

        {reviewing ? (
          <>
            <Message from="assistant">
              <MessageContent>
                Here's what I've got. Fix anything I got wrong, then we can start learning!
              </MessageContent>
            </Message>
            <div className="card-pop space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                {STEPS.filter((s) => !s.avatar && !s.multiline && !s.choices).map((s) => (
                  <div key={s.key} className="space-y-1.5">
                    <Label htmlFor={`review-${s.key}`}>{s.label}</Label>
                    <Input
                      id={`review-${s.key}`}
                      value={answers[s.key]}
                      onChange={(e) => set(s.key, e.target.value)}
                      className="rounded-xl border-2"
                    />
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="review-courses">Courses</Label>
                <Textarea
                  id="review-courses"
                  rows={4}
                  value={answers.courses}
                  onChange={(e) => set("courses", e.target.value)}
                  className="rounded-xl border-2"
                />
                <p className="text-sm text-muted-foreground">
                  {parseCourses(answers.courses).length} course(s) will be added. You can change them later.
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                {answers.level} · {answers.semester} ·{" "}
                {answers.agent_tone === "formal" ? "Straight to the point" : "Friendly and encouraging"}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="chunky" size="xl" onClick={finish} disabled={saving}>
                  {saving ? "Saving…" : "Looks good — start learning"}
                </Button>
                <Button
                  variant="ghost"
                  className="h-12 rounded-2xl font-bold"
                  onClick={() => setIndex(0)}
                  disabled={saving}
                >
                  Start over
                </Button>
              </div>
            </div>
          </>
        ) : null}
        <div ref={endRef} />
      </div>

      {step ? (
        <div className="sticky bottom-0 bg-background pt-2 pb-5">
          {step.avatar ? (
            <div className="flex flex-wrap gap-3">
              {AVATARS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => answer(color)}
                  aria-label={`Choose the ${color} look`}
                  className="card-pop p-3 transition-transform hover:-translate-y-0.5"
                >
                  <Mascot color={color} className="size-16" />
                </button>
              ))}
            </div>
          ) : step.choices ? (
            <div className="flex flex-wrap gap-2">
              {step.choices.map((choice) => (
                <Button
                  key={choice.value}
                  variant="outline"
                  className="h-11 rounded-2xl border-2 font-bold"
                  onClick={() => answer(choice.value)}
                >
                  {choice.label}
                </Button>
              ))}
            </div>
          ) : (
            <form onSubmit={submit} className="flex items-end gap-2">
              {step.multiline ? (
                <Textarea
                  key={step.key}
                  autoFocus
                  rows={3}
                  aria-label={step.label}
                  placeholder={step.placeholder}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="rounded-2xl border-2"
                />
              ) : (
                <Input
                  key={step.key}
                  autoFocus
                  aria-label={step.label}
                  placeholder={step.placeholder}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="h-12 rounded-2xl border-2"
                />
              )}
              <Button type="submit" variant="chunky" size="xl" disabled={!draft.trim()}>
                Send
              </Button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
