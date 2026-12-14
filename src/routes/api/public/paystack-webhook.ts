import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { confirmPayment } from "@/lib/paystack.server";

const bodySchema = z.object({
  event: z.string().max(80),
  data: z.object({ reference: z.string().min(1).max(200) }),
});

// Paystack calls this after a charge, so a plan switches on even when the student closes the
// page before returning. The body is only a hint: the payment is read back from Paystack and
// matched against our own record before anything is granted, so a forged call grants nothing.
export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success || parsed.data.event !== "charge.success") return new Response("ok");
        try {
          await confirmPayment(parsed.data.data.reference);
        } catch (error) {
          console.error("paystack webhook confirmation failed", error);
          return new Response("retry", { status: 500 }); // Paystack tries again later
        }
        return new Response("ok");
      },
    },
  },
});
