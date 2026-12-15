import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { generateMoreQuizQuestions } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import { UUID_RE, profileQuery, quizQuery, requireActive } from "@/lib/data";
import { gradeQuiz, type SavedAnswer } from "@/lib/study";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/quiz/$quizId")({
  head: () => ({
    meta: [{ title: `Quiz — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient }, params }) => {
    if (!UUID_RE.test(params.quizId)) throw notFound();
    await requireActive(queryClient);
    await queryClient.ensureQueryData(quizQuery(params.quizId));
  },
  component: QuizPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function QuizPage() {
  const { quizId } = Route.useParams();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: quiz } = useSuspenseQuery(quizQuery(quizId));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [finished, setFinished] = useState<ReturnType<typeof gradeQuiz> | null>(null);
  const [sessionSize, setSessionSize] = useState<number | null>(
    quiz.questions.length <= 15 ? quiz.questions.length : null,
  );
  const [order, setOrder] = useState<number[]>(() => quiz.questions.map((_, i) => i));

  const activeQuestions = order
    .slice(0, sessionSize ?? order.length)
    .map((i) => quiz.questions[i]!);
  const question = activeQuestions[index];
  const picked = answers[index] ?? null;
  const agent = profile.agent_name || brand.defaultAgentName;

  const save = useMutation({
    mutationFn: async (result: ReturnType<typeof gradeQuiz>) => {
      // Saved against the question's place in the whole quiz, so missed ones can be found later.
      const saved: SavedAnswer[] = result.results.map((_, i) => ({
        q: order[i] ?? i,
        a: answers[i] ?? null,
      }));
      const attempt = await supabase
        .from("quiz_attempts")
        .insert({ quiz_id: quizId, answers: saved, score: result.score, total: result.total });
      if (attempt.error) throw attempt.error;
      const points = await supabase
        .from("profiles")
        .update({ xp: profile.xp + result.xp })
        .eq("id", profile.id);
      if (points.error) throw points.error;
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => toast.error("Your score could not be saved."),
  });

  const moreFn = useServerFn(generateMoreQuizQuestions);
  const more = useMutation({
    mutationFn: async () => moreFn({ data: { quizId } }),
    onSuccess: (res) => {
      if (res.error) {
        toast.error(res.error);
        return;
      }
      if (res.added === 0) {
        toast("No new unique questions were added this time. Try again for another pass.");
      } else {
        toast.success(`${res.added} more questions added. Total: ${res.total}.`);
      }
      void queryClient.invalidateQueries({ queryKey: ["quizzes", quizId] });
    },
    onError: () => toast.error("Could not generate more questions right now."),
  });

  function next() {
    if (index + 1 < activeQuestions.length) {
      setIndex(index + 1);
      return;
    }
    const result = gradeQuiz(activeQuestions, answers);
    setFinished(result);
    save.mutate(result);
  }

  function startSession(size: number, shuffle: boolean) {
    const indices = quiz.questions.map((_, i) => i);
    const nextOrder = shuffle ? indices.sort(() => Math.random() - 0.5) : indices;
    setOrder(nextOrder);
    setSessionSize(Math.min(size, quiz.questions.length));
    setIndex(0);
    setAnswers([]);
    setFinished(null);
  }

  // A fresh round of only the questions just answered wrongly.
  function practiseMissed(result: ReturnType<typeof gradeQuiz>) {
    const missed = result.results.flatMap((ok, i) => (ok ? [] : [order[i] ?? i]));
    if (missed.length === 0) return;
    setOrder(missed);
    setSessionSize(missed.length);
    setIndex(0);
    setAnswers([]);
    setFinished(null);
  }

  function restart() {
    setIndex(0);
    setAnswers([]);
    setFinished(null);
  }

  if (sessionSize === null) {
    const total = quiz.questions.length;
    const options = [10, 25, 50, 100].filter((n) => n < total);
    return (
      <AppShell>
        <div className="flex min-h-[70vh] flex-col items-center justify-center gap-5 text-center">
          <Mascot color={profile.agent_avatar} mood="cheer" className="size-24" />
          <div>
            <p className="text-sm font-bold text-primary">{quiz.title}</p>
            <h1 className="mt-1 text-3xl font-extrabold">{total} practice questions ready</h1>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              {agent} built a big question bank to cover this lecture from every angle. Pick how
              many you want to tackle now.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {options.map((n) => (
              <Button
                key={n}
                variant="outline"
                size="xl"
                className="rounded-2xl border-2 font-bold"
                onClick={() => startSession(n, true)}
              >
                {n} questions
              </Button>
            ))}
            <Button variant="chunky" size="xl" onClick={() => startSession(total, false)}>
              All {total} questions
            </Button>
          </div>
          <Button
            variant="ghost"
            className="rounded-2xl font-bold"
            disabled={more.isPending}
            onClick={() => more.mutate()}
          >
            {more.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Plus className="mr-2 size-4" />
            )}
            {more.isPending ? "Generating more questions..." : "Generate more questions"}
          </Button>
          <p className="max-w-md text-sm text-muted-foreground">
            Tip: do a smaller set, then come back for more. Tuzi can keep generating more exam-style
            questions from this lecture so you can exhaust every angle.
          </p>
        </div>
      </AppShell>
    );
  }

  if (finished) {
    const great = finished.score / Math.max(1, finished.total) >= 0.6;
    const remaining = quiz.questions.length - (sessionSize ?? quiz.questions.length);
    return (
      <AppShell>
        <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
          <Mascot
            color={profile.agent_avatar}
            mood={great ? "cheer" : "happy"}
            className="size-28"
          />
          <h1 className="text-4xl font-extrabold">
            {finished.score} out of {finished.total}
          </h1>
          <p className="max-w-sm text-muted-foreground">
            {great
              ? `Brilliant work! ${agent} is proud of you.`
              : `Good effort. Go over the lesson again and ${agent} will help with the tricky parts.`}
          </p>
          <p className="rounded-full bg-sun px-4 py-1.5 font-bold text-sun-foreground">
            +{finished.xp} points
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            {finished.score < finished.total ? (
              <Button variant="chunky" size="xl" onClick={() => practiseMissed(finished)}>
                Practise the {finished.total - finished.score} I missed
              </Button>
            ) : null}
            <Button
              variant={finished.score < finished.total ? "outline" : "chunky"}
              size="xl"
              className={finished.score < finished.total ? "rounded-2xl border-2 font-bold" : ""}
              onClick={restart}
            >
              Try again
            </Button>
            {quiz.questions.length > (sessionSize ?? 0) ? (
              <Button
                variant="outline"
                size="xl"
                className="rounded-2xl border-2 font-bold"
                onClick={() => startSession(Math.min(25, quiz.questions.length), true)}
              >
                Practice more questions
              </Button>
            ) : null}
            {quiz.lecture_id ? (
              <Button
                asChild
                variant="outline"
                size="xl"
                className="rounded-2xl border-2 font-bold"
              >
                <Link to="/lecture/$lectureId" params={{ lectureId: quiz.lecture_id }}>
                  Back to the lesson
                </Link>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="xl"
              className="rounded-2xl font-bold"
              disabled={more.isPending}
              onClick={() => more.mutate()}
            >
              {more.isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 size-4" />
              )}
              {more.isPending ? "Generating..." : "Generate more questions"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {remaining > 0
              ? "There are more questions in this bank when you want them."
              : "Want to go deeper? Tuzi can generate another batch from this lecture."}
          </p>
        </div>
      </AppShell>
    );
  }

  if (!question) {
    return (
      <AppShell>
        <p className="text-muted-foreground">This quiz has no questions.</p>
      </AppShell>
    );
  }

  const answered = picked !== null;
  const correct = picked === question.answer_index;

  return (
    <AppShell>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-primary">{quiz.title}</p>
          {quiz.questions.length > activeQuestions.length ? (
            <p className="text-xs text-muted-foreground">
              {quiz.questions.length} questions in this bank · practising {activeQuestions.length}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Progress
          value={((index + (answered ? 1 : 0)) / activeQuestions.length) * 100}
          className="h-3"
        />
        <span className="shrink-0 text-sm font-bold text-muted-foreground">
          {index + 1} / {activeQuestions.length}
        </span>
      </div>

      <h1 className="mt-6 text-2xl font-extrabold md:text-3xl">{question.question}</h1>
      <div className="mt-5 grid gap-3">
        {question.options.map((option, i) => {
          const isAnswer = i === question.answer_index;
          return (
            <button
              key={`${question.question}-${option}-${i}`}
              type="button"
              disabled={answered}
              onClick={() =>
                setAnswers((prev) => {
                  const copy = [...prev];
                  copy[index] = i;
                  return copy;
                })
              }
              className={cn(
                "card-pop grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left text-lg font-bold transition-colors",
                !answered && "hover:border-primary",
                answered && isAnswer && "border-success bg-success/15",
                answered && picked === i && !isAnswer && "border-destructive bg-destructive/10",
              )}
            >
              <span>{option}</span>
              {answered && isAnswer ? <Check className="size-5 text-success" /> : null}
              {answered && picked === i && !isAnswer ? (
                <X className="size-5 text-destructive" />
              ) : null}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="mt-5 flex items-start gap-3" role="status">
          <Mascot
            color={profile.agent_avatar}
            mood={correct ? "cheer" : "oops"}
            className="size-14"
          />
          <div className="min-w-0 flex-1 rounded-3xl rounded-tl-md bg-muted p-4">
            <p className="font-bold">{correct ? "Correct!" : "Not quite."}</p>
            <p className="text-muted-foreground">{question.explanation}</p>
          </div>
        </div>
      ) : null}

      <Button variant="chunky" size="xl" className="mt-6" disabled={!answered} onClick={next}>
        {index + 1 < activeQuestions.length ? "Next question" : "See my score"}
      </Button>
    </AppShell>
  );
}
