import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { NOT_ACTIVE, callerHasAccess } from "@/lib/access.server";
import { describeAiError, generateLesson, TUTOR_MODEL } from "@/lib/tutor.server";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { transcribeBlob } from "@/lib/transcribe.server";

const MAX_AUDIO_BYTES = 24 * 1024 * 1024;

// Transcribes one self-contained slice of a lecture recording. The audio is not stored.
export const transcribeSegment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected an audio upload");
    const audio = data.get("audio");
    if (!(audio instanceof File) || audio.size === 0) throw new Error("The recording was empty");
    if (audio.size > MAX_AUDIO_BYTES) throw new Error("That piece of the recording is too large");
    return { audio };
  })
  .handler(async ({ data, context }): Promise<{ text: string; error: string | null }> => {
    if (!(await callerHasAccess(context.supabase))) return { text: "", error: NOT_ACTIVE };
    try {
      return { text: await transcribeBlob(data.audio), error: null };
    } catch (error) {
      console.error("transcribeSegment failed", error);
      return { text: "", error: describeAiError(error) };
    }
  });

// Builds the summary, lesson and quiz for one of the student's lectures.
export const buildLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ lectureId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<{ quizId: string | null; error: string | null }> => {
    const { supabase, userId } = context;
    if (!(await callerHasAccess(supabase))) return { quizId: null, error: NOT_ACTIVE };
    const lecture = await supabase
      .from("lectures")
      .select("id, title, transcript, course_id")
      .eq("id", data.lectureId)
      .maybeSingle();
    if (lecture.error || !lecture.data)
      return { quizId: null, error: "We could not find that lecture." };
    const profile = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (profile.error) return { quizId: null, error: "We could not load your profile." };
    let courseLabel = "";
    if (lecture.data.course_id) {
      const course = await supabase
        .from("courses")
        .select("code, title")
        .eq("id", lecture.data.course_id)
        .maybeSingle();
      courseLabel = [course.data?.code, course.data?.title].filter(Boolean).join(" – ");
    }
    try {
      const lesson = await generateLesson({
        transcript: lecture.data.transcript.slice(0, 120_000),
        profile: profile.data,
        courseLabel,
      });
      const keepTitle = lecture.data.title && lecture.data.title !== "Untitled lecture";
      const updated = await supabase
        .from("lectures")
        .update({
          title: keepTitle ? lecture.data.title : lesson.title,
          topic: lesson.topic,
          summary: lesson.summary,
          lesson: lesson.lesson,
          status: "ready",
        })
        .eq("id", data.lectureId);
      if (updated.error) throw updated.error;
      await supabase.from("quizzes").delete().eq("lecture_id", data.lectureId);
      const quiz = await supabase
        .from("quizzes")
        .insert({
          lecture_id: data.lectureId,
          title: `Quiz: ${keepTitle ? lecture.data.title : lesson.title}`,
          questions: lesson.questions,
        })
        .select("id")
        .single();
      if (quiz.error) throw quiz.error;
      return { quizId: quiz.data.id, error: null };
    } catch (error) {
      console.error("buildLesson failed", error);
      await supabase.from("lectures").update({ status: "failed" }).eq("id", data.lectureId);
      return { quizId: null, error: describeAiError(error) };
    }
  });

const moreQuestionsSchema = z.object({ quizId: z.string().uuid() });

// Generates additional exam questions for an existing quiz and appends them (deduped).
export const generateMoreQuizQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => moreQuestionsSchema.parse(data))
  .handler(
    async ({ data, context }): Promise<{ added: number; total: number; error: string | null }> => {
      const { supabase, userId } = context;
      if (!(await callerHasAccess(supabase))) return { added: 0, total: 0, error: NOT_ACTIVE };
      const quiz = await supabase
        .from("quizzes")
        .select("id, lecture_id, title, questions")
        .eq("id", data.quizId)
        .maybeSingle();
      if (quiz.error || !quiz.data)
        return { added: 0, total: 0, error: "We could not find that quiz." };
      const lecture = quiz.data.lecture_id
        ? await supabase
            .from("lectures")
            .select("id, title, transcript, course_id")
            .eq("id", quiz.data.lecture_id)
            .maybeSingle()
        : { data: null, error: null };
      if (lecture.error || !lecture.data) {
        return { added: 0, total: 0, error: "This quiz is not linked to a lecture transcript." };
      }
      const profile = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (profile.error) return { added: 0, total: 0, error: "We could not load your profile." };
      let courseLabel = "";
      if (lecture.data.course_id) {
        const course = await supabase
          .from("courses")
          .select("code, title")
          .eq("id", lecture.data.course_id)
          .maybeSingle();
        courseLabel = [course.data?.code, course.data?.title].filter(Boolean).join(" – ");
      }
      const existing = Array.isArray(quiz.data.questions) ? quiz.data.questions : [];
      const existingQs = existing
        .map((q) =>
          q && typeof q === "object" && "question" in q
            ? String((q as { question?: unknown }).question ?? "")
            : "",
        )
        .filter(Boolean);
      try {
        const { generateMoreQuestions } = await import("@/lib/tutor.server");
        const more = await generateMoreQuestions({
          transcript: lecture.data.transcript,
          profile: profile.data,
          courseLabel,
          lessonTitle: lecture.data.title,
          topic: lecture.data.title,
          existingQuestions: existingQs,
          count: 20,
        });
        // Dedupe against existing by normalized question text.
        const seen = new Set(
          existingQs.map((q) =>
            q
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, " ")
              .trim(),
          ),
        );
        const fresh = more.filter((q) => {
          const key = q.question
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        const merged = [...existing, ...fresh];
        const updated = await supabase
          .from("quizzes")
          .update({ questions: merged })
          .eq("id", data.quizId);
        if (updated.error) throw updated.error;
        return { added: fresh.length, total: merged.length, error: null };
      } catch (error) {
        console.error("generateMoreQuizQuestions failed", error);
        return { added: 0, total: existing.length, error: describeAiError(error) };
      }
    },
  );

const onboardingSchema = z.object({
  stepKey: z.string().min(1).max(40),
  question: z.string().min(1).max(500),
  utterance: z.string().min(1).max(500),
  agentName: z.string().max(80).optional(),
  studentName: z.string().max(80).optional(),
});

// Interprets a student's onboarding reply so Tuzi can respond like a human (not a rigid form).
export const interpretOnboardingReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => onboardingSchema.parse(data))
  .handler(async ({ data }) => {
    const { stepKey, question, utterance } = data;
    const instructions = [
      "You are Tuzi, a friendly AI tutor onboarding a new student by voice.",
      "Your job: interpret the student's reply to the current onboarding question.",
      "Return JSON only with keys: kind, value, reply.",
      'kind is one of: "answer" (the user answered the question), "chat" (they asked something else / made a comment / gave an unrelated response), "activate" (they want to activate/pay first).',
      "When kind='answer', set value to the clean extracted answer (just the value).",
      "When kind='chat', value should be empty string and reply should be a short warm human response that addresses what they said, then gently asks the original question again.",
      "When kind='activate', value empty string and reply should confirm you'll take them to activation.",
      "Be smart: 'I want to activate my agent first' is NOT a name. 'Call me Ada' means name is Ada. 'My name is Ada' means Ada. 'Ada' means Ada. 'I'm in 300 level' for name question is chat/misdirected, not a name.",
      "For course lists, keep the full course list as value. For choices like level/semester/style, map to the closest valid option text.",
      "Never be robotic. Keep reply short (1-2 sentences).",
      `Current question key: ${stepKey}`,
      `Question asked: ${question}`,
      `Tutor name: ${data.agentName || "Tuzi"}`,
      `Student name so far: ${data.studentName || ""}`,
    ].join("\n");

    try {
      const stream = await streamResponse({
        model: TUTOR_MODEL,
        instructions,
        input: [{ role: "user", content: utterance }],
        text: {
          format: {
            type: "json_schema",
            name: "onboarding_interpret",
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["kind", "value", "reply"],
              properties: {
                kind: { type: "string", enum: ["answer", "chat", "activate"] },
                value: { type: "string" },
                reply: { type: "string" },
              },
            },
            strict: true,
          },
        },
      });
      let json = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") json += event.delta;
      }
      const parsed = JSON.parse(json) as { kind: string; value: string; reply: string };
      const kind =
        parsed.kind === "answer" || parsed.kind === "activate" || parsed.kind === "chat"
          ? parsed.kind
          : "chat";
      return {
        kind,
        value: String(parsed.value || "").trim(),
        reply: String(parsed.reply || "").trim(),
      };
    } catch (error) {
      console.error("interpretOnboardingReply failed", error);
      // Safe fallback: treat short plausible names/values as answer, otherwise ask again.
      const u = utterance.trim();
      const looksLikeCommand =
        /activate|pay|pricing|plan|help|what|how|why|who are you/i.test(u) &&
        stepKey === "preferred_name";
      if (looksLikeCommand) {
        return {
          kind: "chat" as const,
          value: "",
          reply: "I can help with that. But first — what should I call you?",
        };
      }
      return { kind: "answer" as const, value: u, reply: "" };
    }
  });
