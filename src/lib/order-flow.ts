// How the shop moves an order along, in as few taps as possible.
// The usual order takes 2 taps: "Ready", then "Handed over".
// The database checks the same rules again (supabase/009_order_screen.sql).

import type { OrderStatus } from "./order-status";
import type { PaymentMethod } from "./payment";

export type OrderAction =
  | "start" // new -> making (optional)
  | "ready" // new or making -> ready
  | "done" // ready -> done (handed over)
  | "paidDone" // ready -> done and paid, in one tap
  | "paid" // mark paid
  | "unpaid" // undo "paid"
  | "cancel" // with a reason
  | "undoDone" // done -> ready, for a mistaken tap
  | "collectedLate"; // not_collected -> done

export const ORDER_ACTIONS: readonly OrderAction[] = [
  "start", "ready", "done", "paidDone", "paid", "unpaid", "cancel", "undoDone", "collectedLate",
];

export type BoardOrder = {
  id: string;
  queueNumber: number;
  isFromYesterday: boolean; // numbers restart at midnight, so staff must see which day
  status: OrderStatus;
  paymentStatus: "unpaid" | "paid";
  paymentMethod: PaymentMethod;
  orderType: "dine_in" | "pickup";
  table: string | null;
  pickupAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  cancelReason: string | null;
  total: number;
  createdAt: string;
  readyAt: string | null; // when staff marked it ready
  noShows: number; // earlier orders from this phone that were never collected
  items: { name: string; quantity: number; options: string[] }[];
};

type Change = { from: OrderStatus[]; set: { status?: OrderStatus; payment_status?: "paid" | "unpaid" } };

const ACTIVE: OrderStatus[] = ["new", "making", "ready"];
const NOT_CANCELLED: OrderStatus[] = ["new", "making", "ready", "done", "not_collected"];

// What each action changes, and which statuses it may start from.
// The "from" list stops a tap on an old screen from moving an order twice.
export function planChange(action: OrderAction): Change {
  switch (action) {
    case "start":
      return { from: ["new"], set: { status: "making" } };
    case "ready":
      return { from: ["new", "making"], set: { status: "ready" } };
    case "done":
      return { from: ["ready"], set: { status: "done" } };
    case "paidDone":
      return { from: ["ready"], set: { status: "done", payment_status: "paid" } };
    case "paid":
      return { from: NOT_CANCELLED, set: { payment_status: "paid" } };
    case "unpaid":
      return { from: NOT_CANCELLED, set: { payment_status: "unpaid" } };
    case "cancel":
      return { from: ACTIVE, set: { status: "cancelled" } };
    case "undoDone":
      return { from: ["done"], set: { status: "ready" } };
    case "collectedLate":
      return { from: ["not_collected"], set: { status: "done" } };
  }
}

// A pickup order must be paid before the shop makes it (so no-shows cost nothing).
export function mustPayFirst(order: Pick<BoardOrder, "orderType" | "paymentStatus">): boolean {
  return order.orderType === "pickup" && order.paymentStatus === "unpaid";
}

// The one big button on an order card. null when the order is finished.
export function mainAction(order: Pick<BoardOrder, "status" | "orderType" | "paymentStatus">): OrderAction | null {
  if (order.status === "new" || order.status === "making") return mustPayFirst(order) ? "paid" : "ready";
  if (order.status === "ready") return order.paymentStatus === "unpaid" ? "paidDone" : "done";
  return null;
}

export function isActive(status: OrderStatus): boolean {
  return ACTIVE.includes(status);
}

// Set-time orders show under "Now" from 10 minutes before their time.
export const SHOW_BEFORE_MINUTES = 10;

export function isDueNow(pickupAt: string | null, now: Date): boolean {
  if (!pickupAt) return true;
  return new Date(pickupAt).getTime() - SHOW_BEFORE_MINUTES * 60_000 <= now.getTime();
}

// Today's date in Cambodia, like "2026-12-25", to load today's orders.
export function cambodiaToday(now: Date): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// Which orders the order screen loads: all of today's, plus unfinished ones from the last
// 24 hours. Written for Supabase's .or().
const KEEP_UNFINISHED_HOURS = 24;

export function boardFilter(now: Date): string {
  const since = new Date(now.getTime() - KEEP_UNFINISHED_HOURS * 60 * 60 * 1000).toISOString();
  return `order_date.eq.${cambodiaToday(now)},and(status.in.(${ACTIVE.join(",")}),created_at.gte."${since}")`;
}

// When a ready order turns into "not collected" if nobody picks it up (issue #15).
// The same rule as the database job: hold time counts from ready, or from the
// chosen pickup time if the order was made early.
export function holdUntil(order: Pick<BoardOrder, "readyAt" | "pickupAt">, holdMinutes: number): Date | null {
  if (!order.readyAt) return null;
  const start = Math.max(Date.parse(order.readyAt), order.pickupAt ? Date.parse(order.pickupAt) : 0);
  return new Date(start + holdMinutes * 60 * 1000);
}
