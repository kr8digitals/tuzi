// Client-side Paystack Inline (v1) popup helper. No secrets here.

export type PaystackResult = { status: "success"; reference: string } | { status: "cancelled" };

type PaystackHandler = { openIframe: () => void };
type PaystackPop = {
  setup: (options: {
    key: string;
    email: string;
    amount: number;
    ref: string;
    currency?: string;
    metadata?: Record<string, unknown>;
    callback: (response: { reference: string }) => void;
    onClose: () => void;
  }) => PaystackHandler;
};

declare global {
  interface Window {
    PaystackPop?: PaystackPop;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined")
    return Promise.reject(new Error("Payments can only start in the browser."));
  if (window.PaystackPop) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-paystack-inline="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Paystack could not load.")), {
        once: true,
      });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    script.dataset["paystackInline"] = "1";
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("Paystack could not load. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function getPaystackPublicKey(): string | null {
  const key =
    import.meta.env["VITE_PAYSTACK_PUBLIC_KEY"] ||
    import.meta.env["VITE_LOVABLE_CONNECTOR_PAYSTACK_PUBLIC_KEY"] ||
    "";
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

export async function openPaystackCheckout(input: {
  key: string;
  email: string;
  amountKobo: number;
  reference: string;
  currency?: string;
  metadata?: Record<string, unknown>;
}): Promise<PaystackResult> {
  await loadScript();
  const Pop = window.PaystackPop;
  if (!Pop) throw new Error("Paystack did not load.");

  return await new Promise<PaystackResult>((resolve) => {
    let settled = false;
    const handler = Pop.setup({
      key: input.key,
      email: input.email,
      amount: input.amountKobo,
      ref: input.reference,
      currency: input.currency || "NGN",
      ...(input.metadata ? { metadata: input.metadata } : {}),
      callback: (response) => {
        if (settled) return;
        settled = true;
        resolve({ status: "success", reference: response?.reference || input.reference });
      },
      onClose: () => {
        if (settled) return;
        settled = true;
        resolve({ status: "cancelled" });
      },
    });
    handler.openIframe();
  });
}
