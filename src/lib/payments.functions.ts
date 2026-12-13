import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const VERIFY_URL = "https://api.paystack.co/transaction/verify/";

type VerifyResult = { ok: boolean; status: "paid" | "pending" | "failed"; error: string | null };

function paystackSecret(): string | null {
  return (
    process.env["PAYSTACK_SECRET_KEY"] ||
    process.env["LOVABLE_CONNECTOR_PAYSTACK_SECRET_KEY"] ||
    process.env["PAYSTACK_SECRET"] ||
    null
  );
}

// Verifies a Paystack transaction server-side, then marks the matching payment paid (idempotent).
export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ reference: z.string().trim().min(1).max(200) }).parse(data))
  .handler(async ({ data, context }): Promise<VerifyResult> => {
    const secret = paystackSecret();
    if (!secret) {
      return {
        ok: false,
        status: "failed",
        error: "Online payments are not fully connected yet. Please try again shortly.",
      };
    }

    let payload: unknown;
    try {
      const res = await fetch(`${VERIFY_URL}${encodeURIComponent(data.reference)}`, {
        headers: { Authorization: `Bearer ${secret}` },
      });
      payload = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "message" in payload &&
          typeof payload.message === "string"
            ? payload.message
            : "We could not confirm the payment with Paystack.";
        return { ok: false, status: "failed", error: message };
      }
    } catch (error) {
      console.error("paystack verify request failed", error);
      return {
        ok: false,
        status: "failed",
        error: "We could not reach Paystack to confirm the payment.",
      };
    }

    const body =
      payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const tx =
      body && typeof body["data"] === "object" && body["data"]
        ? (body["data"] as Record<string, unknown>)
        : null;
    const status = tx && typeof tx["status"] === "string" ? (tx["status"] as string) : "";
    const reference = tx && typeof tx["reference"] === "string" ? (tx["reference"] as string) : "";
    const amountKobo = tx && typeof tx["amount"] === "number" ? (tx["amount"] as number) : NaN;
    const currency = tx && typeof tx["currency"] === "string" ? (tx["currency"] as string) : "";

    if (status !== "success" || reference !== data.reference) {
      return {
        ok: false,
        status: status === "abandoned" || status === "failed" ? "failed" : "pending",
        error: status === "success" ? "The payment reference did not match." : null,
      };
    }

    // Confirm the payment belongs to this signed-in user and the amount matches before completing it.
    const { data: payment, error: lookupError } = await context.supabase
      .from("payments")
      .select("reference, amount, currency, status, user_id")
      .eq("reference", data.reference)
      .maybeSingle();
    if (lookupError || !payment) {
      return { ok: false, status: "failed", error: "We could not find this payment record." };
    }
    if (payment.user_id !== context.userId) {
      return {
        ok: false,
        status: "failed",
        error: "This payment does not belong to your account.",
      };
    }
    if (payment.status === "paid") {
      return { ok: true, status: "paid", error: null };
    }
    const expectedKobo = Math.round(payment.amount * 100);
    if (
      !Number.isFinite(amountKobo) ||
      amountKobo !== expectedKobo ||
      (currency && currency !== payment.currency)
    ) {
      console.error("paystack verify mismatch", {
        reference,
        amountKobo,
        expectedKobo,
        currency,
        paymentCurrency: payment.currency,
      });
      return {
        ok: false,
        status: "failed",
        error: "The payment amount did not match. Please contact support.",
      };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const paystackId =
      tx && (typeof tx["id"] === "number" || typeof tx["id"] === "string")
        ? String(tx["id"])
        : reference;
    const { data: completed, error: completeError } = await supabaseAdmin.rpc("complete_payment", {
      _reference: reference,
      _paystack_id: paystackId,
    });
    if (completeError) {
      console.error("complete_payment failed", completeError);
      return {
        ok: false,
        status: "failed",
        error:
          "Payment was confirmed but activation could not be completed. Please tap 'I've been activated'.",
      };
    }
    if (completed !== true) {
      return {
        ok: false,
        status: "failed",
        error:
          "Payment was confirmed but activation could not be completed. Please tap 'I've been activated'.",
      };
    }

    return { ok: true, status: "paid", error: null };
  });
