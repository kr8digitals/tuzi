import { z } from "zod";

// Client-safe study rules: quiz grading, points, streaks and course parsing.

export const questionSchema = z.object({
  question: z.string(),
  options: z.array(z.string()).min(2).max(5),
  answer_index: z.number().int().min(0),
  explanation: z.string(),
});
export type Question = z.infer<typeof questionSchema>;

export function parseQuestions(value: unknown): Question[] {
  const parsed = z.array(questionSchema).safeParse(value);
  if (!parsed.success) return [];
  return parsed.data.filter((q) => q.answer_index < q.options.length);
}

export const XP_PER_CORRECT = 10;

export function gradeQuiz(questions: Question[], answers: (number | null)[]) {
  const results = questions.map((q, i) => (answers[i] ?? null) === q.answer_index);
  const score = results.filter(Boolean).length;
  return { score, total: questions.length, results, xp: score * XP_PER_CORRECT };
}

// How a finished attempt is saved: which question of the quiz was asked and what was picked.
export type SavedAnswer = { q: number; a: number | null };

export function parseSavedAnswers(value: unknown): SavedAnswer[] {
  const parsed = z
    .array(z.object({ q: z.number().int().min(0), a: z.number().int().nullable() }))
    .safeParse(value);
  return parsed.success ? parsed.data : [];
}

// The questions of a quiz that the student got wrong in a saved attempt, by position in the quiz.
export function missedQuestions(questions: Question[], saved: SavedAnswer[]): number[] {
  const missed = new Set<number>();
  for (const { q, a } of saved) {
    const question = questions[q];
    if (question && a !== question.answer_index) missed.add(q);
  }
  return [...missed].sort((x, y) => x - y);
}

export const WEAK_BELOW_PERCENT = 70;

export type WeakTopic = { quizId: string; lectureId: string | null; title: string; percent: number };

// A topic is weak when the student's most recent attempt at its quiz scored under 70%.
// A later attempt at 70% or more clears it. Weakest first.
export function weakTopics(
  attempts: { quiz_id: string; score: number; total: number; created_at: string }[],
  quizzes: { id: string; lecture_id: string | null; title: string }[],
): WeakTopic[] {
  const latest = new Map<string, { score: number; total: number; at: number }>();
  for (const a of attempts) {
    const at = new Date(a.created_at).getTime();
    const seen = latest.get(a.quiz_id);
    if (!seen || at > seen.at) latest.set(a.quiz_id, { score: a.score, total: a.total, at });
  }
  const out: WeakTopic[] = [];
  for (const [quizId, last] of latest) {
    const quiz = quizzes.find((q) => q.id === quizId);
    if (!quiz || last.total <= 0) continue;
    const percent = Math.round((last.score / last.total) * 100);
    if (percent < WEAK_BELOW_PERCENT)
      out.push({ quizId, lectureId: quiz.lecture_id, title: quiz.title, percent });
  }
  return out.sort((a, b) => a.percent - b.percent);
}

// The Monday (UTC) that starts the week a date falls in, as YYYY-MM-DD.
export function weekStart(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

// Consecutive days of activity ending today, or yesterday when today has none yet.
export function computeStreak(activity: Date[], now: Date = new Date()): number {
  const days = new Set(activity.map(dayKey));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export type ParsedCourse = { code: string; title: string };

// "PHY 101 - Mechanics, mth102: Calculus" -> [{ code: "PHY 101", title: "Mechanics" }, ...]
export function parseCourses(input: string): ParsedCourse[] {
  const seen = new Set<string>();
  const out: ParsedCourse[] = [];
  for (const raw of input.split(/[\n,;]+/)) {
    const item = raw.trim();
    if (!item) continue;
    const match = /^([A-Za-z]{2,5})\s?(\d{3,4})\s*[-–—:]?\s*(.*)$/.exec(item);
    const code = match ? `${(match[1] ?? "").toUpperCase()} ${match[2] ?? ""}` : "";
    const title = match ? (match[3] ?? "").trim() || code : item;
    const key = (code || title).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ code, title });
  }
  return out;
}

export const STUDY_MODES = [
  { id: "teach", label: "Teach me from scratch" },
  { id: "revision", label: "Quick revision" },
  { id: "exam", label: "Exam prep" },
  { id: "discuss", label: "Discuss a topic" },
  { id: "deep", label: "Deep dive" },
] as const;
export type StudyMode = (typeof STUDY_MODES)[number]["id"];

export const MAX_RECORDING_SECONDS = 4 * 60 * 60;

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

// Tutors often write maths as \( … \) or \[ … \]; the lesson renderer reads $$ … $$.
export function normalizeMath(markdown: string): string {
  return markdown
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, body: string) => `$$${body}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, body: string) => `$$${body}$$`);
}

// Plain text the tutor can read aloud: no markdown, code or formula markup, capped at about a minute.
export function speakable(markdown: string, maxChars = 1000): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`>#|\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return stop > maxChars / 2 ? cut.slice(0, stop + 1) : cut;
}
