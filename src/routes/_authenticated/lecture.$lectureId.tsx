import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MessageResponse } from "@/components/ai-elements/message";
import { AppShell } from "@/components/app-shell";
import { ConfirmButton } from "@/components/confirm-button";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { buildLesson } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import {
  UUID_RE,
  coursesQuery,
  lectureQuery,
  profileQuery,
  quizzesQuery,
  requireActive,
} from "@/lib/data";
import { formatDuration, normalizeMath } from "@/lib/study";
import { getSelectedVoiceId } from "@/lib/voice-settings";

export const Route = createFileRoute("/_authenticated/lecture/$lectureId")({
  head: () => ({
    meta: [{ title: `Lecture — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient }, params }) => {
    if (!UUID_RE.test(params.lectureId)) throw notFound();
    await requireActive(queryClient);
    await Promise.all([
      queryClient.ensureQueryData(lectureQuery(params.lectureId)),
      queryClient.ensureQueryData(coursesQuery),
      queryClient.ensureQueryData(quizzesQuery),
    ]);
  },
  component: LecturePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function LecturePage() {
  const { lectureId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: lecture } = useSuspenseQuery(lectureQuery(lectureId));
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: quizzes } = useSuspenseQuery(quizzesQuery);
  const buildFn = useServerFn(buildLesson);
  const course = courses.find((c) => c.id === lecture.course_id);
  const quiz = quizzes.find((q) => q.lecture_id === lecture.id);
  const agent = profile.agent_name || brand.defaultAgentName;
  const [downloadingAudio, setDownloadingAudio] = useState(false);

  function saveOffline() {
    try {
      const key = "tuzi.offline.lectures";
      const raw = localStorage.getItem(key);
      const list = (raw ? (JSON.parse(raw) as unknown[]) : []).filter(
        (x): x is { id: string } => !!x && typeof x === "object" && "id" in x,
      );
      const item = {
        id: lecture.id,
        title: lecture.title,
        topic: lecture.topic,
        summary: lecture.summary,
        lesson: lecture.lesson,
        course_id: lecture.course_id,
        savedAt: new Date().toISOString(),
      };
      const next = [item, ...list.filter((x) => x.id !== lecture.id)].slice(0, 30);
      localStorage.setItem(key, JSON.stringify(next));
      toast.success("Saved for offline reading on this device.");
    } catch {
      toast.error("Could not save this lesson offline.");
    }
  }

  async function downloadAudio() {
    const text = (lecture.lesson || lecture.summary || "").trim();
    if (!text) {
      toast.error("There is no lesson text to read yet.");
      return;
    }
    setDownloadingAudio(true);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ text: text.slice(0, 6000), voiceId: getSelectedVoiceId(profile.id) }),
      });
      if (!res.ok) throw new Error("audio failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(lecture.title || "lesson").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-audio.wav`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Lesson audio downloaded.");
    } catch {
      toast.error("Audio could not be generated right now.");
    } finally {
      setDownloadingAudio(false);
    }
  }

  const rebuild = useMutation({
    mutationFn: () => buildFn({ data: { lectureId } }),
    onSuccess: async (result) => {
      if (result.error) toast.error(result.error);
      else toast.success("Your lesson is ready");
      await queryClient.invalidateQueries();
    },
    onError: () => toast.error("The lesson could not be made. Please try again."),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("lectures").delete().eq("id", lectureId);
      if (error) throw error;
    },
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: lectureQuery(lectureId).queryKey });
      await queryClient.invalidateQueries();
      await navigate({ to: "/library" });
    },
    onError: () => toast.error("The lecture could not be deleted."),
  });

  const toggleShare = useMutation({
    mutationFn: async (shared: boolean) => {
      const { error } = await supabase.from("lectures").update({ shared }).eq("id", lectureId);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: lectureQuery(lectureId).queryKey });
      toast.success("Sharing updated");
    },
    onError: () => toast.error("Could not update sharing."),
  });

  return (
    <AppShell>
      <Link to="/library" className="inline-flex items-center gap-1 text-sm font-bold text-primary">
        <ArrowLeft className="size-4" /> Library
      </Link>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-primary">
            {[course?.code, course?.title].filter(Boolean).join(" – ") || "Lecture"}
          </p>
          <h1 className="text-3xl font-extrabold">{lecture.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(lecture.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
            {lecture.duration_seconds > 0
              ? ` · ${formatDuration(lecture.duration_seconds)} recorded`
              : ""}
            {lecture.topic ? ` · ${lecture.topic}` : ""}
          </p>
        </div>
        <ConfirmButton
          trigger={
            <Button variant="ghost" size="icon" aria-label="Delete lecture" className="rounded-xl">
              <Trash2 />
            </Button>
          }
          title="Delete this lecture?"
          description="The transcript, lesson and quiz for this lecture will be removed for good."
          confirmLabel="Delete"
          onConfirm={() => remove.mutate()}
        />
      </div>

      {lecture.status !== "ready" ? (
        <div className="card-pop mt-6 flex flex-col items-center gap-3 p-8 text-center">
          <Mascot
            color={profile.agent_avatar}
            mood={rebuild.isPending ? "thinking" : "oops"}
            className="size-20"
          />
          <h2 className="text-xl font-bold">
            {rebuild.isPending ? `${agent} is writing your lesson…` : "This lesson isn't ready yet"}
          </h2>
          <p className="max-w-sm text-muted-foreground">
            Your lecture text is saved.{" "}
            {rebuild.isPending
              ? "This usually takes under a minute."
              : "Try making the lesson again."}
          </p>
          <Button variant="chunky" onClick={() => rebuild.mutate()} disabled={rebuild.isPending}>
            Make my lesson
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-3">
            {quiz ? (
              <Button asChild variant="chunky">
                <Link to="/quiz/$quizId" params={{ quizId: quiz.id }}>
                  Take the quiz
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
              <Link to="/tutor">Ask {agent} about it</Link>
            </Button>
            <Button
              variant="outline"
              className="rounded-2xl border-2 font-bold"
              onClick={() => toggleShare.mutate(!lecture.shared)}
              disabled={toggleShare.isPending}
            >
              {lecture.shared ? "Shared to network" : "Share to network"}
            </Button>
            <Button
              variant="outline"
              className="rounded-2xl border-2 font-bold"
              onClick={() => void downloadAudio()}
              disabled={downloadingAudio || !lecture.lesson}
            >
              <Download className="size-4" />
              {downloadingAudio ? "Preparing audio..." : "Download audio"}
            </Button>
            <Button
              variant="outline"
              className="rounded-2xl border-2 font-bold"
              onClick={saveOffline}
              disabled={!lecture.lesson}
            >
              Save offline
            </Button>
          </div>
          <Tabs defaultValue="lesson" className="mt-6">
            <TabsList className="h-11 rounded-2xl">
              <TabsTrigger value="lesson" className="rounded-xl px-3 font-bold">
                {agent}'s lesson
              </TabsTrigger>
              <TabsTrigger value="summary" className="rounded-xl px-3 font-bold">
                Summary
              </TabsTrigger>
              <TabsTrigger value="taught" className="rounded-xl px-3 font-bold">
                As taught
              </TabsTrigger>
            </TabsList>
            <TabsContent value="lesson" className="card-pop mt-4 p-5 md:p-7">
              <MessageResponse>{normalizeMath(lecture.lesson)}</MessageResponse>
            </TabsContent>
            <TabsContent value="summary" className="card-pop mt-4 p-5 md:p-7">
              <MessageResponse>{normalizeMath(lecture.summary)}</MessageResponse>
            </TabsContent>
            <TabsContent value="taught" className="card-pop mt-4 p-5 md:p-7">
              <p className="mb-3 text-sm text-muted-foreground">
                {lecture.source === "notes"
                  ? "Your notes, as you added them."
                  : "The class as it was recorded."}
              </p>
              <p className="leading-relaxed whitespace-pre-wrap">{lecture.transcript}</p>
            </TabsContent>
          </Tabs>
        </>
      )}
    </AppShell>
  );
}
