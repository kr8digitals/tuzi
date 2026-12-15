import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { notFound, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { hasAccess, parseAccess, parsePricing, parseQuote } from "@/lib/access";
import { parseAudit, parseCatalog, parseOverview } from "@/lib/admin";
import { parseModeratedLessons, parseSharedLesson, parseSharedLessons } from "@/lib/mother-agent";
import { parseNetworkRows } from "@/lib/network";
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
      .select("id, quiz_id, score, total, answers, created_at")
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

// Public plans, prices and the launch campaign. `offset` is server time minus this device's
// time, so countdowns follow the server clock.
export const pricingQuery = queryOptions({
  queryKey: ["pricing"],
  staleTime: 30_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("pricing_info");
    if (error) throw error;
    const pricing = parsePricing(data);
    return { ...pricing, offset: new Date(pricing.server_now).getTime() - Date.now() };
  },
});

// What the signed-in student would pay for a plan right now, decided by the server.
export const quoteQuery = (planId: string) =>
  queryOptions({
    queryKey: ["pricing", "quote", planId],
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("price_quote", { _plan: planId });
      if (error) throw error;
      return parseQuote(data);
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
    const overview = parseOverview(data);
    return { ...overview, offset: new Date(overview.server_now).getTime() - Date.now() };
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

export const adminCatalogQuery = queryOptions({
  queryKey: ["admin", "catalog"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_catalog");
    if (error) throw error;
    return parseCatalog(data);
  },
});

export const adminAuditQuery = queryOptions({
  queryKey: ["admin", "audit"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_audit");
    if (error) throw error;
    return parseAudit(data);
  },
});

export const adminNetworkQuery = queryOptions({
  queryKey: ["admin", "network"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_network");
    if (error) throw error;
    return parseNetworkRows(data);
  },
});

export const motherAgentNetworkQuery = queryOptions({
  queryKey: ["mother-agent", "network"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("mother_agent_network");
    if (error) throw new Error("The network could not be loaded.");
    return parseNetworkRows(data);
  },
});

export const motherAgentLessonsQuery = (search: string) =>
  queryOptions({
    queryKey: ["mother-agent", "lessons", search],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mother_agent_lessons", { _search: search });
      if (error) throw new Error("Shared lessons could not be loaded.");
      return parseSharedLessons(data);
    },
  });

export const motherAgentLessonQuery = (lectureId: string) =>
  queryOptions({
    queryKey: ["mother-agent", "lesson", lectureId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mother_agent_lesson", { _lecture_id: lectureId });
      if (error) throw new Error("This lesson could not be loaded.");
      return parseSharedLesson(data);
    },
  });

export const adminSharedLessonsQuery = queryOptions({
  queryKey: ["admin", "shared-lessons"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("admin_shared_lessons");
    if (error) throw error;
    return parseModeratedLessons(data);
  },
});

// The student's saved study plan for one week (week_start is that week's Monday).
export const studyPlanQuery = (week: string) =>
  queryOptions({
    queryKey: ["study-plan", week],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("study_plans")
        .select("plan, created_at")
        .eq("week_start", week)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

// The student's newest payment that Paystack has not confirmed yet, if any.
export async function latestPendingPaymentReference(): Promise<string | null> {
  const { data, error } = await supabase
    .from("payments")
    .select("reference")
    .eq("status", "pending")
    .not("access_code", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data?.reference ?? null;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
