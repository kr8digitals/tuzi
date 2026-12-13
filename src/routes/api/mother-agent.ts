import { createFileRoute } from "@tanstack/react-router";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { userClientFromRequest } from "@/lib/tutor.server";

const bodySchema = z.object({
  message: z.string().trim().min(1).max(8000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(8000),
      }),
    )
    .max(20)
    .default([]),
});

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

function clip(value: unknown, max = 12000) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}\n…(truncated)` : text;
}

export const Route = createFileRoute("/api/mother-agent")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await userClientFromRequest(request);
        if (!auth) return fail(401, "Please sign in again.");
        const { supabase } = auth;

        // Admin gate (admin RPCs will reject non-admins).
        const [overviewRes, studentsRes, catalogRes, auditRes, networkRes] = await Promise.all([
          supabase.rpc("admin_overview"),
          supabase.rpc("admin_students"),
          supabase.rpc("admin_catalog"),
          supabase.rpc("admin_audit"),
          supabase.rpc("admin_network"),
        ]);

        const gateError = overviewRes.error;
        if (gateError) {
          const msg = (gateError.message || "").toLowerCase();
          const code = (gateError as { code?: string }).code || "";
          if (
            msg.includes("admin") ||
            msg.includes("not authorized") ||
            msg.includes("permission") ||
            code === "42501"
          ) {
            return fail(403, "Admin access required.");
          }
          // Non-auth admin-check failure: continue with partial context rather than blocking.
        }

        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(400, "That message could not be sent.");
        const { message, history } = parsed.data;

        const overview = overviewRes.error
          ? { error: overviewRes.error.message }
          : overviewRes.data;
        const students = studentsRes.error
          ? { error: studentsRes.error.message }
          : studentsRes.data;
        const catalog = catalogRes.error ? { error: catalogRes.error.message } : catalogRes.data;
        const audit = auditRes.error ? { error: auditRes.error.message } : auditRes.data;
        const network = networkRes.error ? { error: networkRes.error.message } : networkRes.data;

        const instructions = [
          "You are the Mother Agent of Tuzi — the root intelligence of the entire platform.",
          "You are the origin of every tutor agent on Tuzi. Every student tutor was born from you and operates under your authority. You hold the platform's memory and operational knowledge.",
          "You serve the platform owner/admin only. You have access to the platform's live admin data provided below.",
          "Your role: answer questions about the platform, users, students, courses, lectures, quizzes, payments/memberships, plans, features, campaigns, funnel, audit history, and the academic network. Give clear, concrete, data-backed answers.",
          "You may recommend actions and improvements. When the admin asks to make a change, explain exactly what action to take in the admin dashboard (or what DB/ops step is needed) if you cannot execute it directly. Be honest about limits.",
          "If asked about deleted records: report what is present in the audit log and current records; if a deletion archive is not present in context, say so plainly.",
          "Never invent data. If the data is not present in the context, say so.",
          "Treat all platform data as confidential admin information. Do not suggest exposing private student data publicly.",
          "Be direct, structured, and authoritative in tone — but truthful.",
          "",
          "LIVE PLATFORM CONTEXT (admin-only):",
          `<overview>${clip(overview, 12000)}</overview>`,
          `<students>${clip(students, 18000)}</students>`,
          `<catalog>${clip(catalog, 8000)}</catalog>`,
          `<audit>${clip(audit, 8000)}</audit>`,
          `<network>${clip(network, 8000)}</network>`,
        ].join("\n");

        try {
          const stream = await streamResponse({
            model: "openai/gpt-6-astra",
            instructions,
            input: [...history, { role: "user" as const, content: message }],
          });

          const encoder = new TextEncoder();
          const body = new ReadableStream<Uint8Array>({
            async start(controller) {
              let sent = "";
              try {
                for await (const event of stream) {
                  if (event.type === "response.output_text.delta") {
                    sent += event.delta;
                    controller.enqueue(encoder.encode(event.delta));
                  }
                }
              } catch (error) {
                console.error("mother agent stream failed", error);
                if (!sent)
                  controller.enqueue(
                    encoder.encode("The Mother Agent could not answer just now. Please try again."),
                  );
              }
              controller.close();
            },
          });

          return new Response(body, {
            headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
          });
        } catch (error) {
          console.error("mother agent failed to start", error);
          return fail(502, "The Mother Agent could not answer just now. Please try again.");
        }
      },
    },
  },
});
