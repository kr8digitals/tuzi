import { createFileRoute } from "@tanstack/react-router";
import { generateSpeech } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { NOT_ACTIVE, callerAccess } from "@/lib/access.server";
import { hasAccess } from "@/lib/access";
import { speakable } from "@/lib/study";
import { describeAiError, userClientFromRequest } from "@/lib/tutor.server";
import { voiceForPlan } from "@/lib/voices";

const bodySchema = z.object({
  text: z.string().trim().min(1).max(20_000),
  voiceId: z.string().trim().max(120).optional().nullable(),
});

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Reads a tutor reply aloud for the signed-in student. The audio is not stored.
export const Route = createFileRoute("/api/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await userClientFromRequest(request);
        if (!auth) return fail(401, "Please sign in again.");
        const access = await callerAccess(auth.supabase);
        if (!access || !hasAccess(access)) return fail(402, NOT_ACTIVE);
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(400, "There was nothing to read aloud.");
        const text = speakable(parsed.data.text, 3000);
        if (!text) return fail(400, "There was nothing to read aloud.");
        // A voice outside the student's plan is read in the default voice instead.
        const voice = voiceForPlan(parsed.data.voiceId, access.plan);
        try {
          const audio = await generateSpeech({
            model: "google/gemini-3.1-flash-tts-preview",
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Read this aloud as a warm, clear human tutor. Natural pace, friendly and easy to follow: ${text}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.voiceId } } },
            },
          });
          const blob = await audio.blob();
          return new Response(blob, {
            headers: { "content-type": blob.type || "audio/wav", "cache-control": "no-store" },
          });
        } catch (error) {
          console.error("speak failed", error);
          // Fallback to default voice if a selected voice is unavailable.
          if (voice.id !== "tuzi-default") {
            try {
              const fallback = await generateSpeech({
                model: "google/gemini-3.1-flash-tts-preview",
                contents: [
                  {
                    role: "user",
                    parts: [{ text: `Read this aloud as a warm, clear tutor: ${text}` }],
                  },
                ],
                generationConfig: {
                  responseModalities: ["AUDIO"],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
                },
              });
              const blob = await fallback.blob();
              return new Response(blob, {
                headers: { "content-type": blob.type || "audio/wav", "cache-control": "no-store" },
              });
            } catch {
              // fall through
            }
          }
          return fail(502, describeAiError(error));
        }
      },
    },
  },
});
