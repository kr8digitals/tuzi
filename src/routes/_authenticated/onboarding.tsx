import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Mic, Square, Volume2 } from "lucide-react";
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
import { interpretOnboardingReply } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import { profileQuery } from "@/lib/data";
import { parseCourses } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [{ title: `Meet your tutor — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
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
  {
    key: "faculty",
    label: "Faculty",
    ask: () => "Which faculty are you in?",
    placeholder: "e.g. Engineering",
  },
  {
    key: "department",
    label: "Department",
    ask: () => "And your department?",
    placeholder: "e.g. Mechanical Engineering",
  },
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
    choices: [
      "100 Level",
      "200 Level",
      "300 Level",
      "400 Level",
      "500 Level",
      "600 Level",
      "Postgraduate",
    ].map((v) => ({ value: v, label: v })),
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
    ask: () =>
      "Now the fun part. I'm yours, so you get to name me! What would you like to call me?",
    placeholder: `e.g. ${brand.defaultAgentName}`,
  },
  {
    key: "agent_avatar",
    label: "Tutor's look",
    ask: (a) => `${a.agent_name} it is! Pick a look for me.`,
    avatar: true,
  },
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

type ProfileShape = {
  id: string;
  preferred_name: string;
  full_name: string;
  institution: string;
  faculty: string;
  department: string;
  program: string;
  level: string;
  semester: string;
  agent_name: string;
  agent_avatar: string;
  agent_tone: string;
  onboarding_step: number;
  onboarding_courses: string;
};

function answersFromProfile(profile: ProfileShape): Answers {
  return {
    preferred_name: profile.preferred_name || "",
    institution: profile.institution || "",
    faculty: profile.faculty || "",
    department: profile.department || "",
    program: profile.program || "",
    level: profile.level || "",
    semester: profile.semester || "",
    courses: profile.onboarding_courses || "",
    agent_name: profile.agent_name || "",
    agent_avatar: profile.agent_avatar || "violet",
    agent_tone: profile.agent_tone || "encouraging",
  };
}

type ExtraMessage = { role: "assistant" | "user"; text: string; atStep: number };

function speakBrowser(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

function Onboarding() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const interpretFn = useServerFn(interpretOnboardingReply);
  const [answers, setAnswers] = useState<Answers>(() => answersFromProfile(profile));
  const [index, setIndex] = useState(() => {
    const step = typeof profile.onboarding_step === "number" ? profile.onboarding_step : 0;
    return Math.min(Math.max(step, 0), STEPS.length);
  });
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [extra, setExtra] = useState<ExtraMessage[]>([]);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const spokenStepRef = useRef<number | null>(null);
  const step = STEPS[index];
  const reviewing = !step;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [index, extra.length]);

  // Auto-speak the current question (voice-first onboarding).
  useEffect(() => {
    if (!step || !voiceEnabled) return;
    if (spokenStepRef.current === index) return;
    spokenStepRef.current = index;
    const t = window.setTimeout(() => {
      speakBrowser(step.ask(answers));
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, voiceEnabled]);

  async function persistProgress(nextAnswers: Answers, nextIndex: number) {
    const payload = {
      preferred_name: nextAnswers.preferred_name.trim(),
      full_name: profile.full_name || nextAnswers.preferred_name.trim(),
      institution: nextAnswers.institution.trim(),
      faculty: nextAnswers.faculty.trim(),
      department: nextAnswers.department.trim(),
      program: nextAnswers.program.trim(),
      level: nextAnswers.level,
      semester: nextAnswers.semester,
      agent_name: nextAnswers.agent_name.trim(),
      agent_avatar: nextAnswers.agent_avatar,
      agent_tone: nextAnswers.agent_tone,
      study_style: nextAnswers.agent_tone,
      onboarding_courses: nextAnswers.courses,
      onboarding_step: nextIndex,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("profiles").update(payload).eq("id", profile.id);
    if (error) console.error("onboarding progress save failed", error);
  }

  function commitAnswer(value: string) {
    if (!step) return;
    const clean = value.trim();
    if (!clean) return;
    const nextAnswers = { ...answers, [step.key]: clean };
    const nextIndex = index + 1;
    setAnswers(nextAnswers);
    setDraft("");
    setIndex(nextIndex);
    void persistProgress(nextAnswers, nextIndex);
  }

  async function handleUtterance(raw: string, fromVoice: boolean) {
    if (!step) return;
    const text = raw.trim();
    if (!text) return;

    // Choice/avatar steps are deterministic.
    if (step.choices || step.avatar) {
      commitAnswer(text);
      return;
    }

    // Always interpret voice answers and the name step (so "activate my agent first" is not saved as a name).
    // For other typed answers, accept directly for speed unless they look off-track.
    const shouldInterpret =
      fromVoice ||
      step.key === "preferred_name" ||
      /activate|payment|pay\b|pricing|sign in|log in/i.test(text);

    if (!shouldInterpret) {
      commitAnswer(text);
      return;
    }

    setThinking(true);
    if (fromVoice) {
      setExtra((prev) => [...prev, { role: "user", text, atStep: index }]);
    }
    try {
      const result = await interpretFn({
        data: {
          stepKey: step.key,
          question: step.ask(answers),
          utterance: text,
          agentName: answers.agent_name || "Tuzi",
          studentName: answers.preferred_name || "",
        },
      });
      if (result.kind === "activate") {
        const reply = result.reply || "No problem — let's get you activated first.";
        setExtra((prev) => [...prev, { role: "assistant", text: reply, atStep: index }]);
        if (voiceEnabled) speakBrowser(reply);
        setTimeout(() => void navigate({ to: "/activate" }), 900);
        return;
      }
      if (result.kind === "answer" && result.value) {
        // Remove the transient voice user bubble if we interpreted it; the committed answer will show.
        if (fromVoice) {
          setExtra((prev) =>
            prev.filter((m) => !(m.atStep === index && m.role === "user" && m.text === text)),
          );
        }
        commitAnswer(result.value);
        return;
      }
      const reply =
        result.reply ||
        (step.key === "preferred_name"
          ? "I didn't catch that as a name. What should I call you?"
          : "I want to make sure I got that right. Could you answer that question for me?");
      setExtra((prev) => [...prev, { role: "assistant", text: reply, atStep: index }]);
      if (voiceEnabled) speakBrowser(reply);
    } catch {
      // If interpretation fails, fall back to accepting the utterance for non-name steps.
      if (step.key !== "preferred_name") {
        if (fromVoice) {
          setExtra((prev) =>
            prev.filter((m) => !(m.atStep === index && m.role === "user" && m.text === text)),
          );
        }
        commitAnswer(text);
      } else {
        const reply = "I didn't quite catch that. What should I call you?";
        setExtra((prev) => [...prev, { role: "assistant", text: reply, atStep: index }]);
        if (voiceEnabled) speakBrowser(reply);
      }
    } finally {
      setThinking(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = draft;
    setDraft("");
    void handleUtterance(value, false);
  }

  function startVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    type SpeechRecognitionResultLike = { 0?: { transcript?: string } };
    type SpeechRecognitionEventLike = { results?: ArrayLike<SpeechRecognitionResultLike> };
    type SpeechRecognitionLike = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((event: SpeechRecognitionEventLike) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      toast.error("Voice input is not available in this browser. You can type your answer below.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: SpeechRecognitionEventLike) => {
      const text = event.results?.[0]?.[0]?.transcript;
      if (typeof text === "string" && text.trim()) {
        void handleUtterance(text, true);
      }
    };
    rec.onerror = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      toast.error("Could not start voice input. You can type your answer below.");
    }
  }

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel?.();
    };
  }, []);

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
          onboarding_courses: answers.courses,
          onboarding_step: STEPS.length,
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
        <Mascot
          color={answers.agent_avatar}
          mood={reviewing ? "cheer" : "happy"}
          className="size-12"
        />
        <div>
          <p className="font-display text-xl font-extrabold">
            {answers.agent_name || "Your tutor"}
          </p>
          <p className="text-sm text-muted-foreground">
            {reviewing
              ? "All set — just check the details"
              : `Question ${index + 1} of ${STEPS.length}`}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            className="text-sm font-bold text-muted-foreground hover:text-foreground"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) window.speechSynthesis?.cancel?.();
              else if (step) speakBrowser(step.ask(answers));
            }}
          >
            {voiceEnabled ? "Voice on" : "Voice off"}
          </button>
          <Link to="/activate" className="text-sm font-bold text-primary">
            Activate first
          </Link>
        </div>
      </header>

      <div className="flex-1 space-y-4 pb-6">
        {STEPS.slice(0, index + 1).map((s, i) => (
          <div key={s.key} className="space-y-4">
            <Message from="assistant">
              <MessageContent>
                <div className="flex items-start justify-between gap-3">
                  <span>{s.ask(answers)}</span>
                  {i === index && !reviewing ? (
                    <button
                      type="button"
                      aria-label="Read question aloud"
                      className="shrink-0 rounded-full p-1 text-muted-foreground hover:text-primary"
                      onClick={() => speakBrowser(s.ask(answers))}
                    >
                      <Volume2 className="size-4" />
                    </button>
                  ) : null}
                </div>
              </MessageContent>
            </Message>
            {extra
              .filter((m) => m.atStep === i)
              .map((m, idx) => (
                <Message key={`${s.key}-${m.role}-${idx}`} from={m.role}>
                  <MessageContent className="whitespace-pre-wrap">{m.text}</MessageContent>
                </Message>
              ))}
            {i < index ? (
              <Message from="user">
                <MessageContent className="whitespace-pre-wrap">
                  {display(s, answers[s.key])}
                </MessageContent>
              </Message>
            ) : null}
          </div>
        ))}

        {thinking ? (
          <Message from="assistant">
            <MessageContent>One sec…</MessageContent>
          </Message>
        ) : null}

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
                  {parseCourses(answers.courses).length} course(s) will be added. You can change
                  them later.
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                {answers.level} · {answers.semester} ·{" "}
                {answers.agent_tone === "formal"
                  ? "Straight to the point"
                  : "Friendly and encouraging"}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="chunky" size="xl" onClick={finish} disabled={saving}>
                  {saving ? "Saving…" : "Looks good — start learning"}
                </Button>
                <Button
                  variant="ghost"
                  className="h-12 rounded-2xl font-bold"
                  onClick={() => {
                    setAnswers(EMPTY);
                    setDraft("");
                    setIndex(0);
                    setExtra([]);
                    spokenStepRef.current = null;
                    void persistProgress(EMPTY, 0);
                  }}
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
                  onClick={() => commitAnswer(color)}
                  aria-label={`Choose the ${color} look`}
                  className="card-pop p-3 transition-transform hover:-translate-y-0.5"
                >
                  <Mascot color={color} className="size-16" />
                </button>
              ))}
            </div>
          ) : step.choices ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {step.choices.map((choice) => (
                  <Button
                    key={choice.value}
                    variant="outline"
                    className="h-11 rounded-2xl border-2 font-bold"
                    onClick={() => commitAnswer(choice.value)}
                  >
                    {choice.label}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={listening ? "destructive" : "secondary"}
                  className="h-10 rounded-2xl font-bold"
                  onClick={startVoice}
                >
                  {listening ? <Square className="mr-2 size-4" /> : <Mic className="mr-2 size-4" />}
                  {listening ? "Stop" : "Answer by voice"}
                </Button>
                <p className="text-xs text-muted-foreground">Or tap an option.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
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
                <Button
                  type="submit"
                  variant="chunky"
                  size="xl"
                  disabled={!draft.trim() || thinking}
                >
                  {thinking ? "..." : "Send"}
                </Button>
              </form>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={listening ? "destructive" : "secondary"}
                  className="h-10 rounded-2xl font-bold"
                  onClick={startVoice}
                  disabled={thinking}
                >
                  {listening ? <Square className="mr-2 size-4" /> : <Mic className="mr-2 size-4" />}
                  {listening ? "Listening... tap to stop" : "Talk"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {listening
                    ? "I'm listening — speak naturally."
                    : "Voice-first: tap Talk and answer out loud."}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
