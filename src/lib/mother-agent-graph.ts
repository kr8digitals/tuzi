import type { AuditEntry, Catalog, Overview } from "@/lib/admin";
import { formatNaira } from "@/lib/brand";

export type MagNodeKind =
  | "mother"
  | "domain"
  | "plan"
  | "feature"
  | "student"
  | "course"
  | "lecture"
  | "quiz"
  | "chat"
  | "audit"
  | "funnel"
  | "campaign"
  | "setting";

export type MagNode = {
  id: string;
  kind: MagNodeKind;
  label: string;
  meta: string;
  x: number;
  y: number;
  r: number;
  color: string;
};

export type MagLink = { a: string; b: string; kind: "core" | "data" | "event" };

export type MagGraph = {
  nodes: MagNode[];
  links: MagLink[];
  stats: { nodes: number; links: number; students: number; records: number };
};

export type StudentRow = {
  id: string;
  email: string;
  preferred_name: string;
  institution: string;
  department: string;
  level: string;
  agent_name: string;
  onboarded: boolean;
  onboarding_step: number;
  chosen_plan: string;
  joined_at: string;
  is_tester: boolean;
  plan: string;
  paid_until: string | null;
  lectures: number;
  quizzes_taken: number;
  tutor_messages: number;
  last_active: string | null;
};

const COLORS: Record<MagNodeKind, string> = {
  mother: "var(--primary)",
  domain: "var(--sun)",
  plan: "oklch(0.72 0.17 155)",
  feature: "oklch(0.74 0.16 200)",
  student: "var(--coral)",
  course: "oklch(0.78 0.14 80)",
  lecture: "oklch(0.7 0.16 300)",
  quiz: "oklch(0.72 0.17 30)",
  chat: "oklch(0.7 0.12 250)",
  audit: "oklch(0.75 0.1 20)",
  funnel: "oklch(0.8 0.14 140)",
  campaign: "oklch(0.78 0.16 60)",
  setting: "oklch(0.72 0.08 285)",
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function place(
  cx: number,
  cy: number,
  radius: number,
  index: number,
  total: number,
  jitterSeed: string,
) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(total, 1);
  const j = (hash(jitterSeed) % 17) - 8;
  const r = radius + j * 4;
  return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
}

export function buildMotherAgentGraph(input: {
  overview: Overview;
  students: StudentRow[];
  catalog: Catalog | null;
  audit: AuditEntry[];
}): MagGraph {
  const { overview, students, catalog, audit } = input;
  const nodes: MagNode[] = [];
  const links: MagLink[] = [];
  const seen = new Set<string>();

  function addNode(node: MagNode) {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  }
  function link(a: string, b: string, kind: MagLink["kind"] = "data") {
    if (!seen.has(a) || !seen.has(b)) return;
    links.push({ a, b, kind });
  }

  addNode({
    id: "mother",
    kind: "mother",
    label: "MOTHER AGENT",
    meta: "Root intelligence · all systems",
    x: 0,
    y: 0,
    r: 34,
    color: COLORS.mother,
  });

  const domains: { id: string; label: string; meta: string; angle: number; radius: number }[] = [
    {
      id: "dom:users",
      label: "Users & Identity",
      meta: `${overview.students} students`,
      angle: -90,
      radius: 260,
    },
    {
      id: "dom:learning",
      label: "Learning Graph",
      meta: `${overview.lectures} lectures · ${overview.quizzes_taken} quizzes`,
      angle: -30,
      radius: 280,
    },
    {
      id: "dom:commerce",
      label: "Commerce",
      meta: `${formatNaira(overview.revenue_30d)} / 30d`,
      angle: 30,
      radius: 260,
    },
    {
      id: "dom:platform",
      label: "Platform Control",
      meta: "plans · features · settings",
      angle: 90,
      radius: 270,
    },
    {
      id: "dom:events",
      label: "Event Ledger",
      meta: `${audit.length} audit records`,
      angle: 150,
      radius: 280,
    },
    {
      id: "dom:growth",
      label: "Growth & Funnel",
      meta: `${overview.funnel.signed_up} signups`,
      angle: 210,
      radius: 260,
    },
    {
      id: "dom:vault",
      label: "Memory Vault",
      meta: "records · archives · audit trail",
      angle: 270,
      radius: 250,
    },
    {
      id: "dom:lineage",
      label: "Agent Lineage",
      meta: `${overview.tutors_created} agents born`,
      angle: -150,
      radius: 290,
    },
  ];

  domains.forEach((d, i) => {
    const pos = place(0, 0, d.radius, i, domains.length, d.id);
    addNode({
      id: d.id,
      kind: "domain",
      label: d.label,
      meta: d.meta,
      x: pos.x,
      y: pos.y,
      r: 18,
      color: COLORS.domain,
    });
    link("mother", d.id, "core");
  });

  // Plans & features
  const plans = catalog?.plans ?? [];
  const features = catalog?.features ?? [];
  plans.forEach((p, i) => {
    const base = nodes.find((n) => n.id === "dom:platform")!;
    const pos = place(base.x, base.y, 140, i, Math.max(plans.length, 1), p.id);
    const id = `plan:${p.id}`;
    addNode({
      id,
      kind: "plan",
      label: p.name,
      meta: `${formatNaira(p.price)} · ${p.storage_gb}GB`,
      x: pos.x,
      y: pos.y,
      r: 12,
      color: COLORS.plan,
    });
    link("dom:platform", id);
  });
  features.forEach((f, i) => {
    const base = nodes.find((n) => n.id === "dom:platform")!;
    const pos = place(base.x, base.y, 240, i, Math.max(features.length, 1), f.key);
    const id = `feat:${f.key}`;
    addNode({
      id,
      kind: "feature",
      label: f.label,
      meta: `${f.min_plan} · ${f.live ? "live" : "soon"}`,
      x: pos.x,
      y: pos.y,
      r: 6,
      color: COLORS.feature,
    });
    link(
      `plan:${f.min_plan}` in Object.fromEntries(plans.map((p) => [p.id, 1]))
        ? `plan:${f.min_plan}`
        : "dom:platform",
      id,
    );
  });

  // Settings / campaign
  const plat = nodes.find((n) => n.id === "dom:platform")!;
  const settings = [
    {
      id: "set:campaign",
      label: overview.campaign.active ? "Campaign ACTIVE" : "Campaign idle",
      meta: `${overview.campaign.hours}h · ${overview.campaign.subscriptions} subs`,
    },
    {
      id: "set:tips",
      label: "Upgrade tips",
      meta: overview.upgrade_tips_enabled
        ? `on · ${overview.upgrade_cooldown_days}d cooldown`
        : "off",
    },
    { id: "set:seats", label: "Tester seats", meta: `${overview.tester_seats} seats` },
  ];
  settings.forEach((s, i) => {
    const pos = place(plat.x, plat.y, 90, i, settings.length, s.id);
    addNode({
      id: s.id,
      kind: "setting",
      label: s.label,
      meta: s.meta,
      x: pos.x,
      y: pos.y,
      r: 7,
      color: COLORS.setting,
    });
    link("dom:platform", s.id);
  });

  // Funnel
  const growth = nodes.find((n) => n.id === "dom:growth")!;
  const funnelSteps = [
    ["signed_up", overview.funnel.signed_up],
    ["started_setup", overview.funnel.started_setup],
    ["studies_given", overview.funnel.studies_given],
    ["tutor_named", overview.funnel.tutor_named],
    ["tutor_created", overview.funnel.tutor_created],
    ["plan_chosen", overview.funnel.plan_chosen],
    ["paid", overview.funnel.paid],
  ] as const;
  funnelSteps.forEach(([name, value], i) => {
    const pos = place(growth.x, growth.y, 150, i, funnelSteps.length, name);
    const id = `funnel:${name}`;
    addNode({
      id,
      kind: "funnel",
      label: name.replace(/_/g, " "),
      meta: String(value),
      x: pos.x,
      y: pos.y,
      r: 8,
      color: COLORS.funnel,
    });
    link("dom:growth", id);
    const prev = funnelSteps[i - 1];
    if (prev) link(`funnel:${prev[0]}`, id, "core");
  });

  // Campaign / commerce
  const com = nodes.find((n) => n.id === "dom:commerce")!;
  const commerce = [
    {
      id: "camp:main",
      label: overview.campaign.name || "Launch offer",
      meta: overview.campaign.active ? "active" : "inactive",
    },
    { id: "rev:30d", label: "Revenue 30d", meta: formatNaira(overview.revenue_30d) },
    { id: "pay:paying", label: "Paying", meta: String(overview.paying) },
    { id: "pay:expired", label: "Expired", meta: String(overview.expired) },
    {
      id: "pay:awaiting",
      label: "Awaiting activation",
      meta: String(overview.awaiting_activation),
    },
  ];
  commerce.forEach((c, i) => {
    const pos = place(com.x, com.y, 140, i, commerce.length, c.id);
    addNode({
      id: c.id,
      kind: "campaign",
      label: c.label,
      meta: c.meta,
      x: pos.x,
      y: pos.y,
      r: 8,
      color: COLORS.campaign,
    });
    link("dom:commerce", c.id);
  });

  // Students (cap visual nodes but represent all)
  const users = nodes.find((n) => n.id === "dom:users")!;
  const maxStudents = 60;
  const shown = students.slice(0, maxStudents);
  shown.forEach((s, i) => {
    const pos = place(users.x, users.y, 170 + (i % 3) * 55, i, Math.max(shown.length, 1), s.id);
    const id = `stu:${s.id}`;
    const name = s.preferred_name || s.email?.split("@")[0] || "student";
    addNode({
      id,
      kind: "student",
      label: name,
      meta: [s.institution, s.department, s.plan].filter(Boolean).join(" · ") || s.email,
      x: pos.x,
      y: pos.y,
      r: 5 + Math.min(s.lectures, 8) * 0.5,
      color: COLORS.student,
    });
    link("dom:users", id);
    // per-student activity satellites
    const satellites = [
      s.lectures > 0
        ? { k: "lec", label: `${s.lectures} lectures`, kind: "lecture" as const }
        : null,
      s.quizzes_taken > 0
        ? { k: "qz", label: `${s.quizzes_taken} quizzes`, kind: "quiz" as const }
        : null,
      s.tutor_messages > 0
        ? { k: "msg", label: `${s.tutor_messages} chats`, kind: "chat" as const }
        : null,
    ].filter(Boolean) as { k: string; label: string; kind: MagNodeKind }[];
    satellites.forEach((sat, si) => {
      const sp = place(pos.x, pos.y, 34, si, Math.max(satellites.length, 1), id + sat.k);
      const sid = `${id}:${sat.k}`;
      addNode({
        id: sid,
        kind: sat.kind,
        label: sat.label,
        meta: name,
        x: sp.x,
        y: sp.y,
        r: 3.5,
        color: COLORS[sat.kind],
      });
      link(id, sid);
      if (sat.kind === "lecture") link("dom:learning", sid);
      if (sat.kind === "quiz") link("dom:learning", sid);
      if (sat.kind === "chat") link("dom:learning", sid);
    });
  });
  if (students.length > maxStudents) {
    const pos = place(users.x, users.y, 320, 0, 1, "more");
    addNode({
      id: "stu:more",
      kind: "student",
      label: `+${students.length - maxStudents} more`,
      meta: "students not rendered",
      x: pos.x,
      y: pos.y,
      r: 10,
      color: COLORS.student,
    });
    link("dom:users", "stu:more");
  }

  // Audit events
  const ev = nodes.find((n) => n.id === "dom:events")!;
  const shownAudit = audit.slice(0, 40);
  shownAudit.forEach((a, i) => {
    const pos = place(ev.x, ev.y, 150 + (i % 4) * 35, i, Math.max(shownAudit.length, 1), a.id);
    const id = `audit:${a.id}`;
    addNode({
      id,
      kind: "audit",
      label: a.action,
      meta: a.actor_email || "system",
      x: pos.x,
      y: pos.y,
      r: 4,
      color: COLORS.audit,
    });
    link("dom:events", id, "event");
  });

  // Memory vault
  const vault = nodes.find((n) => n.id === "dom:vault")!;
  const vaultNodes = [
    { id: "vault:profiles", label: "Profiles", meta: String(overview.students) },
    { id: "vault:lectures", label: "Lecture records", meta: String(overview.lectures) },
    { id: "vault:quizzes", label: "Quiz records", meta: String(overview.quizzes_taken) },
    { id: "vault:messages", label: "Chat records", meta: String(overview.tutor_messages) },
    { id: "vault:audit", label: "Audit trail", meta: String(audit.length) },
    { id: "vault:archive", label: "Archive / deletions", meta: "DB archive pending" },
  ];
  vaultNodes.forEach((v, i) => {
    const pos = place(vault.x, vault.y, 130, i, vaultNodes.length, v.id);
    addNode({
      id: v.id,
      kind: "setting",
      label: v.label,
      meta: v.meta,
      x: pos.x,
      y: pos.y,
      r: 8,
      color: COLORS.setting,
    });
    link("dom:vault", v.id);
  });
  link("dom:vault", "dom:events", "core");

  // Agent lineage
  const lineage = nodes.find((n) => n.id === "dom:lineage")!;
  const agentNodes = students
    .filter((s) => s.onboarded && s.agent_name)
    .slice(0, 50)
    .map((s) => ({
      id: `agent:${s.id}`,
      label: s.agent_name,
      meta: `born for ${s.preferred_name || s.email?.split("@")[0] || "student"}`,
    }));
  if (agentNodes.length === 0) {
    agentNodes.push({
      id: "agent:none",
      label: "No agents born yet",
      meta: "waiting for first tutor",
    });
  }
  agentNodes.forEach((a, i) => {
    const pos = place(
      lineage.x,
      lineage.y,
      140 + (i % 3) * 40,
      i,
      Math.max(agentNodes.length, 1),
      a.id,
    );
    addNode({
      id: a.id,
      kind: "chat",
      label: a.label,
      meta: a.meta,
      x: pos.x,
      y: pos.y,
      r: 5,
      color: COLORS.chat,
    });
    link("dom:lineage", a.id);
    link("mother", a.id, "core");
  });

  // Learning totals
  const learn = nodes.find((n) => n.id === "dom:learning")!;
  const learnNodes = [
    { id: "learn:lectures", label: "Lectures", meta: String(overview.lectures) },
    { id: "learn:quizzes", label: "Quizzes taken", meta: String(overview.quizzes_taken) },
    { id: "learn:messages", label: "Tutor messages", meta: String(overview.tutor_messages) },
    {
      id: "learn:minutes",
      label: "Minutes recorded",
      meta: String(Math.round(overview.recorded_minutes)),
    },
    { id: "learn:active", label: "Active 7d", meta: String(overview.active_this_week) },
  ];
  learnNodes.forEach((l, i) => {
    const pos = place(learn.x, learn.y, 120, i, learnNodes.length, l.id);
    addNode({
      id: l.id,
      kind: "lecture",
      label: l.label,
      meta: l.meta,
      x: pos.x,
      y: pos.y,
      r: 9,
      color: COLORS.lecture,
    });
    link("dom:learning", l.id);
  });

  const records =
    overview.students +
    overview.lectures +
    overview.quizzes_taken +
    overview.tutor_messages +
    audit.length;
  return {
    nodes,
    links,
    stats: { nodes: nodes.length, links: links.length, students: overview.students, records },
  };
}
