import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { notFound, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { parseQuestions } from "@/lib/study";

// Browser-side reads of the signed-in student's own rows (row-level security scopes them).

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("You are signed out. Please sign in again.");
  return id;
}

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async () => {
    const id = await currentUserId();
    const found = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
    if (found.error) throw found.error;
    if (found.data) return found.data;
    const created = await supabase.from("profiles").insert({ id }).select("*").single();
    if (created.error) throw created.error;
    return created.data;
  },
});

export const coursesQuery = queryOptions({
  queryKey: ["courses"],
  queryFn: async () => {
    const { data, error } = await supabase.from("courses").select("*").order("created_at");
    if (error) throw error;
    return data;
  },
});

const LECTURE_LIST = "id, course_id, title, topic, source, duration_seconds, status, created_at";

export const lecturesQuery = queryOptions({
  queryKey: ["lectures"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("lectures")
      .select(LECTURE_LIST)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const lectureQuery = (lectureId: string) =>
  queryOptions({
    queryKey: ["lectures", lectureId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lectures")
        .select("*")
        .eq("id", lectureId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data;
    },
  });

export const quizzesQuery = queryOptions({
  queryKey: ["quizzes"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("quizzes")
      .select("id, lecture_id, title, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const quizQuery = (quizId: string) =>
  queryOptions({
    queryKey: ["quizzes", quizId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quizzes")
        .select("id, lecture_id, title, questions")
        .eq("id", quizId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return { ...data, questions: parseQuestions(data.questions) };
    },
  });

export const attemptsQuery = queryOptions({
  queryKey: ["attempts"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("quiz_attempts")
      .select("id, quiz_id, score, total, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const messagesQuery = queryOptions({
  queryKey: ["messages"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("id, role, content, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return data.reverse();
  },
});

// Signed-in pages need a finished tutor setup; send new students to the setup chat first.
export async function requireOnboarded(queryClient: QueryClient) {
  const profile = await queryClient.ensureQueryData(profileQuery);
  if (!profile.onboarded) throw redirect({ to: "/onboarding" });
  return profile;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
