import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import { requireActive } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/offline")({
  head: () => ({
    meta: [{ title: `Offline lessons — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    await requireActive(queryClient);
  },
  component: OfflinePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Saved = { id: string; title: string; topic: string | null; summary: string | null; lesson: string | null; savedAt: string };

function OfflinePage() {
  const [items, setItems] = useState<Saved[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("tuzi.offline.lectures");
      setItems(raw ? (JSON.parse(raw) as Saved[]) : []);
    } catch {
      setItems([]);
    }
  }, []);

  function remove(id: string) {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    localStorage.setItem("tuzi.offline.lectures", JSON.stringify(next));
  }

  return (
    <AppShell>
      <div className="flex items-start gap-3">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
          <WifiOff className="size-6" />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold">Offline lessons</h1>
          <p className="mt-1 text-muted-foreground">Lessons you saved on this device for offline reading.</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card-pop mt-6 p-6">
          <p className="font-bold">No offline lessons yet.</p>
          <p className="mt-2 text-muted-foreground">Open a lecture and tap “Save offline” to keep it available on this device.</p>
          <Button asChild variant="chunky" className="mt-4">
            <Link to="/library">Go to library</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {items.map((item) => (
            <div key={item.id} className="card-pop p-5">
              <p className="font-bold">{item.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.topic || "Saved lesson"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Saved {new Date(item.savedAt).toLocaleString()}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
                  <Link to="/lecture/$lectureId" params={{ lectureId: item.id }}>Open lesson</Link>
                </Button>
                <Button variant="ghost" className="rounded-2xl font-bold" onClick={() => remove(item.id)}>Remove</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
