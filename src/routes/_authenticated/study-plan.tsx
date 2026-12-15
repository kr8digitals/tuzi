import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import { attemptsQuery, coursesQuery, lecturesQuery, profileQuery, quizzesQuery, requireActive } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/study-plan")({
  head: () => ({
    meta: [{ title: `Study plan — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
    await Promise.all([
      queryClient.ensureQueryData(coursesQuery),
      queryClient.ensureQueryData(lecturesQuery),
      queryClient.ensureQueryData(quizzesQuery),
      queryClient.ensureQueryData(attemptsQuery),
    ]);
  },
  component: StudyPlanPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type PlanItem = { id: string; day: string; title: string; detail: string; kind: "review" | "quiz" | "study" | "flashback" };

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function weekKey() {
  const d = new Date();
  const start = new Date(d);
  start.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `tuzi.studyPlan.${start.toISOString().slice(0, 10)}`;
}

function buildPlan(input: {
  courses: { id: string; code: string; title: string }[];
  lectures: { id: string; course_id: string | null; title: string; topic: string | null; created_at: string }[];
  quizzes: { id: string; lecture_id: string | null; title: string }[];
  attempts: { quiz_id: string; score: number; total: number; created_at: string }[];
}) {
  const items: PlanItem[] = [];
  const latestByQuiz = new Map<string, (typeof input.attempts)[number]>();
  for (const a of input.attempts) if (!latestByQuiz.has(a.quiz_id)) latestByQuiz.set(a.quiz_id, a);
  const weakQuizzes = input.quizzes
    .map((q) => ({ q, a: latestByQuiz.get(q.id) }))
    .filter((x) => x.a && x.a.total > 0 && x.a.score / x.a.total < 0.7)
    .slice(0, 5);

  const recentLectures = [...input.lectures].slice(0, 7);
  let dayIndex = 0;
  const nextDay = () => DAYS[dayIndex++ % DAYS.length]!;

  for (const c of input.courses.slice(0, 7)) {
    const lec = recentLectures.find((l) => l.course_id === c.id);
    items.push({
      id: `course-${c.id}-${dayIndex}`,
      day: nextDay(),
      title: `Study ${c.code || c.title}`,
      detail: lec
        ? `Review "${lec.title}" and ask Tuzi to explain any confusing part.`
        : `Spend 30-45 minutes with Tuzi on ${c.title}. Focus on understanding, not memorizing.`,
      kind: "study",
    });
  }

  for (const w of weakQuizzes) {
    items.push({
      id: `weak-${w.q.id}`,
      day: nextDay(),
      title: `Fix weak area: ${w.q.title.replace(/^Quiz:\s*/i, "")}`,
      detail: `Retake this quiz and ask Tuzi to reteach the questions you missed.`,
      kind: "quiz",
    });
  }

  if (items.length === 0) {
    items.push(
      { id: "starter-1", day: "Monday", title: "Record or add a lecture", detail: "Capture your next class or paste notes so Tuzi has material to teach.", kind: "study" },
      { id: "starter-2", day: "Wednesday", title: "Have a tutor session", detail: "Tell Tuzi what confused you and learn it in a conversation.", kind: "review" },
      { id: "starter-3", day: "Friday", title: "Take a quiz", detail: "Test yourself and review every wrong answer.", kind: "quiz" },
    );
  }

  // add one flashback/revision slot
  items.push({
    id: "flashback",
    day: DAYS[Math.min(dayIndex, 6)]!,
    title: "Flashback revision",
    detail: "Ask Tuzi to connect this week's topic to something you learned earlier. Build the link.",
    kind: "flashback",
  });

  return items.slice(0, 10);
}

function StudyPlanPage() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: lectures } = useSuspenseQuery(lecturesQuery);
  const { data: quizzes } = useSuspenseQuery(quizzesQuery);
  const { data: attempts } = useSuspenseQuery(attemptsQuery);
  const key = useMemo(() => weekKey(), []);
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem(key) || "{}") as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const [seed, setSeed] = useState(0);

  const plan = useMemo(
    () => buildPlan({ courses, lectures, quizzes, attempts }),
    // seed is used to force regeneration
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [courses, lectures, quizzes, attempts, seed],
  );

  function toggle(id: string) {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    localStorage.setItem(key, JSON.stringify(next));
  }

  function regenerate() {
    localStorage.removeItem(key);
    setDone({});
    setSeed((s) => s + 1);
  }

  const completed = plan.filter((p) => done[p.id]).length;

  return (
    <AppShell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Weekly study plan</h1>
          <p className="mt-1 text-muted-foreground">
            A simple plan for {profile.preferred_name || "you"}, built from your courses and weak areas.
          </p>
        </div>
        <Button variant="outline" className="rounded-2xl border-2 font-bold" onClick={regenerate}>
          <RefreshCw className="size-4" /> Regenerate
        </Button>
      </div>

      <div className="card-pop mt-6 p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-sun text-sun-foreground">
            <CalendarDays className="size-6" />
          </div>
          <div>
            <p className="font-extrabold">{completed} of {plan.length} done this week</p>
            <p className="text-sm text-muted-foreground">Small consistency beats last-minute panic.</p>
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {plan.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => toggle(item.id)}
            className="card-pop flex w-full items-start gap-4 p-5 text-left"
          >
            <div className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${done[item.id] ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
              {done[item.id] ? <CheckCircle2 className="size-4" /> : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-secondary-foreground">{item.day}</span>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">{item.kind}</span>
              </div>
              <p className={`mt-2 font-bold ${done[item.id] ? "text-muted-foreground line-through" : ""}`}>{item.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
            </div>
          </button>
        ))}
      </div>

      <p className="mt-6 text-sm text-muted-foreground">
        Tip: use <span className="font-bold">Marathon mode</span> in Tutor for hands-free study sessions.
      </p>
    </AppShell>
  );
}
