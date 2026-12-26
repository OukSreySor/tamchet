// What the customer's status page shows, and the steps an order goes through.
// Plain types and functions, so a future mobile app can use the same rules.

import type { PaymentMethod, PaymentStatus } from "./payment";

export type OrderStatus = "new" | "making" | "ready" | "done" | "not_collected" | "cancelled";

export type OrderStatusView = {
  orderId: string;
  queueNumber: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  cancelReason: string | null;
  orderType: "dine_in" | "pickup";
  table: string | null;
  pickupAt: string | null; // a timestamp, or null for "as soon as possible"
  total: number;
  items: { name: string; quantity: number; lineTotal: number; options: string[] }[];
};

// The live part: what changes while the customer watches.
export type StatusChange = Pick<OrderStatusView, "status" | "paymentStatus" | "cancelReason">;

// The four steps shown as a progress line. not_collected and cancelled stop the line.
export const ORDER_STEPS = ["new", "making", "ready", "done"] as const;

// How far along the progress line an order is (0 to 3), or -1 if it stopped.
export function stepIndex(status: OrderStatus): number {
  return (ORDER_STEPS as readonly string[]).indexOf(status);
}

// Is this order finished, so the page can stop listening for changes?
export function isFinal(status: OrderStatus): boolean {
  return status === "done" || status === "not_collected" || status === "cancelled";
}

// The reason the database saves when it cancels an unpaid pickup order by itself
// (supabase/014_safe_orders.sql). Pages show it in the reader's language.
const UNPAID_REASON = "tamchet:unpaid";

export function cancelReasonText(reason: string, unpaidWords: string): string {
  return reason === UNPAID_REASON ? unpaidWords : reason;
}

// "14:30" in Cambodia time (UTC+7), for a pickup time.
export function cambodiaTime(timestamp: string): string {
  const date = new Date(new Date(timestamp).getTime() + 7 * 60 * 60 * 1000);
  return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
}
