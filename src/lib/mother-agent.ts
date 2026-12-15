import { z } from "zod";

// Shared lesson shapes for the Mother Agent explorer. Data comes from server RPCs
// (created by Lovable). No private student identity is exposed.

export const sharedLessonSchema = z.object({
  id: z.string(),
  title: z.string().catch("Untitled lesson"),
  topic: z.string().catch(""),
  summary: z.string().catch(""),
  lesson: z.string().catch(""),
  created_at: z.string().catch(""),
  course_code: z.string().nullable().catch(null),
  course_title: z.string().nullable().catch(null),
  institution: z.string().nullable().catch(null),
  department: z.string().nullable().catch(null),
});
export type SharedLesson = z.infer<typeof sharedLessonSchema>;

export const sharedLessonListSchema = z.array(
  sharedLessonSchema.omit({ lesson: true }).extend({ lesson: z.string().catch("").optional() }),
);
export type SharedLessonSummary = z.infer<typeof sharedLessonListSchema>[number];

export function parseSharedLessons(value: unknown): SharedLessonSummary[] {
  const parsed = sharedLessonListSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function parseSharedLesson(value: unknown): SharedLesson | null {
  const parsed = sharedLessonSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// What admins see when moderating shared lessons. No student identity is included.
const moderatedLessonSchema = z.object({
  id: z.string(),
  title: z.string().catch("Untitled lesson"),
  topic: z.string().catch(""),
  shared_at: z.string().nullable().catch(null),
  hidden_at: z.string().nullable().catch(null),
  expired: z.boolean().catch(false),
  course_code: z.string().nullable().catch(null),
  institution: z.string().nullable().catch(null),
  reports: z.number().catch(0),
  reasons: z.array(z.string()).catch([]),
});
export type ModeratedLesson = z.infer<typeof moderatedLessonSchema>;

export function parseModeratedLessons(value: unknown): ModeratedLesson[] {
  const parsed = z.array(moderatedLessonSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}
