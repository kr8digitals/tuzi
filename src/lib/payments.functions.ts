import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PaystackError, confirmPayment, paystack } from "@/lib/paystack.server";

type StartResult =
  | { ok: true; reference: string; accessCode: string }
  | { ok: false; error: string };

// Starts (or reuses) the student's payment at the price the database decides, and opens a
// Paystack transaction for it. The amount never comes from the browser.
export const startPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ plan: z.string().trim().min(1).max(40) }).parse(data))
  .handler(async ({ data, context }): Promise<StartResult> => {
    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    if (!email) return { ok: false, error: "We could not confirm your account email. Please sign in again." };

    const begun = await context.supabase.rpc("begin_payment", { _plan: data.plan });
    if (begun.error || !begun.data) {
      console.error("begin_payment failed", begun.error);
      return { ok: false, error: "We couldn't start the payment. Please try again." };
    }
    const payment = begun.data;
    if (payment.access_code) return { ok: true, reference: payment.reference, accessCode: payment.access_code };

    try {
      const tx = await paystack("transaction/initialize", {
        method: "POST",
        body: {
          email,
          amount: Math.round(payment.amount * 100),
          currency: payment.currency,
          reference: payment.reference,
          metadata: { plan: payment.plan },
        },
      });
      const accessCode = typeof tx["access_code"] === "string" ? tx["access_code"] : "";
      if (!accessCode) return { ok: false, error: "Paystack did not open the payment. Please try again." };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const saved = await supabaseAdmin
        .from("payments")
        .update({
          access_code: accessCode,
          authorization_url: typeof tx["authorization_url"] === "string" ? tx["authorization_url"] : null,
        })
        .eq("id", payment.id);
      if (saved.error) console.error("saving access code failed", saved.error);
      return { ok: true, reference: payment.reference, accessCode };
    } catch (error) {
      console.error("paystack initialize failed", error);
      const offline = error instanceof PaystackError && error.code === "not_configured";
      return {
        ok: false,
        error: offline
          ? "Online payment is not available right now. Please try again shortly."
          : "Paystack could not open the payment. Please try again.",
      };
    }
  });

type VerifyResult = { ok: boolean; status: "paid" | "pending" | "failed"; error: string | null };

// Checks one of the signed-in student's own payments with Paystack and switches the plan on.
export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ reference: z.string().trim().min(1).max(200) }).parse(data))
  .handler(async ({ data, context }): Promise<VerifyResult> => {
    // Row-level security returns the row only when it belongs to the caller.
    const own = await context.supabase
      .from("payments")
      .select("reference, user_id")
      .eq("reference", data.reference)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (own.error || !own.data)
      return { ok: false, status: "failed", error: "We could not find this payment on your account." };
    try {
      const result = await confirmPayment(data.reference);
      if (result.status === "paid") return { ok: true, status: "paid", error: null };
      if (result.status === "pending") return { ok: false, status: "pending", error: null };
      return { ok: false, status: "failed", error: "Paystack did not confirm this payment." };
    } catch (error) {
      console.error("payment confirmation failed", error);
      return {
        ok: false,
        status: "pending",
        error: "We could not confirm the payment just now. Please check again in a moment.",
      };
    }
  });
