import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";
import { UUID_RE, profileQuery, quizQuery, requireOnboarded } from "@/lib/data";
import { gradeQuiz } from "@/lib/study";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/quiz/$quizId")({
  head: () => ({ meta: [{ title: `Quiz — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient }, params }) => {
    if (!UUID_RE.test(params.quizId)) throw notFound();
    await requireOnboarded(queryClient);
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
  const question = quiz.questions[index];
  const picked = answers[index] ?? null;
  const agent = profile.agent_name || brand.defaultAgentName;

  const save = useMutation({
    mutationFn: async (result: ReturnType<typeof gradeQuiz>) => {
      const attempt = await supabase
        .from("quiz_attempts")
        .insert({ quiz_id: quizId, answers, score: result.score, total: result.total });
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

  function next() {
    if (index + 1 < quiz.questions.length) {
      setIndex(index + 1);
      return;
    }
    const result = gradeQuiz(quiz.questions, answers);
    setFinished(result);
    save.mutate(result);
  }

  function restart() {
    setIndex(0);
    setAnswers([]);
    setFinished(null);
  }

  if (finished) {
    const great = finished.score / Math.max(1, finished.total) >= 0.6;
    return (
      <AppShell>
        <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
          <Mascot color={profile.agent_avatar} mood={great ? "cheer" : "happy"} className="size-28" />
          <h1 className="text-4xl font-extrabold">
            {finished.score} out of {finished.total}
          </h1>
          <p className="max-w-sm text-muted-foreground">
            {great
              ? `Brilliant work! ${agent} is proud of you.`
              : `Good effort. Go over the lesson again and ${agent} will help with the tricky parts.`}
          </p>
          <p className="rounded-full bg-sun px-4 py-1.5 font-bold text-sun-foreground">+{finished.xp} points</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Button variant="chunky" size="xl" onClick={restart}>
              Try again
            </Button>
            {quiz.lecture_id ? (
              <Button asChild variant="outline" size="xl" className="rounded-2xl border-2 font-bold">
                <Link to="/lecture/$lectureId" params={{ lectureId: quiz.lecture_id }}>
                  Back to the lesson
                </Link>
              </Button>
            ) : null}
          </div>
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
      <p className="text-sm font-bold text-primary">{quiz.title}</p>
      <div className="mt-2 flex items-center gap-3">
        <Progress value={((index + (answered ? 1 : 0)) / quiz.questions.length) * 100} className="h-3" />
        <span className="shrink-0 text-sm font-bold text-muted-foreground">
          {index + 1} / {quiz.questions.length}
        </span>
      </div>

      <h1 className="mt-6 text-2xl font-extrabold md:text-3xl">{question.question}</h1>
      <div className="mt-5 grid gap-3">
        {question.options.map((option, i) => {
          const isAnswer = i === question.answer_index;
          return (
            <button
              key={option}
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
              {answered && picked === i && !isAnswer ? <X className="size-5 text-destructive" /> : null}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="mt-5 flex items-start gap-3" role="status">
          <Mascot color={profile.agent_avatar} mood={correct ? "cheer" : "oops"} className="size-14" />
          <div className="min-w-0 flex-1 rounded-3xl rounded-tl-md bg-muted p-4">
            <p className="font-bold">{correct ? "Correct!" : "Not quite."}</p>
            <p className="text-muted-foreground">{question.explanation}</p>
          </div>
        </div>
      ) : null}

      <Button variant="chunky" size="xl" className="mt-6" disabled={!answered} onClick={next}>
        {index + 1 < quiz.questions.length ? "Next question" : "See my score"}
      </Button>
    </AppShell>
  );
}
