import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Flame, Mic, Star, Target } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import {
  attemptsQuery,
  coursesQuery,
  lecturesQuery,
  profileQuery,
  quizzesQuery,
  requireActive,
} from "@/lib/data";
import { computeStreak } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [{ title: `Home — ${brand.name}` }, { name: "robots", content: "noindex" }],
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
  component: Dashboard,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function Dashboard() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: lectures } = useSuspenseQuery(lecturesQuery);
  const { data: quizzes } = useSuspenseQuery(quizzesQuery);
  const { data: attempts } = useSuspenseQuery(attemptsQuery);

  const activity = [...attempts, ...lectures].map((row) => new Date(row.created_at));
  const streak = computeStreak(activity);
  const answered = attempts.reduce((sum, a) => sum + a.total, 0);
  const correct = attempts.reduce((sum, a) => sum + a.score, 0);
  const average = answered > 0 ? Math.round((correct / answered) * 100) : null;
  const latest = lectures.find((l) => l.status === "ready");
  const attempted = new Set(attempts.map((a) => a.quiz_id));
  const pendingQuiz = quizzes.find((q) => !attempted.has(q.id));
  const agent = profile.agent_name || brand.defaultAgentName;
  const weakByQuiz = new Map<
    string,
    { id: string; title: string; pct: number; quizId: string; lectureId: string | null }
  >();
  for (const a of attempts) {
    if (weakByQuiz.has(a.quiz_id)) continue;
    const pct = a.total > 0 ? Math.round((a.score / a.total) * 100) : 0;
    if (pct >= 70) continue;
    const quiz = quizzes.find((q) => q.id === a.quiz_id);
    weakByQuiz.set(a.quiz_id, {
      id: a.id,
      title: quiz?.title ?? "Quiz",
      pct,
      quizId: a.quiz_id,
      lectureId: quiz?.lecture_id ?? null,
    });
  }
  const weak = [...weakByQuiz.values()].slice(0, 3);

  return (
    <AppShell>
      <div className="flex items-center gap-4">
        <Mascot color={profile.agent_avatar} mood="cheer" className="size-16" />
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold md:text-4xl">
            {greeting(new Date().getHours())}, {profile.preferred_name}!
          </h1>
          <p className="text-muted-foreground">{agent} is ready to help you study.</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          { icon: Flame, label: "Day streak", value: String(streak) },
          { icon: Star, label: "Points", value: String(profile.xp) },
          { icon: Target, label: "Quiz average", value: average === null ? "—" : `${average}%` },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="card-pop p-4">
            <Icon className="size-5 text-primary" />
            <p className="mt-2 font-display text-3xl font-extrabold">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {latest ? (
        <section className="card-pop mt-6 p-5">
          <p className="text-sm font-bold text-primary">Continue learning</p>
          <h2 className="mt-1 text-xl font-bold">{latest.title}</h2>
          {latest.topic ? <p className="text-muted-foreground">{latest.topic}</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild variant="chunky">
              <Link to="/lecture/$lectureId" params={{ lectureId: latest.id }}>
                Open lesson
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
              <Link to="/tutor">Ask {agent}</Link>
            </Button>
          </div>
        </section>
      ) : (
        <section className="card-pop mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-5">
          <div className="min-w-0">
            <h2 className="text-xl font-bold">Add your first lecture</h2>
            <p className="text-muted-foreground">
              Record a class or paste your notes, and {agent} will turn it into a lesson and a quiz.
            </p>
            <Button asChild variant="chunky" className="mt-4">
              <Link to="/record">
                <Mic /> Add a lecture
              </Link>
            </Button>
          </div>
          <Mascot color={profile.agent_avatar} mood="thinking" className="size-20" />
        </section>
      )}

      {pendingQuiz ? (
        <section className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl bg-sun p-5 text-sun-foreground">
          <div className="min-w-0">
            <p className="font-bold">A quiz is waiting for you</p>
            <p className="truncate">{pendingQuiz.title}</p>
          </div>
          <Button asChild variant="chunky">
            <Link to="/quiz/$quizId" params={{ quizId: pendingQuiz.id }}>
              Start quiz
            </Link>
          </Button>
        </section>
      ) : null}

      {weak.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Needs a little more practice</h2>
          <div className="mt-3 grid gap-3">
            {weak.map((item) => (
              <div
                key={item.id}
                className="card-pop flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="font-bold">{item.title}</p>
                  <p className="text-sm text-muted-foreground">
                    Last score: {item.pct}% — worth another look.
                  </p>
                </div>
                <div className="flex gap-2">
                  {item.lectureId ? (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="rounded-xl border-2 font-bold"
                    >
                      <Link to="/lecture/$lectureId" params={{ lectureId: item.lectureId }}>
                        Review
                      </Link>
                    </Button>
                  ) : null}
                  <Button asChild size="sm" variant="chunky">
                    <Link to="/quiz/$quizId" params={{ quizId: item.quizId }}>
                      Retry quiz
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">My courses</h2>
          <Link to="/library" className="text-sm font-bold text-primary">
            Manage
          </Link>
        </div>
        {courses.length === 0 ? (
          <p className="mt-3 text-muted-foreground">
            No courses yet. Add them in your{" "}
            <Link to="/library" className="font-bold text-primary">
              library
            </Link>
            .
          </p>
        ) : (
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {courses.map((course) => {
              const count = lectures.filter((l) => l.course_id === course.id).length;
              return (
                <Link
                  key={course.id}
                  to="/library"
                  className="card-pop w-44 shrink-0 p-4 transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-sm font-bold text-primary">{course.code || "Course"}</p>
                  <p className="line-clamp-2 font-bold">{course.title}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {count} lecture{count === 1 ? "" : "s"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
