import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { buildLesson } from "@/lib/ai.functions";
import { brand } from "@/lib/brand";
import { coursesQuery, profileQuery, requireActive } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/import")({
  head: () => ({
    meta: [{ title: `Import tutorial — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
    await queryClient.ensureQueryData(coursesQuery);
  },
  component: ImportPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ImportPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: courses } = useSuspenseQuery(coursesQuery);
  useSuspenseQuery(profileQuery);
  const buildFn = useServerFn(buildLesson);
  const [courseId, setCourseId] = useState<string>(courses[0]?.id ?? "none");
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [content, setContent] = useState("");
  const [working, setWorking] = useState(false);
  const course = courses.find((c) => c.id === courseId);

  async function submit() {
    const text = [sourceUrl.trim() ? `Source: ${sourceUrl.trim()}` : "", content.trim()].filter(Boolean).join("\n\n").trim();
    if (text.length < 80) {
      toast.error("Paste enough content for Tuzi to teach from (at least a few paragraphs).");
      return;
    }
    setWorking(true);
    const inserted = await supabase
      .from("lectures")
      .insert({
        course_id: course?.id ?? null,
        title: title.trim() || "Imported tutorial",
        source: "notes",
        duration_seconds: 0,
        transcript: text,
      })
      .select("id")
      .single();
    if (inserted.error) {
      toast.error("Could not save this tutorial.");
      setWorking(false);
      return;
    }
    try {
      const result = await buildFn({ data: { lectureId: inserted.data.id } });
      if (result.error) toast.error(result.error);
    } catch {
      toast.error("Lesson generation failed. You can retry from the lecture page.");
    }
    await queryClient.invalidateQueries();
    await navigate({ to: "/lecture/$lectureId", params: { lectureId: inserted.data.id } });
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold">Import a tutorial</h1>
      <p className="mt-1 text-muted-foreground">
        Bring a tutorial from YouTube, a website, or any source. Paste the link and the key content/notes, and Tuzi will turn it into a lesson and quiz.
      </p>

      <div className="card-pop mt-6 space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="import-course">Course</Label>
            <Select value={courseId} onValueChange={setCourseId} disabled={working}>
              <SelectTrigger id="import-course" className="h-11 rounded-2xl border-2"><SelectValue /></SelectTrigger>
              <SelectContent>
                {courses.map((c) => <SelectItem key={c.id} value={c.id}>{[c.code, c.title].filter(Boolean).join(" – ")}</SelectItem>)}
                <SelectItem value="none">No course</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-title">Title (optional)</Label>
            <Input id="import-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Organic chemistry intro" className="h-11 rounded-2xl border-2" disabled={working} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="import-url">Source link (optional)</Label>
          <Input id="import-url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://youtube.com/... or any tutorial link" className="h-11 rounded-2xl border-2" disabled={working} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="import-content">Tutorial content / notes</Label>
          <Textarea id="import-content" value={content} onChange={(e) => setContent(e.target.value)} rows={10} placeholder="Paste the transcript, key points, or notes from the tutorial here..." className="rounded-2xl border-2" disabled={working} />
          <p className="text-sm text-muted-foreground">Tip: for YouTube, paste the video link and transcript/summary. Tuzi will teach from what you provide.</p>
        </div>
        <Button variant="chunky" size="xl" onClick={() => void submit()} disabled={working || content.trim().length < 20}>
          <Link2 className="size-4" /> {working ? "Building lesson..." : "Turn into lesson"}
        </Button>
      </div>
    </AppShell>
  );
}
