import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square, Volume2 } from "lucide-react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { AppShell } from "@/components/app-shell";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { transcribeSegment } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import { coursesQuery, messagesQuery, profileQuery, requireActive } from "@/lib/data";
import { STUDY_MODES, normalizeMath, type StudyMode } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/tutor")({
  head: () => ({ meta: [{ title: `Tutor — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
    await Promise.all([
      queryClient.ensureQueryData(coursesQuery),
      queryClient.ensureQueryData(messagesQuery),
    ]);
  },
  component: Tutor,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
type Status = "ready" | "submitted" | "streaming";

const STARTERS = [
  "Teach me today's topic from scratch",
  "Quiz me on my last lecture",
  "Explain this like I'm new to it",
];

function isStudyMode(value: string): value is StudyMode {
  return STUDY_MODES.some((m) => m.id === value);
}

function Tutor() {
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const { data: saved } = useSuspenseQuery(messagesQuery);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    saved.map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
  );
  const [status, setStatus] = useState<Status>("ready");
  const [courseId, setCourseId] = useState<string>("all");
  const [mode, setMode] = useState<StudyMode>("teach");
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const agent = profile.agent_name || brand.defaultAgentName;

  const transcribeFn = useServerFn(transcribeSegment);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  function stopSpeaking() {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      URL.revokeObjectURL(audio.src);
      audioRef.current = null;
    }
    setSpeakingId(null);
  }

  // Reads a tutor reply aloud; a second tap on the same reply stops it.
  async function speak(id: string, text: string) {
    const wasSpeaking = speakingId === id;
    stopSpeaking();
    if (wasSpeaking || !text.trim()) return;
    setSpeakingId(id);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error("speak failed");
      const audio = new Audio(URL.createObjectURL(await response.blob()));
      audioRef.current = audio;
      audio.onended = stopSpeaking;
      await audio.play();
    } catch {
      stopSpeaking();
      toast.error(`${agent} couldn't read that aloud just now.`);
    }
  }

  // Tap to talk: records a spoken question, turns it into text and sends it. The audio is not stored.
  async function toggleMic() {
    if (recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    stopSpeaking();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error("Allow the microphone to talk to your tutor.");
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setListening(false);
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (blob.size < 2000) return;
      setHearing(true);
      try {
        const form = new FormData();
        form.append("audio", new File([blob], "question.webm", { type: blob.type }));
        const heard = await transcribeFn({ data: form });
        if (heard.error) toast.error(heard.error);
        else if (heard.text) void send(heard.text, true);
        else toast("I didn't catch that. Try again a little closer to the microphone.");
      } catch {
        toast.error("Your question could not be heard. Please try again.");
      } finally {
        setHearing(false);
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    setListening(true);
  }

  useEffect(
    () => () => {
      recorderRef.current?.stop();
      audioRef.current?.pause();
    },
    [],
  );

  const focusInput = useCallback(() => {
    boxRef.current?.querySelector("textarea")?.focus();
  }, []);
  useEffect(() => {
    if (status === "ready") focusInput();
  }, [status, focusInput]);

  async function send(text: string, spoken = false) {
    const content = text.trim();
    if (!content || status !== "ready") return;
    const replyId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", content }]);
    setStatus("submitted");
    const controller = new AbortController();
    abortRef.current = controller;
    let spokenReply = "";
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ message: content, courseId: courseId === "all" ? null : courseId, mode }),
      });
      if (!response.ok || !response.body) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "The tutor could not answer just now. Please try again.";
        throw new Error(message);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        spokenReply = reply;
        const current = reply;
        setStatus("streaming");
        setMessages((prev) => {
          const rest = prev.filter((m) => m.id !== replyId);
          return [...rest, { id: replyId, role: "assistant", content: current }];
        });
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error(error instanceof Error ? error.message : "The tutor could not answer just now.");
      }
    } finally {
      abortRef.current = null;
      setStatus("ready");
      void queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey });
      // A spoken question gets a spoken answer.
      if (spoken && spokenReply) void speak(replyId, spokenReply);
    }
  }

  function handleSubmit(message: PromptInputMessage) {
    void send(message.text);
  }

  return (
    <AppShell flush>
      <div className="mx-auto flex h-[calc(100dvh-4.5rem)] w-full max-w-3xl flex-col px-3 md:h-dvh md:px-6">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Mascot
              color={profile.agent_avatar}
              mood={status === "ready" ? "happy" : "thinking"}
              className="size-11"
            />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold">{agent}</h1>
              <p className="truncate text-sm text-muted-foreground">
                {listening ? "I'm listening…" : "Your personal tutor · type or talk"}
              </p>
            </div>
          </div>
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger aria-label="Course in focus" className="h-10 w-40 rounded-2xl border-2 font-bold sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All my courses</SelectItem>
              {courses.map((course) => (
                <SelectItem key={course.id} value={course.id}>
                  {course.code || course.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </header>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="gap-5 px-1">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <Mascot color={profile.agent_avatar} mood="cheer" className="size-24" />
                <h2 className="text-2xl font-extrabold">What are we learning today?</h2>
                <p className="max-w-sm text-muted-foreground">
                  Ask {agent} anything about your courses, or start with one of these.
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void send(starter)}
                      className="rounded-2xl border-2 border-border bg-card px-4 py-2 text-sm font-bold hover:border-primary"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map((message) => (
              <Message key={message.id} from={message.role}>
                <MessageContent>
                  {message.role === "assistant" ? (
                    <MessageResponse>{normalizeMath(message.content)}</MessageResponse>
                  ) : (
                    <span className="whitespace-pre-wrap">{message.content}</span>
                  )}
                </MessageContent>
                {message.role === "assistant" && !(status === "streaming" && message === messages.at(-1)) ? (
                  <button
                    type="button"
                    onClick={() => void speak(message.id, message.content)}
                    className="flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm font-bold text-muted-foreground hover:text-primary"
                  >
                    {speakingId === message.id ? <Square className="size-4" /> : <Volume2 className="size-4" />}
                    {speakingId === message.id ? "Stop" : "Listen"}
                  </button>
                ) : null}
              </Message>
            ))}
            {status === "submitted" ? (
              <Message from="assistant">
                <MessageContent>
                  <Shimmer>{`${agent} is thinking…`}</Shimmer>
                </MessageContent>
              </Message>
            ) : null}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div ref={boxRef} className="pt-2 pb-3">
          <PromptInput onSubmit={handleSubmit} className="rounded-3xl">
            <PromptInputTextarea autoFocus placeholder={`Ask ${agent} anything…`} aria-label="Message your tutor" />
            <PromptInputFooter>
              <PromptInputTools>
                <Select value={mode} onValueChange={(value) => isStudyMode(value) && setMode(value)}>
                  <SelectTrigger aria-label="Study mode" className="h-8 rounded-xl border-0 bg-muted text-sm font-bold shadow-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STUDY_MODES.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant={listening ? "destructive" : "secondary"}
                  className="h-8 rounded-xl font-bold"
                  disabled={hearing || (status !== "ready" && !listening)}
                  onClick={() => void toggleMic()}
                >
                  {listening ? <Square /> : <Mic />}
                  {listening ? "Stop and send" : hearing ? "Listening…" : "Talk"}
                </Button>
              </PromptInputTools>
              <PromptInputSubmit
                status={status === "ready" ? "ready" : status}
                onStop={() => abortRef.current?.abort()}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </AppShell>
  );
}
