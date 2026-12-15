import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BarChart3, BookOpenCheck, Clock, Flame, Target, TrendingUp } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { brand } from "@/lib/brand";
import { attemptsQuery, coursesQuery, lecturesQuery, profileQuery, quizzesQuery, requireActive } from "@/lib/data";
import { computeStreak, formatDuration } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({
    meta: [{ title: `Analytics — ${brand.name}` }, { name: "robots", content: "noindex" }],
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
  component: AnalyticsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function pct(score: number, total: number) {
  if (!total) return 0;
  return Math.round((score / total) * 100);
}

function AnalyticsPage() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: lectures } = useSuspenseQuery(lecturesQuery);
  const { data: quizzes } = useSuspenseQuery(quizzesQuery);
  const { data: attempts } = useSuspenseQuery(attemptsQuery);

  const streak = computeStreak(
    lectures.map((l) => new Date(l.created_at)),
    new Date(),
  );
  const totalSeconds = lectures.reduce((s, l) => s + (l.duration_seconds ?? 0), 0);
  const avg = attempts.length
    ? Math.round(
        attempts.reduce((s, a) => s + pct(a.score, a.total), 0) / attempts.length,
      )
    : 0;

  const quizById = new Map(quizzes.map((q) => [q.id, q]));
  const lectureById = new Map(lectures.map((l) => [l.id, l]));

  // latest attempt per quiz
  const latestByQuiz = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) {
    if (!latestByQuiz.has(a.quiz_id)) latestByQuiz.set(a.quiz_id, a);
  }

  const weak = [...latestByQuiz.values()]
    .map((a) => {
      const quiz = quizById.get(a.quiz_id);
      const lecture = quiz?.lecture_id ? lectureById.get(quiz.lecture_id) : null;
      return { attempt: a, quiz, lecture, percent: pct(a.score, a.total) };
    })
    .filter((x) => x.percent < 70)
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 6);

  const strong = [...latestByQuiz.values()]
    .map((a) => {
      const quiz = quizById.get(a.quiz_id);
      return { attempt: a, quiz, percent: pct(a.score, a.total) };
    })
    .filter((x) => x.percent >= 70)
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 4);

  const byCourse = courses.map((c) => {
    const courseLectures = lectures.filter((l) => l.course_id === c.id);
    const courseQuizIds = new Set(
      quizzes.filter((q) => q.lecture_id && courseLectures.some((l) => l.id === q.lecture_id)).map((q) => q.id),
    );
    const courseAttempts = attempts.filter((a) => courseQuizIds.has(a.quiz_id));
    const courseAvg = courseAttempts.length
      ? Math.round(courseAttempts.reduce((s, a) => s + pct(a.score, a.total), 0) / courseAttempts.length)
      : null;
    return { course: c, lectures: courseLectures.length, attempts: courseAttempts.length, avg: courseAvg };
  });

  const recent = attempts.slice(0, 8).map((a) => {
    const quiz = quizById.get(a.quiz_id);
    return { ...a, quiz, percent: pct(a.score, a.total) };
  });

  return (
    <AppShell>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Progress analytics</h1>
          <p className="mt-1 text-muted-foreground">
            See what’s working, what’s weak, and where to focus next.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Study streak", value: `${streak} day${streak === 1 ? "" : "s"}`, icon: Flame },
          { label: "Lectures captured", value: String(lectures.length), icon: BookOpenCheck },
          { label: "Quiz average", value: attempts.length ? `${avg}%` : "—", icon: Target },
          { label: "Time recorded", value: formatDuration(totalSeconds), icon: Clock },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card-pop p-5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-primary">
                <Icon className="size-5" />
              </div>
              <p className="text-sm font-bold text-muted-foreground">{label}</p>
            </div>
            <p className="mt-3 text-3xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card-pop p-6">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-5 text-primary" />
            <h2 className="text-xl font-bold">Needs attention</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Topics/quizzes where your latest score is below 70%.</p>
          {weak.length === 0 ? (
            <p className="mt-4 text-muted-foreground">No weak spots yet. Take a quiz and Tuzi will track what needs work.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {weak.map((w) => (
                <div key={w.attempt.id} className="rounded-2xl bg-muted p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold">{w.quiz?.title ?? "Quiz"}</p>
                      <p className="text-sm text-muted-foreground">{w.percent}% latest score</p>
                    </div>
                    {w.quiz ? (
                      <Link to="/quiz/$quizId" params={{ quizId: w.quiz.id }} className="text-sm font-bold text-primary">
                        Practice
                      </Link>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card-pop p-6">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-5 text-primary" />
            <h2 className="text-xl font-bold">Recent quiz results</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Your latest attempts.</p>
          {recent.length === 0 ? (
            <p className="mt-4 text-muted-foreground">No quiz attempts yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {recent.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-border px-4 py-3">
                  <div>
                    <p className="font-bold">{a.quiz?.title ?? "Quiz"}</p>
                    <p className="text-sm text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</p>
                  </div>
                  <p className={a.percent >= 70 ? "font-extrabold text-primary" : "font-extrabold text-coral"}>
                    {a.percent}%
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-6 card-pop p-6">
        <h2 className="text-xl font-bold">Performance by course</h2>
        <p className="mt-1 text-sm text-muted-foreground">A quick view of where you’ve been studying.</p>
        {byCourse.length === 0 ? (
          <p className="mt-4 text-muted-foreground">No courses yet.</p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {byCourse.map(({ course, lectures: count, attempts: aCount, avg: cAvg }) => (
              <div key={course.id} className="rounded-2xl bg-muted p-4">
                <p className="font-bold">{course.code || course.title}</p>
                <p className="text-sm text-muted-foreground">{course.title}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  <span className="rounded-full bg-background px-3 py-1 font-medium">{count} lecture{count === 1 ? "" : "s"}</span>
                  <span className="rounded-full bg-background px-3 py-1 font-medium">{aCount} attempt{aCount === 1 ? "" : "s"}</span>
                  <span className="rounded-full bg-background px-3 py-1 font-medium">{cAvg === null ? "No score yet" : `${cAvg}% avg`}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {strong.length > 0 ? (
        <section className="mt-6 card-pop p-6">
          <h2 className="text-xl font-bold">Strong areas</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {strong.map((s) => (
              <span key={s.attempt.id} className="rounded-full bg-secondary px-3 py-1.5 text-sm font-bold text-secondary-foreground">
                {(s.quiz?.title ?? "Quiz").replace(/^Quiz:\s*/i, "")} · {s.percent}%
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </AppShell>
  );
}
