// Browser-side Paystack popup. It resumes a transaction the server opened, so the amount
// is never set here and no key is needed.

export type PaystackResult = { status: "success"; reference: string } | { status: "cancelled" };

type PaystackPopup = {
  resumeTransaction: (
    accessCode: string,
    callbacks: {
      onSuccess: (response: { reference?: string }) => void;
      onCancel: () => void;
      onError?: (error: { message?: string }) => void;
    },
  ) => void;
};

declare global {
  interface Window {
    PaystackPop?: new () => PaystackPopup;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined")
    return Promise.reject(new Error("Payments can only start in the browser."));
  if (window.PaystackPop) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Paystack could not load. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export async function openPaystackCheckout(input: {
  accessCode: string;
  reference: string;
}): Promise<PaystackResult> {
  await loadScript();
  const Pop = window.PaystackPop;
  if (!Pop) throw new Error("Paystack did not load.");
  return await new Promise<PaystackResult>((resolve, reject) => {
    new Pop().resumeTransaction(input.accessCode, {
      onSuccess: (response) =>
        resolve({ status: "success", reference: response.reference || input.reference }),
      onCancel: () => resolve({ status: "cancelled" }),
      onError: (error) => reject(new Error(error.message || "Paystack could not open the payment.")),
    });
  });
}
