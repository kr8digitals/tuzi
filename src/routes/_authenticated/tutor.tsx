import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Headphones, Mic, Radio, Square, Volume2, VolumeX } from "lucide-react";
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
import { splitUpgradeTag } from "@/lib/access";
import { brand } from "@/lib/brand";
import { coursesQuery, messagesQuery, profileQuery, requireActive } from "@/lib/data";
import { STUDY_MODES, normalizeMath, type StudyMode } from "@/lib/study";
import { getAutoSpeak, getSelectedVoiceId, setAutoSpeak } from "@/lib/voice-settings";

export const Route = createFileRoute("/_authenticated/tutor")({
  head: () => ({
    meta: [{ title: `Tutor — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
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
  "I just left class — help me make sense of it",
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
    saved.map((m) => ({
      id: m.id,
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    })),
  );
  const [status, setStatus] = useState<Status>("ready");
  const [courseId, setCourseId] = useState<string>("all");
  const [mode, setMode] = useState<StudyMode>("teach");
  const [autoSpeakOn, setAutoSpeakOn] = useState(() => getAutoSpeak(profile.id));
  const [marathon, setMarathon] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const agent = profile.agent_name || brand.defaultAgentName;

  const transcribeFn = useServerFn(transcribeSegment);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speakingIdRef = useRef<string | null>(null);
  const speakResolveRef = useRef<((v: "ended" | "stopped" | "error") => void) | null>(null);

  const statusRef = useRef(status);
  const marathonRef = useRef(marathon);
  const autoSpeakRef = useRef(autoSpeakOn);
  const messagesRef = useRef(messages);
  const listeningRef = useRef(listening);
  const manualStopRef = useRef(false);
  const courseIdRef = useRef(courseId);
  const modeRef = useRef(mode);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    marathonRef.current = marathon;
  }, [marathon]);
  useEffect(() => {
    autoSpeakRef.current = autoSpeakOn;
  }, [autoSpeakOn]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    listeningRef.current = listening;
  }, [listening]);
  useEffect(() => {
    courseIdRef.current = courseId;
  }, [courseId]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  function stopSpeaking(resolveAs: "stopped" | "ended" | "error" = "stopped") {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.onended = null;
      audio.onerror = null;
      URL.revokeObjectURL(audio.src);
      audioRef.current = null;
    }
    window.speechSynthesis?.cancel?.();
    speakingIdRef.current = null;
    setSpeakingId(null);
    const resolve = speakResolveRef.current;
    speakResolveRef.current = null;
    if (resolve) resolve(resolveAs);
  }

  async function speak(id: string, text: string): Promise<"ended" | "stopped" | "error"> {
    const wasSpeaking = speakingIdRef.current === id;
    stopSpeaking("stopped");
    if (wasSpeaking || !text.trim()) return "stopped";
    manualStopRef.current = false;
    speakingIdRef.current = id;
    setSpeakingId(id);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ text, voiceId: getSelectedVoiceId(profile.id) }),
      });
      if (!response.ok) throw new Error("speak failed");
      const audio = new Audio(URL.createObjectURL(await response.blob()));
      audioRef.current = audio;
      return await new Promise<"ended" | "stopped" | "error">((resolve) => {
        speakResolveRef.current = resolve;
        audio.onended = () => {
          const wasManual = manualStopRef.current;
          stopSpeaking(wasManual ? "stopped" : "ended");
        };
        audio.onerror = () => {
          stopSpeaking("error");
        };
        void audio.play().catch(() => {
          stopSpeaking("error");
        });
      });
    } catch {
      stopSpeaking("error");
      return "error";
    }
  }

  async function startListening(autoSend: boolean) {
    if (recorderRef.current || statusRef.current !== "ready") return;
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
      listeningRef.current = false;
      setListening(false);
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (blob.size < 2000) {
        if (marathonRef.current && autoSend) {
          // silence in marathon: continue teaching
          void sendRef.current(
            "[Continue teaching the next part of the lesson naturally.]",
            true,
            true,
          );
        }
        return;
      }
      setHearing(true);
      try {
        const form = new FormData();
        form.append("audio", new File([blob], "question.webm", { type: blob.type }));
        const heard = await transcribeFn({ data: form });
        if (heard.error) toast.error(heard.error);
        else if (heard.text) void send(heard.text, true);
        else if (marathonRef.current && autoSend) {
          void sendRef.current(
            "[Continue teaching the next part of the lesson naturally.]",
            true,
            true,
          );
        } else {
          toast("I didn't catch that. Try again a little closer to the microphone.");
        }
      } catch {
        toast.error("Your question could not be heard. Please try again.");
      } finally {
        setHearing(false);
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    listeningRef.current = true;
    setListening(true);

    // In marathon hands-free mode, stop after a pause window so we don't record forever.
    if (autoSend && marathonRef.current) {
      window.setTimeout(() => {
        if (recorderRef.current === recorder && recorder.state === "recording") {
          recorder.stop();
        }
      }, 7000);
    }
  }

  function stopListening() {
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") rec.stop();
  }

  async function toggleMic() {
    if (recorderRef.current) {
      stopListening();
      return;
    }
    await startListening(false);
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

  async function send(text: string, spoken = false, silentUser = false) {
    const content = text.trim();
    if (!content || statusRef.current !== "ready") return;
    const replyId = crypto.randomUUID();
    if (!silentUser) {
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", content }]);
    }
    statusRef.current = "submitted";
    setStatus("submitted");
    const controller = new AbortController();
    abortRef.current = controller;
    let spokenReply = "";
    let failed = false;
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({
          message: content,
          courseId: courseIdRef.current === "all" ? null : courseIdRef.current,
          mode: modeRef.current,
          marathon: marathonRef.current,
        }),
      });
      if (!response.ok || !response.body) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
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
        statusRef.current = "streaming";
        setStatus("streaming");
        setMessages((prev) => {
          const rest = prev.filter((m) => m.id !== replyId);
          return [...rest, { id: replyId, role: "assistant", content: current }];
        });
      }
    } catch (error) {
      failed = true;
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error(
          error instanceof Error ? error.message : "The tutor could not answer just now.",
        );
      }
    } finally {
      abortRef.current = null;
      statusRef.current = "ready";
      setStatus("ready");
      void queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey });
      const shouldSpeak =
        !failed && !!spokenReply && (spoken || autoSpeakRef.current || marathonRef.current);
      if (shouldSpeak) {
        const result = await speak(replyId, spokenReply);
        if (result === "ended" && marathonRef.current && statusRef.current === "ready") {
          // Marathon: brief pause for interruption, then continue teaching.
          window.setTimeout(() => {
            if (
              marathonRef.current &&
              statusRef.current === "ready" &&
              !listeningRef.current &&
              !recorderRef.current &&
              !audioRef.current
            ) {
              void sendRef.current(
                "[Continue teaching. Move to the next important point naturally. If you asked a check-in question, briefly answer it yourself if needed and keep going. Use my lectures and connect ideas across topics/years when useful.]",
                true,
                true,
              );
            }
          }, 1800);
        }
      } else if (!failed && marathonRef.current && statusRef.current === "ready") {
        window.setTimeout(() => {
          if (marathonRef.current && statusRef.current === "ready") {
            void sendRef.current(
              "[Continue teaching the next part of the lesson naturally. Use my lectures and learning history.]",
              true,
              true,
            );
          }
        }, 800);
      }
    }
  }

  const sendRef = useRef(send);
  sendRef.current = send;

  function handleSubmit(message: PromptInputMessage) {
    void send(message.text);
  }

  function toggleAutoSpeak() {
    const next = !autoSpeakOn;
    setAutoSpeakOn(next);
    setAutoSpeak(profile.id, next);
    if (!next) {
      manualStopRef.current = true;
      stopSpeaking();
    }
  }

  function toggleMarathon() {
    const next = !marathon;
    setMarathon(next);
    marathonRef.current = next;
    if (next) {
      toast.success(`${agent} is in marathon mode. I'll keep teaching — tap stop anytime.`);
      if (statusRef.current === "ready") {
        const hasHistory = messagesRef.current.length > 0;
        const prompt = hasHistory
          ? "[Marathon mode started. Continue teaching from where we stopped. Teach the next important part naturally, ask one quick check-in question, then keep going. Use my lectures and learning history.]"
          : "[Marathon mode started. Start teaching me in a natural voice-first way using my lectures and learning history. Begin with the most important thing I should learn now, teach clearly, use a real-life scenario, ask one quick check-in question, then continue.]";
        void sendRef.current(prompt, true, true);
      }
    } else {
      manualStopRef.current = true;
      stopSpeaking();
      stopListening();
      toast("Marathon mode off.");
    }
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
                {marathon
                  ? listening
                    ? "Marathon mode · listening for you…"
                    : "Marathon mode · teaching non-stop"
                  : listening
                    ? "I'm listening…"
                    : "Voice-first tutor · type or talk"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={marathon ? "chunky" : "outline"}
              className={
                marathon
                  ? "h-9 rounded-xl px-3 font-bold"
                  : "h-9 rounded-xl border-2 px-3 font-bold"
              }
              onClick={toggleMarathon}
              title="Marathon mode"
            >
              {marathon ? <Radio className="size-4" /> : <Headphones className="size-4" />}
              <span className="hidden sm:inline">{marathon ? "Marathon on" : "Marathon"}</span>
            </Button>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger
                aria-label="Course in focus"
                className="h-10 w-32 rounded-2xl border-2 font-bold sm:w-44"
              >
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
          </div>
        </header>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="gap-5 px-1">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <Mascot color={profile.agent_avatar} mood="cheer" className="size-24" />
                <h2 className="text-2xl font-extrabold">What are we learning today?</h2>
                <p className="max-w-sm text-muted-foreground">
                  Talk to {agent} like a real tutor. Tell me what was confusing, what you enjoyed,
                  or just say "teach me".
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
                <p className="mt-2 max-w-sm text-xs text-muted-foreground">
                  Tip: turn on Marathon for hands-free learning on the go.
                </p>
              </div>
            ) : null}
            {messages.map((message) => {
              const isAssistant = message.role === "assistant";
              const isStreamingThis = status === "streaming" && message === messages.at(-1);
              const parts = isAssistant
                ? splitUpgradeTag(message.content)
                : { text: message.content, plan: null as string | null };
              const displayText = parts.text;
              return (
                <Message key={message.id} from={message.role}>
                  <MessageContent>
                    {isAssistant ? (
                      <MessageResponse>{normalizeMath(displayText)}</MessageResponse>
                    ) : (
                      <span className="whitespace-pre-wrap">{message.content}</span>
                    )}
                  </MessageContent>
                  {isAssistant && parts.plan && !isStreamingThis ? (
                    <div className="mt-2 rounded-2xl border-2 border-border bg-secondary p-3 text-sm">
                      <p className="font-bold">A higher plan may help here.</p>
                      <p className="text-muted-foreground">
                        {agent} thinks the {parts.plan} plan could be a better fit for this.
                      </p>
                      <Button asChild size="sm" variant="chunky" className="mt-2">
                        <Link to="/activate">See plans</Link>
                      </Button>
                    </div>
                  ) : null}
                  {isAssistant && !isStreamingThis ? (
                    <button
                      type="button"
                      onClick={() => void speak(message.id, displayText)}
                      className="flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm font-bold text-muted-foreground hover:text-primary"
                    >
                      {speakingId === message.id ? (
                        <Square className="size-4" />
                      ) : (
                        <Volume2 className="size-4" />
                      )}
                      {speakingId === message.id ? "Stop" : "Listen"}
                    </button>
                  ) : null}
                </Message>
              );
            })}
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
            <PromptInputTextarea
              autoFocus
              placeholder={
                marathon
                  ? `${agent} is teaching — type to interrupt or ask anything…`
                  : `Ask ${agent} anything…`
              }
              aria-label="Message your tutor"
            />
            <PromptInputFooter>
              <PromptInputTools>
                <Select
                  value={mode}
                  onValueChange={(value) => isStudyMode(value) && setMode(value)}
                >
                  <SelectTrigger
                    aria-label="Study mode"
                    className="h-8 rounded-xl border-0 bg-muted text-sm font-bold shadow-none"
                  >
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
                  variant={autoSpeakOn ? "secondary" : "outline"}
                  className="h-8 rounded-xl font-bold"
                  onClick={toggleAutoSpeak}
                  title={autoSpeakOn ? "Voice replies on" : "Voice replies off"}
                >
                  {autoSpeakOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                  <span className="hidden sm:inline">{autoSpeakOn ? "Voice on" : "Voice off"}</span>
                </Button>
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
                onStop={() => {
                  manualStopRef.current = true;
                  abortRef.current?.abort();
                  stopSpeaking();
                }}
              />
            </PromptInputFooter>
          </PromptInput>
          {marathon ? (
            <p className="mt-2 px-2 text-xs text-muted-foreground">
              Marathon mode keeps teaching from your lectures. Speak or type anytime to interrupt.
            </p>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
