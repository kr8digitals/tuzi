import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Brain, Database, Shield, Activity } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import type { AuditEntry, Catalog, Overview } from "@/lib/admin";
import { adminCatalogQuery, pricingQuery } from "@/lib/data";
import { buildMotherAgentGraph, type MagNode, type StudentRow } from "@/lib/mother-agent-graph";
import { buildNetwork, parseNetworkRows } from "@/lib/network";
import { cn } from "@/lib/utils";

type ChatMsg = { role: "user" | "assistant"; content: string };

function GraphView({
  overview,
  students,
  catalog,
  audit,
}: {
  overview: Overview;
  students: StudentRow[];
  catalog: Catalog | null;
  audit: AuditEntry[];
}) {
  const graph = useMemo(
    () => buildMotherAgentGraph({ overview, students, catalog, audit }),
    [overview, students, catalog, audit],
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>("mother");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number; px: number; py: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const activeId = hovered ?? selected;
  const active = activeId ? (byId.get(activeId) ?? null) : null;

  const bounds = useMemo(() => {
    let minX = -500,
      maxX = 500,
      minY = -500,
      maxY = 500;
    for (const n of graph.nodes) {
      minX = Math.min(minX, n.x - 80);
      maxX = Math.max(maxX, n.x + 80);
      minY = Math.min(minY, n.y - 80);
      maxY = Math.max(maxY, n.y + 80);
    }
    return { minX, maxX, minY, maxY };
  }, [graph.nodes]);

  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  const viewW = width / zoom;
  const viewH = height / zoom;
  const viewX = bounds.minX + (width - viewW) / 2 - pan.x;
  const viewY = bounds.minY + (height - viewH) / 2 - pan.y;

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const handler = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      setZoom((z) => Math.min(4, Math.max(0.3, z * delta)));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  function startDrag(e: React.PointerEvent<SVGSVGElement>) {
    if ((e.target as Element).closest?.("[data-node]")) return;
    setDrag({ x: e.clientX, y: e.clientY, px: pan.x, py: pan.y });
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = viewW / Math.max(rect.width, 1);
    const scaleY = viewH / Math.max(rect.height, 1);
    setPan({
      x: drag.px + (e.clientX - drag.x) * scaleX,
      y: drag.py + (e.clientY - drag.y) * scaleY,
    });
  }
  function endDrag(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    setDrag(null);
    e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return (
    <div className="overflow-hidden rounded-3xl border-2 border-border bg-[oklch(0.16_0.03_285)] text-[oklch(0.92_0.02_285)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[oklch(0.3_0.05_285)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Brain className="size-5 text-[oklch(0.8_0.16_285)]" />
          <div>
            <p className="font-bold">Mother Agent knowledge graph</p>
            <p className="text-xs text-[oklch(0.72_0.03_285)]">
              Live platform intelligence map · {graph.stats.nodes} nodes · {graph.stats.links} links
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-xl border border-[oklch(0.35_0.05_285)] px-3 py-1 text-sm font-bold hover:bg-[oklch(0.24_0.04_285)]"
            onClick={() => setZoom((z) => Math.min(4, z * 1.2))}
          >
            +
          </button>
          <button
            type="button"
            className="rounded-xl border border-[oklch(0.35_0.05_285)] px-3 py-1 text-sm font-bold hover:bg-[oklch(0.24_0.04_285)]"
            onClick={() => setZoom((z) => Math.max(0.3, z / 1.2))}
          >
            −
          </button>
          <button
            type="button"
            className="rounded-xl border border-[oklch(0.35_0.05_285)] px-3 py-1 text-sm font-bold hover:bg-[oklch(0.24_0.04_285)]"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          role="img"
          aria-label="Mother Agent knowledge graph"
          className={cn(
            "h-[520px] w-full touch-none md:h-[680px]",
            drag ? "cursor-grabbing" : "cursor-grab",
          )}
          viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
        >
          <defs>
            <radialGradient id="ma-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="oklch(0.7 0.2 285)" stopOpacity="0.5" />
              <stop offset="100%" stopColor="oklch(0.7 0.2 285)" stopOpacity="0" />
            </radialGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* grid */}
          <g opacity={0.12} stroke="oklch(0.8 0.1 285)">
            {Array.from({ length: 18 }, (_, i) => (
              <circle key={i} cx={0} cy={0} r={(i + 1) * 60} fill="none" strokeWidth={0.6} />
            ))}
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI * 2) / 12;
              return (
                <line
                  key={i}
                  x1={Math.cos(a) * 1200}
                  y1={Math.sin(a) * 1200}
                  x2={Math.cos(a) * -1200}
                  y2={Math.sin(a) * -1200}
                  strokeWidth={0.5}
                />
              );
            })}
          </g>

          <circle cx={0} cy={0} r={120} fill="url(#ma-core)" />

          {graph.links.map((link, i) => {
            const a = byId.get(link.a);
            const b = byId.get(link.b);
            if (!a || !b) return null;
            const hot = activeId === link.a || activeId === link.b;
            return (
              <line
                key={`${link.a}-${link.b}-${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={
                  link.kind === "core"
                    ? "oklch(0.72 0.18 285)"
                    : link.kind === "event"
                      ? "oklch(0.75 0.12 30)"
                      : "oklch(0.6 0.08 260)"
                }
                strokeWidth={link.kind === "core" ? 1.4 : hot ? 1.1 : 0.55}
                opacity={hot ? 0.95 : link.kind === "core" ? 0.45 : 0.22}
              />
            );
          })}

          {graph.nodes.map((node) => {
            const hot = activeId === node.id;
            const dim =
              activeId &&
              !hot &&
              !graph.links.some(
                (l) =>
                  (l.a === activeId && l.b === node.id) || (l.b === activeId && l.a === node.id),
              );
            const showLabel =
              node.r >= 8 || hot || zoom > 1.1 || node.kind === "domain" || node.kind === "mother";
            return (
              <g
                key={node.id}
                data-node={node.id}
                onPointerEnter={() => setHovered(node.id)}
                onPointerLeave={() => setHovered((id) => (id === node.id ? null : id))}
                onClick={() => setSelected(node.id)}
                style={{ cursor: "pointer" }}
              >
                {hot && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.r + 6}
                    fill="none"
                    stroke={node.color}
                    strokeWidth={1.5}
                    opacity={0.9}
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r + (hot ? 1.5 : 0)}
                  fill={node.color}
                  fillOpacity={node.kind === "mother" ? 0.95 : node.kind === "domain" ? 0.75 : 0.55}
                  stroke={node.color}
                  strokeWidth={node.kind === "mother" ? 2 : 0.8}
                  opacity={dim ? 0.25 : 1}
                  filter={node.kind === "mother" || (hot && node.r > 8) ? "url(#glow)" : undefined}
                />
                {showLabel && (
                  <text
                    x={node.x}
                    y={node.y + node.r + 9}
                    textAnchor="middle"
                    fontSize={node.kind === "mother" ? 9 : node.kind === "domain" ? 7 : 5.5}
                    fontWeight={node.kind === "mother" || node.kind === "domain" ? 700 : 500}
                    fill={hot ? "oklch(0.96 0.01 285)" : "oklch(0.82 0.02 285)"}
                    opacity={dim ? 0.25 : 0.95}
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {node.label.length > 28 ? `${node.label.slice(0, 26)}…` : node.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-[oklch(0.12_0.03_285/0.85)] px-3 py-2 text-[10px] text-[oklch(0.72_0.03_285)] ring-1 ring-[oklch(0.35_0.05_285)]">
          drag to move · scroll to zoom · click nodes to inspect
        </div>
      </div>

      <div className="grid gap-3 border-t border-[oklch(0.3_0.05_285)] px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          {active ? (
            <div>
              <p className="text-sm font-bold">
                <span style={{ color: active.color }}>●</span> {active.label}
                <span className="ml-2 text-xs font-normal text-[oklch(0.68_0.03_285)]">
                  {active.kind}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-[oklch(0.72_0.03_285)] break-words">
                {active.meta}
              </p>
            </div>
          ) : (
            <p className="text-sm text-[oklch(0.72_0.03_285)]">Select a node to inspect it.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] font-bold">
          {(
            [
              ["mother", "var(--primary)"],
              ["domain", "var(--sun)"],
              ["student", "var(--coral)"],
              ["lecture", "oklch(0.7 0.16 300)"],
              ["chat", "oklch(0.7 0.12 250)"],
              ["plan", "oklch(0.72 0.17 155)"],
              ["feature", "oklch(0.74 0.16 200)"],
              ["audit", "oklch(0.75 0.1 20)"],
            ] as const
          ).map(([k, c]) => (
            <span
              key={k}
              className="inline-flex items-center gap-1 rounded-full bg-[oklch(0.22_0.04_285)] px-2 py-1"
            >
              <span className="size-2 rounded-full" style={{ background: c }} />
              {k}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MotherAgentChat() {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "I am the Mother Agent. I have the platform's live data in context. Ask me about students, courses, lectures, quizzes, payments, plans, the funnel, audit history, or what to improve next.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"ready" | "streaming">("ready");
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || status !== "ready") return;
    const nextHistory = messages.slice(-12).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content }]);
    setDraft("");
    setStatus("streaming");
    const replyIndex = messages.length + 1;
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/mother-agent", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ message: content, history: nextHistory }),
      });
      if (!response.ok || !response.body) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "The Mother Agent could not answer just now.";
        throw new Error(message);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        const snapshot = reply;
        setMessages((prev) =>
          prev.map((m, i) => (i === replyIndex ? { ...m, content: snapshot } : m)),
        );
      }
      if (!reply) {
        setMessages((prev) =>
          prev.map((m, i) => (i === replyIndex ? { ...m, content: "No response." } : m)),
        );
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        const msg =
          error instanceof Error ? error.message : "The Mother Agent could not answer just now.";
        setMessages((prev) => prev.map((m, i) => (i === replyIndex ? { ...m, content: msg } : m)));
      }
    } finally {
      abortRef.current = null;
      setStatus("ready");
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  return (
    <div className="card-pop flex min-h-[520px] flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b-2 border-border px-4 py-3">
        <div>
          <p className="font-bold">Mother Agent chat</p>
          <p className="text-sm text-muted-foreground">
            Ask questions. Request analysis. Command improvements.
          </p>
        </div>
        {status === "streaming" ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-xl border-2 font-bold"
            onClick={() => abortRef.current?.abort()}
          >
            Stop
          </Button>
        ) : null}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[92%] rounded-3xl px-4 py-3 text-sm",
                m.role === "user"
                  ? "rounded-tr-md bg-primary text-primary-foreground"
                  : "rounded-tl-md bg-muted text-foreground",
              )}
            >
              {m.role === "assistant" ? (
                m.content ? (
                  <MessageResponse>{m.content}</MessageResponse>
                ) : (
                  <span className="text-muted-foreground">Thinking…</span>
                )
              ) : (
                <p className="whitespace-pre-wrap">{m.content}</p>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex gap-2 border-t-2 border-border p-3">
        <Input
          aria-label="Message the Mother Agent"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about students, revenue, funnel, lectures, or what to fix next…"
          className="h-11 rounded-2xl border-2"
          disabled={status !== "ready"}
        />
        <Button
          type="submit"
          variant="chunky"
          className="h-11"
          disabled={status !== "ready" || !draft.trim()}
        >
          <Send className="size-4" />
          Send
        </Button>
      </form>
    </div>
  );
}

export function AdminMotherAgent({
  overview,
  students,
  catalog,
  audit,
  networkRows,
}: {
  overview: Overview;
  students: StudentRow[];
  catalog: Catalog | null;
  audit: AuditEntry[];
  networkRows: unknown;
}) {
  const queryClient = useQueryClient();
  const catalogQuery = useQuery({ ...adminCatalogQuery, enabled: !catalog });
  const liveCatalog = catalog ?? catalogQuery.data ?? null;
  const network = useMemo(() => buildNetwork(parseNetworkRows(networkRows)), [networkRows]);

  const motherFeature = liveCatalog?.features.find((f) => f.key === "mother_agent");
  const toggleMotherAgent = useMutation({
    mutationFn: async (live: boolean) => {
      const f = motherFeature;
      if (!f) throw new Error("Mother Agent feature not found.");
      const { error } = await supabase.rpc("admin_update_feature", {
        _key: "mother_agent",
        _live: live,
        _min_plan: f.min_plan,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminCatalogQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: pricingQuery.queryKey }),
      ]);
    },
  });

  const stats = [
    {
      icon: Database,
      label: "Known records",
      value: String(
        overview.students +
          overview.lectures +
          overview.quizzes_taken +
          overview.tutor_messages +
          audit.length,
      ),
    },
    { icon: Activity, label: "Live signals", value: String(overview.active_this_week) },
    { icon: Shield, label: "Audit events", value: String(audit.length) },
    { icon: Brain, label: "Agents born", value: String(overview.tutors_created) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(({ icon: Icon, label, value }) => (
          <div key={label} className="card-pop p-4">
            <Icon className="size-5 text-primary" />
            <p className="mt-2 font-display text-3xl font-extrabold">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="card-pop flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="font-bold">Mother Agent access for students</p>
          <p className="text-sm text-muted-foreground">
            When on, students on a plan that includes Mother Agent can open the network and learn
            from shared lessons. Admins always have access.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-muted-foreground">
            {motherFeature ? (motherFeature.live ? "On" : "Off") : "Loading…"}
          </span>
          <Switch
            checked={motherFeature?.live ?? false}
            disabled={!motherFeature || toggleMotherAgent.isPending}
            onCheckedChange={(checked) => toggleMotherAgent.mutate(checked)}
            aria-label="Enable Mother Agent for eligible students"
          />
        </div>
      </div>

      <GraphView overview={overview} students={students} catalog={liveCatalog} audit={audit} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <MotherAgentChat />

        <div className="space-y-4">
          <div className="card-pop p-5">
            <h2 className="text-xl font-bold">Data coverage</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The Mother Agent reads live admin data. Deleted-record archiving needs a DB
              archive/event table (Lovable).
            </p>
            <div className="mt-4 grid gap-2 text-sm">
              {[
                ["Students / profiles", String(overview.students), "live"],
                ["Courses & network nodes", String(network.nodes.length), "live"],
                ["Lectures", String(overview.lectures), "live"],
                ["Quiz attempts", String(overview.quizzes_taken), "live"],
                ["Tutor messages", String(overview.tutor_messages), "live"],
                ["Audit events", String(audit.length), "live"],
                [
                  "Plans / features",
                  String((liveCatalog?.plans.length ?? 0) + (liveCatalog?.features.length ?? 0)),
                  "live",
                ],
                ["Deleted records archive", "not configured", "needs DB"],
              ].map(([label, value, status]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-3 py-2"
                >
                  <span>{label}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-bold">{value}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-bold",
                        status === "live"
                          ? "bg-primary/10 text-primary"
                          : "bg-secondary text-secondary-foreground",
                      )}
                    >
                      {status}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card-pop p-5">
            <h2 className="text-xl font-bold">Recent signals</h2>
            <div className="mt-4 space-y-3">
              {audit.slice(0, 8).map((entry) => (
                <div key={entry.id} className="border-b border-border pb-3 last:border-0 last:pb-0">
                  <p className="font-medium">{entry.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.actor_email || "system"} ·{" "}
                    {new Date(entry.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
              ))}
              {audit.length === 0 ? (
                <p className="text-sm text-muted-foreground">No audit events yet.</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
