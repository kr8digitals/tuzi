import { z } from "zod";

// The Mother Agent's map: universities, departments and courses as a graph, built from counts
// only. No student, note or conversation ever enters it.

const rowSchema = z.object({
  institution: z.string(),
  department: z.string().nullable(),
  code: z.string().nullable(),
  title: z.string().nullable(),
  students: z.number(),
  lectures: z.number(),
});
export type NetworkRow = z.infer<typeof rowSchema>;
export const parseNetworkRows = (value: unknown): NetworkRow[] => z.array(rowSchema).catch([]).parse(value);

export type NodeKind = "mother" | "university" | "department" | "course";
export type NetNode = {
  id: string;
  kind: NodeKind;
  label: string;
  parent: string | null;
  students: number;
  lectures: number;
  x: number;
  y: number;
  r: number;
};
export type NetLink = { a: string; b: string; shared: boolean };
export type SharedCourse = { key: string; label: string; universities: string[] };
export type Network = { nodes: NetNode[]; links: NetLink[]; shared: SharedCourse[] };

const norm = (value: string) => value.trim().toLowerCase();
const courseKey = (row: NetworkRow) => (row.code ?? "").replace(/\s+/g, "").toUpperCase() || norm(row.title ?? "");

// Radial layout: the Mother Agent in the middle, universities around it, their departments
// and courses fanning outwards. Courses taught at more than one university are joined.
export function buildNetwork(rows: NetworkRow[]): Network {
  const nodes: NetNode[] = [
    { id: "mother", kind: "mother", label: "Mother Agent", parent: null, students: 0, lectures: 0, x: 0, y: 0, r: 26 },
  ];
  const links: NetLink[] = [];
  const byUni = new Map<string, NetworkRow[]>();
  for (const row of rows) {
    if (!row.institution.trim()) continue;
    const key = norm(row.institution);
    byUni.set(key, [...(byUni.get(key) ?? []), row]);
  }
  const unis = [...byUni.entries()].sort(([a], [b]) => a.localeCompare(b));
  const ring = 230 + unis.length * 28;
  const courseSpots = new Map<string, { label: string; ids: string[]; unis: Set<string> }>();

  unis.forEach(([uniKey, uniRows], i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(unis.length, 1);
    const uniId = `u:${uniKey}`;
    const ux = Math.cos(angle) * ring;
    const uy = Math.sin(angle) * ring;
    const byDept = new Map<string, NetworkRow[]>();
    for (const row of uniRows) {
      const key = norm(row.department ?? "") || "general";
      byDept.set(key, [...(byDept.get(key) ?? []), row]);
    }
    const depts = [...byDept.entries()].sort(([a], [b]) => a.localeCompare(b));
    const students = depts.reduce((sum, [, d]) => sum + Math.max(...d.map((r) => r.students)), 0);
    nodes.push({
      id: uniId,
      kind: "university",
      label: uniRows[0]?.institution.trim() ?? uniKey,
      parent: "mother",
      students,
      lectures: uniRows.reduce((sum, r) => sum + r.lectures, 0),
      x: ux,
      y: uy,
      r: Math.min(12 + Math.sqrt(students) * 2, 22),
    });
    links.push({ a: "mother", b: uniId, shared: false });
    const spread = Math.min(((2 * Math.PI) / Math.max(unis.length, 1)) * 0.85, Math.PI * 0.9);

    depts.forEach(([deptKey, deptRows], d) => {
      const dAngle = angle + (depts.length === 1 ? 0 : (d / (depts.length - 1) - 0.5) * spread);
      const deptId = `d:${uniKey}:${deptKey}`;
      const dx = ux + Math.cos(dAngle) * 150;
      const dy = uy + Math.sin(dAngle) * 150;
      nodes.push({
        id: deptId,
        kind: "department",
        label: deptRows[0]?.department?.trim() || "General studies",
        parent: uniId,
        students: Math.max(...deptRows.map((r) => r.students)),
        lectures: deptRows.reduce((sum, r) => sum + r.lectures, 0),
        x: dx,
        y: dy,
        r: 7,
      });
      links.push({ a: uniId, b: deptId, shared: false });
      const courses = deptRows.filter((r) => courseKey(r));
      const fan = Math.min(1.4, 0.35 * courses.length);
      courses.forEach((row, c) => {
        const cAngle = dAngle + (courses.length === 1 ? 0 : (c / (courses.length - 1) - 0.5) * fan);
        const reach = 85 + (c % 2) * 34;
        const key = courseKey(row);
        const courseId = `c:${uniKey}:${deptKey}:${key}`;
        const label = [row.code?.trim(), row.title?.trim()].filter(Boolean).join(" · ");
        nodes.push({
          id: courseId,
          kind: "course",
          label,
          parent: deptId,
          students: row.students,
          lectures: row.lectures,
          x: dx + Math.cos(cAngle) * reach,
          y: dy + Math.sin(cAngle) * reach,
          r: 4.5,
        });
        links.push({ a: deptId, b: courseId, shared: false });
        const spot = courseSpots.get(key) ?? { label, ids: [], unis: new Set<string>() };
        spot.ids.push(courseId);
        spot.unis.add(uniRows[0]?.institution.trim() ?? uniKey);
        courseSpots.set(key, spot);
      });
    });
  });

  const shared: SharedCourse[] = [];
  for (const [key, spot] of courseSpots) {
    if (spot.unis.size < 2) continue;
    shared.push({ key, label: spot.label, universities: [...spot.unis] });
    for (let i = 1; i < spot.ids.length; i += 1) {
      const a = spot.ids[i - 1];
      const b = spot.ids[i];
      if (a && b) links.push({ a, b, shared: true });
    }
  }
  return { nodes, links, shared: shared.sort((a, b) => b.universities.length - a.universities.length) };
}

// An unlabelled network for illustration on public pages. It stands for no real university.
export function illustrationNetwork(): Network {
  const rows: NetworkRow[] = [];
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let u = 0; u < 7; u += 1) {
    const depts = 2 + Math.floor(next() * 2);
    for (let d = 0; d < depts; d += 1) {
      const courses = 2 + Math.floor(next() * 4);
      for (let c = 0; c < courses; c += 1) {
        rows.push({
          institution: `u${u}`,
          department: `d${d}`,
          code: `C${Math.floor(next() * 14)}`,
          title: null,
          students: 1 + Math.floor(next() * 30),
          lectures: 0,
        });
      }
    }
  }
  return buildNetwork(rows);
}
