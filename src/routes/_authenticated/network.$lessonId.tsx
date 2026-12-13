import { Link, createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, BookOpen } from "lucide-react";

import { MessageResponse } from "@/components/ai-elements/message";
import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canUse } from "@/lib/access";
import { brand } from "@/lib/brand";
import {
  UUID_RE,
  accessQuery,
  motherAgentLessonQuery,
  profileQuery,
  requireActive,
} from "@/lib/data";
import { normalizeMath } from "@/lib/study";

export const Route = createFileRoute("/_authenticated/network/$lessonId")({
  head: () => ({
    meta: [{ title: `Network lesson — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient }, params }) => {
    if (!UUID_RE.test(params.lessonId)) throw notFound();
    await requireActive(queryClient);
    const access = await queryClient.ensureQueryData(accessQuery);
    if (!access.is_admin && !canUse(access, "mother_agent")) throw redirect({ to: "/dashboard" });
    await queryClient.ensureQueryData(motherAgentLessonQuery(params.lessonId));
  },
  component: NetworkLessonPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function NetworkLessonPage() {
  const { lessonId } = Route.useParams();
  const { data: lesson } = useSuspenseQuery(motherAgentLessonQuery(lessonId));
  const { data: profile } = useSuspenseQuery(profileQuery);
  const agent = profile.agent_name || brand.defaultAgentName;

  if (!lesson) {
    return (
      <AppShell>
        <Link
          to="/network"
          className="inline-flex items-center gap-1 text-sm font-bold text-primary"
        >
          <ArrowLeft className="size-4" /> Network
        </Link>
        <div className="card-pop mt-6 p-8 text-center">
          <p className="font-bold">This shared lesson is not available yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The Mother Agent connection for shared lesson content is being set up in this
            environment.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-2xl border-2 font-bold">
            <Link to="/network">Back to network</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Link to="/network" className="inline-flex items-center gap-1 text-sm font-bold text-primary">
        <ArrowLeft className="size-4" /> Network
      </Link>

      <div className="mt-3">
        <p className="text-sm font-bold text-primary">
          {[lesson.course_code, lesson.course_title].filter(Boolean).join(" – ") || "Shared lesson"}
        </p>
        <h1 className="text-3xl font-extrabold">{lesson.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[lesson.institution, lesson.department].filter(Boolean).join(" · ")}
          {lesson.topic ? ` · ${lesson.topic}` : ""}
          {lesson.created_at
            ? ` · ${new Date(lesson.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}`
            : ""}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild variant="chunky">
          <Link to="/tutor">
            <BookOpen className="size-4" /> Ask {agent} about this
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="lesson" className="mt-6">
        <TabsList className="h-11 rounded-2xl">
          <TabsTrigger value="lesson" className="rounded-xl px-3 font-bold">
            Lesson
          </TabsTrigger>
          <TabsTrigger value="summary" className="rounded-xl px-3 font-bold">
            Summary
          </TabsTrigger>
        </TabsList>
        <TabsContent value="lesson" className="card-pop mt-4 p-5 md:p-7">
          {lesson.lesson ? (
            <MessageResponse>{normalizeMath(lesson.lesson)}</MessageResponse>
          ) : (
            <p className="text-muted-foreground">
              No lesson content is available for this shared lecture yet.
            </p>
          )}
        </TabsContent>
        <TabsContent value="summary" className="card-pop mt-4 p-5 md:p-7">
          {lesson.summary ? (
            <MessageResponse>{normalizeMath(lesson.summary)}</MessageResponse>
          ) : (
            <p className="text-muted-foreground">
              No summary is available for this shared lecture yet.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
