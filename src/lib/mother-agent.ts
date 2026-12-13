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
