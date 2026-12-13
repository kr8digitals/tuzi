import { useEffect, useMemo, useRef, useState } from "react";

import type { NetLink, NetNode, Network } from "@/lib/network";
import { cn } from "@/lib/utils";

type Props = {
  network: Network;
  className?: string;
  onSelectCourse?: (node: NetNode) => void;
  selectedId?: string | null;
};

function mix(colorVar: string, pct: number) {
  return `color-mix(in oklch, var(${colorVar}) ${pct}%, transparent)`;
}

function nodeFill(kind: NetNode["kind"]) {
  if (kind === "mother") return "var(--primary)";
  if (kind === "university") return "var(--sun)";
  if (kind === "department") return mix("--secondary-foreground", 18);
  return mix("--coral", 85);
}

function nodeStroke(kind: NetNode["kind"]) {
  if (kind === "mother") return "var(--primary)";
  if (kind === "university") return mix("--sun-foreground", 35);
  if (kind === "department") return "var(--border)";
  return "var(--coral)";
}

function labelFor(node: NetNode) {
  if (node.kind === "mother") return node.label;
  if (node.kind === "course")
    return node.label.length > 26 ? `${node.label.slice(0, 24)}…` : node.label;
  return node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label;
}

function linkKey(link: NetLink) {
  return [link.a, link.b, link.shared ? "s" : "n"].join("|");
}

export function MotherAgentMap({ network, className, onSelectCourse, selectedId }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number; px: number; py: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const byId = useMemo(() => new Map(network.nodes.map((n) => [n.id, n])), [network.nodes]);
  const activeId = hovered ?? selectedId ?? null;
  const active = activeId ? (byId.get(activeId) ?? null) : null;

  const bounds = useMemo(() => {
    if (network.nodes.length === 0) return { minX: -300, maxX: 300, minY: -300, maxY: 300 };
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of network.nodes) {
      minX = Math.min(minX, n.x - n.r - 30);
      maxX = Math.max(maxX, n.x + n.r + 30);
      minY = Math.min(minY, n.y - n.r - 30);
      maxY = Math.max(maxY, n.y + n.r + 30);
    }
    return { minX, maxX, minY, maxY };
  }, [network.nodes]);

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
      setZoom((z) => Math.min(3, Math.max(0.45, z * delta)));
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

  function reset() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  return (
    <div className={cn("card-pop overflow-hidden", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border px-4 py-3">
        <div>
          <p className="font-bold">Mother Agent network</p>
          <p className="text-sm text-muted-foreground">
            Universities, departments and courses connected through shared learning.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-xl border-2 border-border px-3 py-1.5 text-sm font-bold hover:border-primary"
            onClick={() => setZoom((z) => Math.min(3, z * 1.15))}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="rounded-xl border-2 border-border px-3 py-1.5 text-sm font-bold hover:border-primary"
            onClick={() => setZoom((z) => Math.max(0.45, z / 1.15))}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="rounded-xl border-2 border-border px-3 py-1.5 text-sm font-bold hover:border-primary"
            onClick={reset}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="relative bg-background">
        <svg
          ref={svgRef}
          role="img"
          aria-label="Mother Agent network map"
          className={cn(
            "h-[420px] w-full touch-none md:h-[560px]",
            drag ? "cursor-grabbing" : "cursor-grab",
          )}
          viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
        >
          <defs>
            <radialGradient id="mother-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g opacity={0.18}>
            {Array.from({ length: 7 }, (_, i) => (
              <circle
                key={i}
                cx={0}
                cy={0}
                r={(i + 1) * 110}
                fill="none"
                stroke="var(--border)"
                strokeWidth={1}
              />
            ))}
          </g>

          {network.links.map((link) => {
            const a = byId.get(link.a);
            const b = byId.get(link.b);
            if (!a || !b) return null;
            const hot = activeId === link.a || activeId === link.b;
            return (
              <line
                key={linkKey(link)}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={link.shared ? "var(--coral)" : "var(--border)"}
                strokeWidth={link.shared ? 2.2 : hot ? 1.6 : 1}
                strokeDasharray={link.shared ? "5 4" : undefined}
                opacity={link.shared ? 0.9 : hot ? 0.9 : 0.55}
              />
            );
          })}

          <circle cx={0} cy={0} r={70} fill="url(#mother-glow)" />

          {network.nodes.map((node) => {
            const hot = activeId === node.id || active?.parent === node.id;
            const selected = selectedId === node.id;
            const isCourse = node.kind === "course";
            return (
              <g
                key={node.id}
                data-node={node.id}
                onPointerEnter={() => setHovered(node.id)}
                onPointerLeave={() => setHovered((id) => (id === node.id ? null : id))}
                onClick={() => isCourse && onSelectCourse?.(node)}
                style={{ cursor: isCourse && onSelectCourse ? "pointer" : "default" }}
              >
                {selected ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.r + 5}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth={2}
                  />
                ) : null}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r + (hot ? 2 : 0)}
                  fill={nodeFill(node.kind)}
                  stroke={nodeStroke(node.kind)}
                  strokeWidth={node.kind === "mother" ? 2.5 : 1.5}
                  opacity={
                    activeId &&
                    !hot &&
                    activeId !== node.id &&
                    active?.parent !== node.id &&
                    node.parent !== activeId
                      ? 0.55
                      : 1
                  }
                />
                {(node.kind !== "course" || hot || selected || zoom > 1.2) && (
                  <text
                    x={node.x}
                    y={node.y + node.r + (node.kind === "mother" ? 16 : 12)}
                    textAnchor="middle"
                    fontSize={node.kind === "mother" ? 11 : node.kind === "university" ? 9 : 8}
                    fontWeight={node.kind === "mother" || node.kind === "university" ? 700 : 600}
                    fill="var(--foreground)"
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {labelFor(node)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute bottom-3 left-3 rounded-2xl bg-background/90 px-3 py-2 text-xs font-medium text-muted-foreground shadow-sm ring-1 ring-border">
          Drag to move · Scroll to zoom · Hover for details
        </div>
      </div>

      <div className="grid gap-3 border-t-2 border-border px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          {active ? (
            <p className="text-sm">
              <span className="font-bold">{active.label}</span>{" "}
              <span className="text-muted-foreground">
                · {active.kind}
                {active.students > 0
                  ? ` · ${active.students} student${active.students === 1 ? "" : "s"}`
                  : ""}
                {active.lectures > 0
                  ? ` · ${active.lectures} lecture${active.lectures === 1 ? "" : "s"}`
                  : ""}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Hover or select a node to see details.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {(["mother", "university", "department", "course"] as const).map((kind) => (
            <span
              key={kind}
              className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1"
            >
              <span className="size-2.5 rounded-full" style={{ background: nodeFill(kind) }} />
              {kind === "mother" ? "Mother Agent" : kind.charAt(0).toUpperCase() + kind.slice(1)}
            </span>
          ))}
        </div>
      </div>

      {network.shared.length > 0 ? (
        <div className="border-t-2 border-border px-4 py-3">
          <p className="text-sm font-bold">Shared courses across universities</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {network.shared.slice(0, 8).map((s) => (
              <span
                key={s.key}
                className="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground"
              >
                {s.label} · {s.universities.length} universities
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
