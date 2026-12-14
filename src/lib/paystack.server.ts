import { transactionSettles } from "@/lib/payments";

// Server-only Paystack calls. They go through the Lovable connector gateway, which holds the
// business's secret key; the app never sees it.
const GATEWAY_URL = "https://connector-gateway.lovable.dev/paystack";

export class PaystackError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export async function paystack(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<Record<string, unknown>> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["PAYSTACK_CONNECTION_KEY"];
  if (!apiKey || !connectionKey) throw new PaystackError(500, "not_configured", "Paystack is not configured");
  const response = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !payload || payload["status"] !== true) {
    const code = typeof payload?.["code"] === "string" ? payload["code"] : undefined;
    const message = typeof payload?.["message"] === "string" ? payload["message"] : "no response body";
    console.error(`Paystack ${path} failed [${response.status}]: ${message}`);
    throw new PaystackError(response.status, code, message);
  }
  const data = payload["data"];
  return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
}

export type ConfirmResult = { status: "paid" | "pending" | "failed" | "unknown"; userId: string | null };

// The one place that decides a payment is paid. The Pay popup, the "check again" button and
// the Paystack webhook all end here. It reads the transaction back from Paystack and never
// trusts what the caller says happened.
export async function confirmPayment(reference: string): Promise<ConfirmResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: payment, error } = await supabaseAdmin
    .from("payments")
    .select("reference, amount, currency, status, user_id")
    .eq("reference", reference)
    .maybeSingle();
  if (error) throw new Error(`payment lookup failed: ${error.message}`);
  if (!payment) return { status: "unknown", userId: null };
  if (payment.status === "paid") return { status: "paid", userId: payment.user_id };

  let tx: Record<string, unknown>;
  try {
    tx = await paystack(`transaction/verify/${encodeURIComponent(reference)}`);
  } catch (err) {
    // Paystack has no record yet: the student has not reached the payment screen.
    if (err instanceof PaystackError && err.code === "transaction_not_found")
      return { status: "pending", userId: payment.user_id };
    throw err;
  }
  const status = typeof tx["status"] === "string" ? tx["status"] : "";
  const settled = transactionSettles(payment, {
    status,
    amount: typeof tx["amount"] === "number" ? tx["amount"] : Number.NaN,
    currency: typeof tx["currency"] === "string" ? tx["currency"] : "",
  });
  if (!settled) {
    if (status === "success") console.error("paystack amount mismatch", { reference });
    return {
      status: status === "failed" || status === "success" ? "failed" : "pending",
      userId: payment.user_id,
    };
  }
  const paystackId =
    typeof tx["id"] === "number" || typeof tx["id"] === "string" ? String(tx["id"]) : reference;
  const done = await supabaseAdmin.rpc("complete_payment", {
    _reference: reference,
    _paystack_id: paystackId,
  });
  if (done.error || done.data !== true)
    throw new Error(`complete_payment failed: ${done.error?.message ?? "not completed"}`);
  return { status: "paid", userId: payment.user_id };
}
