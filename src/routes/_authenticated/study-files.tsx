import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { FileText, HardDrive, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accessQuery, profileQuery, requireActive } from "@/lib/data";
import { brand } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/study-files")({
  head: () => ({
    meta: [{ title: `Study files — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
  },
  component: StudyFilesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type LocalFile = { id: string; name: string; size: number; type: string; addedAt: string; note?: string };

const KEY = "tuzi.studyFiles";

function planLimitGb(plan: string | null) {
  if (plan === "premium") return 30;
  if (plan === "pro") return 10;
  return 5;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StudyFilesPage() {
  useSuspenseQuery(profileQuery);
  const { data: access } = useSuspenseQuery(accessQuery);
  const limitGb = planLimitGb(access.plan);
  const [items, setItems] = useState<LocalFile[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      setItems(raw ? (JSON.parse(raw) as LocalFile[]) : []);
    } catch {
      setItems([]);
    }
  }, []);

  function save(next: LocalFile[]) {
    setItems(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const next = [
      ...Array.from(files).map((f) => {
        const n = note.trim();
        return {
          id: crypto.randomUUID(),
          name: f.name,
          size: f.size,
          type: f.type || "file",
          addedAt: new Date().toISOString(),
          ...(n ? { note: n } : {}),
        };
      }),
      ...items,
    ].slice(0, 100);
    save(next);
    setNote("");
  }

  const total = items.reduce((s, f) => s + f.size, 0);

  return (
    <AppShell>
      <div className="flex items-start gap-3">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
          <HardDrive className="size-6" />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold">Study files</h1>
          <p className="mt-1 text-muted-foreground">Keep track of your study materials. Your plan includes {limitGb} GB storage.</p>
        </div>
      </div>

      <div className="card-pop mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold">Storage</p>
            <p className="text-sm text-muted-foreground">{formatBytes(total)} used locally on this device · {limitGb} GB plan limit</p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-sm font-bold text-secondary-foreground">{access.plan ?? "starter"} plan</span>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (total / (limitGb * 1024 * 1024 * 1024)) * 100)}%` }} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Cloud upload/sync to Supabase Storage needs Lovable backend setup (buckets, RLS, quotas). Files added here are tracked on this device for now.
        </p>
      </div>

      <div className="card-pop mt-6 p-6">
        <h2 className="text-xl font-bold">Add files</h2>
        <p className="mt-1 text-sm text-muted-foreground">Select files to track in your study library.</p>
        <div className="mt-4 space-y-3">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note (e.g. PHY 101 week 3 slides)" className="h-11 rounded-2xl border-2" />
          <label className="inline-flex cursor-pointer">
            <input type="file" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
            <span className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2 font-bold text-primary-foreground btn-chunky"><Upload className="size-4" /> Choose files</span>
          </label>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {items.length === 0 ? (
          <div className="card-pop p-6 text-muted-foreground">No files yet.</div>
        ) : (
          items.map((f) => (
            <div key={f.id} className="card-pop flex items-start justify-between gap-3 p-5">
              <div className="flex min-w-0 items-start gap-3">
                <FileText className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="truncate font-bold">{f.name}</p>
                  <p className="text-sm text-muted-foreground">{formatBytes(f.size)} · {new Date(f.addedAt).toLocaleDateString()}{f.note ? ` · ${f.note}` : ""}</p>
                </div>
              </div>
              <Button variant="ghost" className="rounded-2xl font-bold" onClick={() => save(items.filter((x) => x.id !== f.id))}>Remove</Button>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
