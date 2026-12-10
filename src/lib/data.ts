import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { notFound, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { hasAccess, parseAccess, parseLaunchInfo } from "@/lib/access";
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

// The signed-in student's own access: tester seat, paid period, admin role.
export const accessQuery = queryOptions({
  queryKey: ["access"],
  staleTime: 30_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("my_access");
    if (error) throw error;
    return parseAccess(data);
  },
});

// Public launch facts: free tester seats left and when the launch offer ends.
export const launchInfoQuery = queryOptions({
  queryKey: ["launch-info"],
  staleTime: 30_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("launch_info");
    if (error) throw error;
    return parseLaunchInfo(data);
  },
});

// Learning pages need a finished tutor setup and an active membership (or a free tester seat).
export async function requireActive(queryClient: QueryClient) {
  const profile = await requireOnboarded(queryClient);
  const access = await queryClient.ensureQueryData(accessQuery);
  if (!hasAccess(access)) throw redirect({ to: "/activate" });
  return profile;
}

export const adminOverviewQuery = queryOptions({
  queryKey: ["admin", "overview"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_overview");
    if (error) throw error;
    const record = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const num = (key: string) => {
      const value = record[key];
      return typeof value === "number" ? value : 0;
    };
    const ends = record["offer_ends_at"];
    return { num, offerEndsAt: typeof ends === "string" ? ends : null };
  },
});

export const adminStudentsQuery = queryOptions({
  queryKey: ["admin", "students"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_students");
    if (error) throw error;
    return data;
  },
});

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
