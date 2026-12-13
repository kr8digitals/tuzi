import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Globe, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { MotherAgentMap } from "@/components/mother-agent-map";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { canUse } from "@/lib/access";
import { brand } from "@/lib/brand";
import {
  accessQuery,
  motherAgentLessonsQuery,
  motherAgentNetworkQuery,
  profileQuery,
  requireActive,
} from "@/lib/data";
import { buildNetwork } from "@/lib/network";

export const Route = createFileRoute("/_authenticated/network")({
  head: () => ({
    meta: [{ title: `Network — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
    const access = await queryClient.ensureQueryData(accessQuery);
    if (!access.is_admin && !canUse(access, "mother_agent")) throw redirect({ to: "/dashboard" });
    await queryClient.ensureQueryData(motherAgentNetworkQuery).catch(() => undefined);
  },
  component: NetworkPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function NetworkPage() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const networkRows = useQuery(motherAgentNetworkQuery);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const lessons = useQuery(motherAgentLessonsQuery(query));
  const network = useMemo(() => buildNetwork(networkRows.data ?? []), [networkRows.data]);
  const agent = profile.agent_name || brand.defaultAgentName;
  const isAdmin = access.is_admin;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setQuery(search.trim());
  }

  return (
    <AppShell>
      <div className="flex items-start gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Globe className="size-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold">Mother Agent network</h1>
          <p className="mt-1 text-muted-foreground">
            Explore what students across universities are learning and learn from shared lessons.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card-pop p-4">
          <p className="text-sm font-bold text-muted-foreground">Network nodes</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{network.nodes.length}</p>
          <p className="text-xs text-muted-foreground">connected points</p>
        </div>
        <div className="card-pop p-4">
          <p className="text-sm font-bold text-muted-foreground">Shared courses</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{network.shared.length}</p>
          <p className="text-xs text-muted-foreground">across universities</p>
        </div>
        <div className="card-pop p-4">
          <p className="text-sm font-bold text-muted-foreground">Access</p>
          <p className="mt-1 font-display text-3xl font-extrabold">
            {isAdmin ? "Admin" : "Premium"}
          </p>
          <p className="text-xs text-muted-foreground">Mother Agent unlocked</p>
        </div>
        <div className="card-pop p-4">
          <p className="text-sm font-bold text-muted-foreground">Your tutor</p>
          <p className="mt-1 truncate text-xl font-extrabold">{agent}</p>
          <p className="text-xs text-muted-foreground">ready to teach from shared lessons</p>
        </div>
      </div>

      <div className="mt-6">
        {networkRows.isLoading ? (
          <div className="card-pop p-8 text-center text-muted-foreground">Loading the network…</div>
        ) : network.nodes.length <= 1 ? (
          <div className="card-pop p-8 text-center">
            <p className="font-bold">The network map is getting ready.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              As shared lessons connect across universities, the Mother Agent map will appear here.
            </p>
          </div>
        ) : (
          <MotherAgentMap network={network} />
        )}
      </div>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold">Learn from shared lessons</h2>
            <p className="text-muted-foreground">
              Pick a lesson shared by the network and study it with {agent}.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-4 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search shared lessons"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by course, topic, university…"
              className="h-11 rounded-2xl border-2 pl-9"
            />
          </div>
          <Button type="submit" variant="chunky" className="h-11">
            Search
          </Button>
        </form>

        <div className="mt-4">
          {lessons.isLoading ? (
            <div className="card-pop p-6 text-center text-muted-foreground">
              Loading shared lessons…
            </div>
          ) : lessons.isError ? (
            <div className="card-pop p-6 text-center">
              <p className="font-bold">Shared lessons could not be loaded.</p>
              <p className="mt-1 text-sm text-muted-foreground">Please try again.</p>
            </div>
          ) : lessons.data === null ? (
            <div className="card-pop p-6">
              <p className="font-bold">Shared lessons are being connected.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The Mother Agent explorer is ready on your plan. Shared lesson browsing will appear
                here once the shared-lesson connection is enabled for this environment.
              </p>
            </div>
          ) : (lessons.data ?? []).length === 0 ? (
            <div className="card-pop p-6 text-center">
              <p className="font-bold">No shared lessons found.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {query
                  ? "Try a different search."
                  : "When students share lessons, you'll be able to learn from them here."}
              </p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {(lessons.data ?? []).map((lesson) => (
                <li key={lesson.id} className="card-pop p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-primary">
                        {[lesson.course_code, lesson.course_title].filter(Boolean).join(" – ") ||
                          "Shared lesson"}
                      </p>
                      <h3 className="truncate text-lg font-bold">{lesson.title}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {[lesson.institution, lesson.department].filter(Boolean).join(" · ")}
                        {lesson.topic ? ` · ${lesson.topic}` : ""}
                      </p>
                      {lesson.summary ? (
                        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                          {lesson.summary}
                        </p>
                      ) : null}
                    </div>
                    <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
                      <Link to="/network/$lessonId" params={{ lessonId: lesson.id }}>
                        <BookOpen className="size-4" /> Learn
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
}
