// Client-safe payment rules shared by the server check and its tests.

export type PaymentRecord = { amount: number; currency: string };
export type PaystackTransaction = { status: string; amount: number; currency: string };

// A payment counts only when Paystack reports success for exactly the amount and currency
// the server asked for. Paystack amounts are in kobo; ours are in naira.
export function transactionSettles(payment: PaymentRecord, tx: PaystackTransaction): boolean {
  return (
    tx.status === "success" &&
    Number.isFinite(tx.amount) &&
    tx.amount === Math.round(payment.amount * 100) &&
    tx.currency === payment.currency
  );
}
