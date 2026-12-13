import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { notFound, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { hasAccess, parseAccess, parsePricing, parseQuote } from "@/lib/access";
import { parseAudit, parseCatalog, parseOverview } from "@/lib/admin";
import { parseSharedLesson, parseSharedLessons } from "@/lib/mother-agent";
import { parseNetworkRows } from "@/lib/network";
import { parseQuestions } from "@/lib/study";

async function rpcUntyped(name: string, args?: Record<string, unknown>) {
  return (
    supabase as unknown as {
      rpc: (
        n: string,
        a?: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
    }
  ).rpc(name, args);
}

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
    const res = await rpcUntyped("mother_agent_network");
    if (!res.error) return parseNetworkRows(res.data);
    // Admin fallback while the student-safe RPC is not yet installed in this environment.
    const admin = await supabase.rpc("admin_network");
    if (!admin.error) return parseNetworkRows(admin.data);
    if (
      res.error?.code === "PGRST202" ||
      (res.error?.message || "").toLowerCase().includes("could not find the function")
    )
      return [];
    throw new Error(res.error?.message || "The network could not be loaded.");
  },
});

export const motherAgentLessonsQuery = (search: string) =>
  queryOptions({
    queryKey: ["mother-agent", "lessons", search],
    staleTime: 30_000,
    queryFn: async () => {
      const res = await rpcUntyped("mother_agent_lessons", { _search: search });
      if (!res.error) return parseSharedLessons(res.data);
      if (
        res.error?.code === "PGRST202" ||
        (res.error?.message || "").toLowerCase().includes("could not find the function")
      )
        return null;
      throw new Error(res.error?.message || "Shared lessons could not be loaded.");
    },
  });

export const motherAgentLessonQuery = (lectureId: string) =>
  queryOptions({
    queryKey: ["mother-agent", "lesson", lectureId],
    queryFn: async () => {
      const res = await rpcUntyped("mother_agent_lesson", { _lecture_id: lectureId });
      if (res.error) {
        if (
          res.error?.code === "PGRST202" ||
          (res.error?.message || "").toLowerCase().includes("could not find the function")
        )
          return null;
        throw new Error(res.error?.message || "This lesson could not be loaded.");
      }
      const parsed = parseSharedLesson(res.data);
      if (!parsed) return null;
      return parsed;
    },
  });

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
