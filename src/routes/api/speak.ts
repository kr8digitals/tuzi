import { createFileRoute } from "@tanstack/react-router";
import { generateSpeech } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { NOT_ACTIVE, callerHasAccess } from "@/lib/access.server";
import { speakable } from "@/lib/study";
import { describeAiError, userClientFromRequest } from "@/lib/tutor.server";

const bodySchema = z.object({ text: z.string().trim().min(1).max(20_000) });

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Reads one of the tutor's replies aloud for the signed-in student. The audio is not stored.
export const Route = createFileRoute("/api/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await userClientFromRequest(request);
        if (!auth) return fail(401, "Please sign in again.");
        if (!(await callerHasAccess(auth.supabase))) return fail(402, NOT_ACTIVE);
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(400, "There was nothing to read aloud.");
        const text = speakable(parsed.data.text);
        if (!text) return fail(400, "There was nothing to read aloud.");
        try {
          const audio = await generateSpeech({
            model: "google/gemini-3.1-flash-tts-preview",
            contents: [
              { role: "user", parts: [{ text: `Read this aloud as a warm, clear tutor: ${text}` }] },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
            },
          });
          const blob = await audio.blob();
          return new Response(blob, {
            headers: { "content-type": blob.type || "audio/wav", "cache-control": "no-store" },
          });
        } catch (error) {
          console.error("speak failed", error);
          return fail(502, describeAiError(error));
        }
      },
    },
  },
});
