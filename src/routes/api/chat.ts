import { createFileRoute } from "@tanstack/react-router";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { NOT_ACTIVE, callerHasAccess } from "@/lib/access.server";
import {
  TUTOR_MODEL,
  buildTutorInstructions,
  describeAiError,
  userClientFromRequest,
} from "@/lib/tutor.server";

const bodySchema = z.object({
  message: z.string().trim().min(1).max(8000),
  courseId: z.string().uuid().nullable(),
  mode: z.enum(["teach", "revision", "exam", "discuss", "deep"]),
});

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Streams the tutor's reply as plain text and saves both sides of the exchange.
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await userClientFromRequest(request);
        if (!auth) return fail(401, "Please sign in again.");
        const { supabase, userId } = auth;
        if (!(await callerHasAccess(supabase))) return fail(402, NOT_ACTIVE);
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(400, "That message could not be sent.");
        const { message, courseId, mode } = parsed.data;

        const [profile, course, history, notes] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", userId).single(),
          courseId
            ? supabase.from("courses").select("code, title, lecturer").eq("id", courseId).maybeSingle()
            : Promise.resolve({ data: null }),
          supabase
            .from("chat_messages")
            .select("role, content")
            .order("created_at", { ascending: false })
            .limit(24),
          courseId
            ? supabase
                .from("lectures")
                .select("title, summary")
                .eq("course_id", courseId)
                .eq("status", "ready")
                .order("created_at", { ascending: false })
                .limit(4)
            : supabase
                .from("lectures")
                .select("title, summary")
                .eq("status", "ready")
                .order("created_at", { ascending: false })
                .limit(3),
        ]);
        if (profile.error) return fail(500, "We could not load your profile.");

        const saved = await supabase
          .from("chat_messages")
          .insert({ role: "user", content: message, course_id: courseId });
        if (saved.error) {
          console.error("saving user message failed", saved.error);
          return fail(500, "Your message could not be saved. Please try again.");
        }

        const past = (history.data ?? []).reverse().map((m) => ({
          role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: m.content,
        }));

        let stream: Awaited<ReturnType<typeof streamResponse>>;
        try {
          stream = await streamResponse({
            model: TUTOR_MODEL,
            instructions: buildTutorInstructions({
              profile: profile.data,
              mode,
              course: course.data,
              notes: notes.data ?? [],
            }),
            input: [...past, { role: "user", content: message }],
          });
        } catch (error) {
          console.error("tutor stream failed to start", error);
          return fail(502, describeAiError(error));
        }

        const encoder = new TextEncoder();
        let reply = "";
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              for await (const event of stream) {
                if (event.type === "response.output_text.delta") {
                  reply += event.delta;
                  controller.enqueue(encoder.encode(event.delta));
                }
              }
            } catch (error) {
              console.error("tutor stream failed", error);
              if (!reply) controller.enqueue(encoder.encode(describeAiError(error)));
            }
            if (reply) {
              const { error } = await supabase
                .from("chat_messages")
                .insert({ role: "assistant", content: reply, course_id: courseId });
              if (error) console.error("saving tutor reply failed", error);
            }
            controller.close();
          },
        });
        return new Response(body, {
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
        });
      },
    },
  },
});
