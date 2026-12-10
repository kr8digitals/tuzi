import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { NOT_ACTIVE, callerHasAccess } from "@/lib/access.server";
import { describeAiError, generateLesson } from "@/lib/tutor.server";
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
    if (lecture.error || !lecture.data) return { quizId: null, error: "We could not find that lecture." };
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
