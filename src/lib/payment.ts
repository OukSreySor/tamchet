// Ways a customer can pay. Kept in its own file so new ways (ABA PayWay, Bakong)
// can be added later without touching the checkout page.

export const PAYMENT_METHODS = ["khqr", "counter"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value);
}

// How the customer really paid, picked by staff. It can differ from what the customer chose.
export const PAID_BY = ["khqr", "cash"] as const;
export type PaidBy = (typeof PAID_BY)[number];

export function isPaidBy(value: unknown): value is PaidBy {
  return typeof value === "string" && (PAID_BY as readonly string[]).includes(value);
}

// "refunded" is only for a paid order that was cancelled.
export type PaymentStatus = "unpaid" | "paid" | "refunded";

// KHQR only shows when the shop has uploaded its code. Paying at the counter always works.
export function paymentMethodsFor(shop: { khqr_url: string | null }): PaymentMethod[] {
  return shop.khqr_url ? ["khqr", "counter"] : ["counter"];
}
