import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { ConfirmButton } from "@/components/confirm-button";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";
import { coursesQuery, lecturesQuery, quizzesQuery, requireOnboarded } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => ({ meta: [{ title: `Library — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient } }) => {
    await requireOnboarded(queryClient);
    await Promise.all([
      queryClient.ensureQueryData(coursesQuery),
      queryClient.ensureQueryData(lecturesQuery),
      queryClient.ensureQueryData(quizzesQuery),
    ]);
  },
  component: Library,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type LectureRow = { id: string; title: string; topic: string; status: string; created_at: string };

function LectureList({ lectures, quizByLecture }: { lectures: LectureRow[]; quizByLecture: Map<string, string> }) {
  if (lectures.length === 0) {
    return <p className="px-1 py-2 text-sm text-muted-foreground">No lectures yet.</p>;
  }
  return (
    <ul className="divide-y-2 divide-border">
      {lectures.map((lecture) => {
        const quizId = quizByLecture.get(lecture.id);
        return (
          <li key={lecture.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
            <Link to="/lecture/$lectureId" params={{ lectureId: lecture.id }} className="min-w-0">
              <p className="truncate font-bold">{lecture.title}</p>
              <p className="truncate text-sm text-muted-foreground">
                {new Date(lecture.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                {lecture.status === "ready" ? (lecture.topic ? ` · ${lecture.topic}` : "") : " · Lesson not ready"}
              </p>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              {quizId ? (
                <Button asChild size="sm" variant="secondary" className="rounded-xl font-bold">
                  <Link to="/quiz/$quizId" params={{ quizId }}>
                    Quiz
                  </Link>
                </Button>
              ) : null}
              <Link
                to="/lecture/$lectureId"
                params={{ lectureId: lecture.id }}
                aria-label={`Open ${lecture.title}`}
                className="text-muted-foreground"
              >
                <ChevronRight className="size-5" />
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Library() {
  const queryClient = useQueryClient();
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: lectures } = useSuspenseQuery(lecturesQuery);
  const { data: quizzes } = useSuspenseQuery(quizzesQuery);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [lecturer, setLecturer] = useState("");

  const quizByLecture = new Map<string, string>();
  for (const quiz of quizzes) if (quiz.lecture_id) quizByLecture.set(quiz.lecture_id, quiz.id);
  const loose = lectures.filter((l) => !l.course_id);

  const addCourse = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("courses")
        .insert({ code: code.trim().toUpperCase(), title: title.trim(), lecturer: lecturer.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      setCode("");
      setTitle("");
      setLecturer("");
      await queryClient.invalidateQueries({ queryKey: coursesQuery.queryKey });
      toast.success("Course added");
    },
    onError: () => toast.error("The course could not be added."),
  });

  const removeCourse = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: () => toast.error("The course could not be removed."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (title.trim()) addCourse.mutate();
  }

  return (
    <AppShell>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="text-3xl font-extrabold">Library</h1>
        <Button asChild variant="chunky">
          <Link to="/record">
            <Plus /> Add a lecture
          </Link>
        </Button>
      </div>
      <p className="mt-1 text-muted-foreground">Every lecture, lesson and quiz, organised by course.</p>

      <div className="mt-6 space-y-4">
        {courses.map((course) => (
          <section key={course.id} className="card-pop p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                {course.code ? <p className="text-sm font-bold text-primary">{course.code}</p> : null}
                <h2 className="truncate text-xl font-bold">{course.title}</h2>
                {course.lecturer ? <p className="text-sm text-muted-foreground">{course.lecturer}</p> : null}
              </div>
              <ConfirmButton
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`Remove ${course.title}`} className="rounded-xl">
                    <Trash2 />
                  </Button>
                }
                title={`Remove ${course.title}?`}
                description="The course and all its lectures, lessons and quizzes will be removed for good."
                confirmLabel="Remove"
                onConfirm={() => removeCourse.mutate(course.id)}
              />
            </div>
            <div className="mt-2">
              <LectureList lectures={lectures.filter((l) => l.course_id === course.id)} quizByLecture={quizByLecture} />
            </div>
          </section>
        ))}

        {loose.length > 0 ? (
          <section className="card-pop p-5">
            <h2 className="text-xl font-bold">Other lectures</h2>
            <LectureList lectures={loose} quizByLecture={quizByLecture} />
          </section>
        ) : null}

        <form onSubmit={submit} className="card-pop space-y-4 p-5">
          <h2 className="text-xl font-bold">Add a course</h2>
          <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-1.5">
              <Label htmlFor="course-code">Code</Label>
              <Input id="course-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="PHY 101" className="rounded-xl border-2" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-title">Course title</Label>
              <Input id="course-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mechanics" className="rounded-xl border-2" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-lecturer">Lecturer (optional)</Label>
              <Input id="course-lecturer" value={lecturer} onChange={(e) => setLecturer(e.target.value)} className="rounded-xl border-2" />
            </div>
          </div>
          <Button type="submit" variant="outline" className="rounded-2xl border-2 font-bold" disabled={addCourse.isPending}>
            Add course
          </Button>
        </form>
      </div>
    </AppShell>
  );
}
