import { createFileRoute } from "@tanstack/react-router";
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
import { supabase } from "@/integrations/supabase/client";
import { brand } from "@/lib/brand";
import { coursesQuery, messagesQuery, profileQuery, requireOnboarded } from "@/lib/data";
import { STUDY_MODES, normalizeMath, type StudyMode } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/tutor")({
  head: () => ({ meta: [{ title: `Tutor — ${brand.name}` }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context: { queryClient } }) => {
    await requireOnboarded(queryClient);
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

  const focusInput = useCallback(() => {
    boxRef.current?.querySelector("textarea")?.focus();
  }, []);
  useEffect(() => {
    if (status === "ready") focusInput();
  }, [status, focusInput]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || status !== "ready") return;
    const replyId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", content }]);
    setStatus("submitted");
    const controller = new AbortController();
    abortRef.current = controller;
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
              <p className="truncate text-sm text-muted-foreground">Your personal tutor</p>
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
