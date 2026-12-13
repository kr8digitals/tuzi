import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Mic, Pause, Play, RotateCcw, Sparkles, Square } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLectureRecorder } from "@/hooks/use-lecture-recorder";
import { supabase } from "@/integrations/supabase/client";
import { buildLesson, transcribeSegment } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import { coursesQuery, profileQuery, requireActive } from "@/lib/data";
import { formatDuration } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/record")({
  head: () => ({
    meta: [{ title: `Add a lecture — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
    await queryClient.ensureQueryData(coursesQuery);
  },
  component: RecordPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const MIN_LECTURE_CHARS = 80;

function RecordPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const transcribeFn = useServerFn(transcribeSegment);
  const buildFn = useServerFn(buildLesson);
  const transcribe = useCallback((form: FormData) => transcribeFn({ data: form }), [transcribeFn]);
  const recorder = useLectureRecorder(transcribe);

  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? "none");
  const [title, setTitle] = useState("");
  const [consent, setConsent] = useState(false);
  const [notes, setNotes] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [readyLectureId, setReadyLectureId] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<"recording" | "notes" | null>(null);
  const agent = profile.agent_name || brand.defaultAgentName;
  const course = courses.find((c) => c.id === courseId);
  const busy = working !== null || recorder.phase !== "idle" || readyLectureId !== null;

  async function createLecture(input: {
    transcript: string;
    seconds: number;
    source: "recording" | "notes";
  }) {
    setWorking(`${agent} is writing your lesson and quiz…`);
    const inserted = await supabase
      .from("lectures")
      .insert({
        course_id: course?.id ?? null,
        title: title.trim() || "Untitled lecture",
        source: input.source,
        duration_seconds: input.seconds,
        transcript: input.transcript,
      })
      .select("id")
      .single();
    if (inserted.error) {
      console.error(inserted.error);
      toast.error("We couldn't save the lecture. Please try again.");
      setWorking(null);
      return;
    }
    const lectureId = inserted.data.id;
    try {
      const result = await buildFn({ data: { lectureId } });
      if (result.error) toast.error(result.error);
      else toast.success("Your lesson is ready");
    } catch (error) {
      console.error(error);
      toast.error(
        "The lesson is taking longer than expected. You can retry from the lecture page.",
      );
    }
    await queryClient.invalidateQueries();
    setLastSource(input.source);
    setReadyLectureId(lectureId);
    setWorking(null);
  }

  async function startRecording() {
    try {
      await recorder.start();
      void supabase
        .from("profiles")
        .update({ recording_consent_at: new Date().toISOString() })
        .eq("id", profile.id)
        .then(({ error }) => error && console.error(error));
    } catch {
      toast.error(
        "We couldn't use your microphone. Allow microphone access for this site and try again.",
      );
    }
  }

  const stopRecording = useCallback(async () => {
    setWorking("Finishing the transcript…");
    const result = await recorder.stop();
    if (result.transcript.length < MIN_LECTURE_CHARS) {
      toast.error(
        result.failedSegments > 0
          ? "We couldn't turn that recording into text. Please try again."
          : "We didn't pick up enough speech to make a lesson. Try recording closer to the speaker.",
      );
      setWorking(null);
      return;
    }
    if (result.failedSegments > 0)
      toast.warning("Some parts of the recording could not be written up.");
    await createLecture({
      transcript: result.transcript,
      seconds: result.seconds,
      source: "recording",
    });
    // createLecture reads the latest form values through this render's closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.stop, title, course?.id]);

  useEffect(() => {
    recorder.onAutoStop(() => void stopRecording());
  }, [recorder, stopRecording]);

  async function submitNotes() {
    const text = notes.trim();
    if (text.length < MIN_LECTURE_CHARS) {
      toast.error("Add a bit more — a few sentences at least — so there's something to teach.");
      return;
    }
    await createLecture({ transcript: text, seconds: 0, source: "notes" });
  }

  const details = (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="lecture-course">Course</Label>
        <Select value={courseId} onValueChange={setCourseId} disabled={busy}>
          <SelectTrigger id="lecture-course" className="h-11 rounded-2xl border-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {[c.code, c.title].filter(Boolean).join(" – ")}
              </SelectItem>
            ))}
            <SelectItem value="none">No course</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lecture-title">Lecture title (optional)</Label>
        <Input
          id="lecture-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Newton's laws of motion"
          className="h-11 rounded-2xl border-2"
          disabled={busy}
        />
      </div>
    </div>
  );

  const learnCtas = [
    { label: "Let's roll", sub: "Jump into the lesson now.", icon: "spark" },
    { label: "Start learning", sub: "Teach me what I just recorded.", icon: "book" },
    { label: "Let's revise", sub: "Go over it while it's fresh.", icon: "book" },
    { label: "Let's relearn", sub: "Break it down from the top.", icon: "spark" },
    { label: "It's our time", sub: "Make this one stick.", icon: "spark" },
  ] as const;
  const [learnCta] = useState(() => learnCtas[Math.floor(Math.random() * learnCtas.length)]!);

  if (readyLectureId) {
    const cta = learnCta;
    const CtaIcon = cta.icon === "spark" ? Sparkles : BookOpen;
    return (
      <AppShell>
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 text-center">
          <Mascot color={profile.agent_avatar} mood="cheer" className="size-24" />
          <div>
            <p className="text-sm font-bold text-primary">Lecture saved</p>
            <h1 className="mt-1 text-3xl font-extrabold">What do you want to do next?</h1>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              {agent} has your lesson ready. Pick a move when you're ready — no rush.
            </p>
          </div>
          <div className="grid w-full max-w-md gap-3">
            <Button
              variant="chunky"
              size="xl"
              className="justify-start gap-3"
              onClick={() =>
                void navigate({ to: "/lecture/$lectureId", params: { lectureId: readyLectureId } })
              }
            >
              <CtaIcon className="size-5" />
              <span className="text-left">
                <span className="block">{cta.label}</span>
                <span className="block text-xs font-semibold opacity-80">{cta.sub}</span>
              </span>
            </Button>
            <Button
              variant="outline"
              size="xl"
              className="justify-start gap-3 rounded-2xl border-2 font-bold"
              onClick={() => {
                setReadyLectureId(null);
                setLastSource(null);
                setTitle("");
                setNotes("");
                setConsent(false);
              }}
            >
              <RotateCcw className="size-5" />
              <span className="text-left">
                <span className="block">Record another</span>
                <span className="block text-xs font-semibold text-muted-foreground">
                  Capture the next class or topic.
                </span>
              </span>
            </Button>
          </div>
          {lastSource === "recording" ? (
            <p className="max-w-sm text-xs text-muted-foreground">
              Quiet mode: {agent} won't speak out loud here unless you ask.
            </p>
          ) : null}
        </div>
      </AppShell>
    );
  }

  if (working && recorder.phase === "idle") {
    return (
      <AppShell>
        <div
          className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center"
          role="status"
        >
          <Mascot color={profile.agent_avatar} mood="thinking" className="size-24 animate-pulse" />
          <h1 className="text-2xl font-extrabold">{working}</h1>
          <p className="max-w-sm text-muted-foreground">
            This usually takes under a minute. Keep this page open.
          </p>
        </div>
      </AppShell>
    );
  }

  if (recorder.phase !== "idle") {
    const paused = recorder.phase === "paused";
    return (
      <AppShell>
        <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center">
          <div
            role="status"
            className="flex items-center gap-2 rounded-full bg-destructive px-4 py-2 font-bold text-destructive-foreground"
          >
            <span className={`size-3 rounded-full bg-current ${paused ? "" : "animate-pulse"}`} />
            {paused ? "Paused" : "Recording"}: {course?.code || course?.title || "Lecture"}
          </div>
          <p className="font-display text-7xl font-extrabold tabular-nums">
            {formatDuration(recorder.seconds)}
          </p>
          <p className="max-w-sm text-muted-foreground">
            Keep this page open and your screen on. Recording may pause if you lock your phone or
            switch apps.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="outline"
              size="xl"
              className="rounded-2xl border-2 font-bold"
              onClick={paused ? recorder.resume : recorder.pause}
              disabled={recorder.phase === "finishing"}
            >
              {paused ? <Play /> : <Pause />} {paused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="chunky"
              size="xl"
              onClick={() => void stopRecording()}
              disabled={recorder.phase === "finishing"}
            >
              <Square /> Stop and make my lesson
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold">Add a lecture</h1>
      <p className="mt-1 text-muted-foreground">
        {agent} turns it into a summary, a lesson in plain language and a practice quiz.
      </p>
      <Tabs defaultValue="record" className="mt-6">
        <TabsList className="h-11 rounded-2xl">
          <TabsTrigger value="record" className="rounded-xl px-4 font-bold">
            Record a class
          </TabsTrigger>
          <TabsTrigger value="notes" className="rounded-xl px-4 font-bold">
            Paste notes
          </TabsTrigger>
        </TabsList>
        <TabsContent value="record" className="card-pop mt-4 space-y-5 p-5">
          {details}
          <div className="flex items-start gap-3 rounded-2xl bg-muted p-4">
            <Checkbox
              id="consent"
              checked={consent}
              onCheckedChange={(value) => setConsent(value === true)}
              className="mt-1"
            />
            <Label htmlFor="consent" className="leading-relaxed font-normal">
              The lecturer and the class know this session is being recorded for study, and I have
              permission to record it. The recording stays private to me, and the audio is not kept
              after it has been written up.
            </Label>
          </div>
          <Button
            variant="chunky"
            size="xl"
            onClick={() => void startRecording()}
            disabled={!consent}
          >
            <Mic /> Start recording
          </Button>
          <p className="text-sm text-muted-foreground">
            You can pause during breaks. One recording can run for up to 4 hours.
          </p>
        </TabsContent>
        <TabsContent value="notes" className="card-pop mt-4 space-y-5 p-5">
          {details}
          <div className="space-y-1.5">
            <Label htmlFor="lecture-notes">Lecture notes</Label>
            <Textarea
              id="lecture-notes"
              rows={10}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Paste or type what was covered in class…"
              className="rounded-2xl border-2"
            />
          </div>
          <Button variant="chunky" size="xl" onClick={() => void submitNotes()}>
            Make my lesson
          </Button>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
