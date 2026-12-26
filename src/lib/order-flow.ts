// How the shop moves an order along, in as few taps as possible.
// The usual order takes 2 taps: "Ready", then "Handed over".
// The database checks the same rules again (supabase/009_order_screen.sql).

import type { CupChoice } from "./cup";
import type { OrderStatus } from "./order-status";
import type { PaidBy, PaymentMethod, PaymentStatus } from "./payment";

export type OrderAction =
  | "start" // new -> making (optional)
  | "ready" // new or making -> ready
  | "done" // ready -> done (handed over)
  | "paidDone" // ready -> done and paid, in one tap
  | "paid" // mark paid, or correct how it was paid
  | "unpaid" // undo "paid"
  | "cancel" // with a reason
  | "undoDone" // done -> ready, for a mistaken tap
  | "collectedLate" // not_collected -> done
  | "refunded" // a paid, cancelled order: the money was given back
  | "undoRefund"; // refunded -> paid, for a mistaken tap

export const ORDER_ACTIONS: readonly OrderAction[] = [
  "start", "ready", "done", "paidDone", "paid", "unpaid", "cancel", "undoDone", "collectedLate", "refunded", "undoRefund",
];

export type BoardOrder = {
  id: string;
  queueNumber: number;
  earlierDay: string | null; // null = today, "yesterday", or a date like "24/12": numbers restart at midnight
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod; // what the customer chose
  paidBy: PaidBy | null; // how they really paid
  orderType: "dine_in" | "pickup";
  table: string | null;
  pickupAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  cancelReason: string | null;
  total: number;
  createdAt: string;
  paidAt: string | null;
  readyAt: string | null; // when staff marked it ready
  noShows: number; // earlier orders from this phone that were never collected
  items: { name: string; quantity: number; options: CupChoice[] }[]; // options in the menu's order
};

type Change = { from: OrderStatus[]; set: { status?: OrderStatus; payment_status?: PaymentStatus } };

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
    case "refunded":
      return { from: ["cancelled"], set: { payment_status: "refunded" } };
    case "undoRefund":
      return { from: ["cancelled"], set: { payment_status: "paid" } };
  }
}

// These two need to know how the customer paid.
export function needsPaidBy(action: OrderAction): boolean {
  return action === "paid" || action === "paidDone";
}

// Paid, then cancelled: the shop still has to give the money back.
export function needsRefund(order: Pick<BoardOrder, "status" | "paymentStatus">): boolean {
  return order.status === "cancelled" && order.paymentStatus === "paid";
}

// A pickup order must be paid before the shop makes it (so no-shows cost nothing).
export function mustPayFirst(order: Pick<BoardOrder, "orderType" | "paymentStatus">): boolean {
  return order.orderType === "pickup" && order.paymentStatus === "unpaid";
}

// The one big button on an order card. null when the order is finished.
export function mainAction(order: Pick<BoardOrder, "status" | "orderType" | "paymentStatus">): OrderAction | null {
  if (order.status === "new" || order.status === "making") return mustPayFirst(order) ? "paid" : "ready";
  if (order.status === "ready") return order.paymentStatus === "unpaid" ? "paidDone" : "done";
  return needsRefund(order) ? "refunded" : null;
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

// How many minutes a customer has been waiting for an order that isn't ready yet, or null.
// It counts from when the shop could start: a pickup order once it is paid, and a set-time
// order once it moves up to "Now".
export function waitingMinutes(
  order: Pick<BoardOrder, "status" | "orderType" | "paymentStatus" | "createdAt" | "paidAt" | "pickupAt">,
  now: Date,
): number | null {
  if ((order.status !== "new" && order.status !== "making") || mustPayFirst(order)) return null;
  if (!isDueNow(order.pickupAt, now)) return null;
  const paid = order.orderType === "pickup" && order.paidAt ? Date.parse(order.paidAt) : 0;
  const due = order.pickupAt ? Date.parse(order.pickupAt) - SHOW_BEFORE_MINUTES * 60_000 : 0;
  const minutes = Math.floor((now.getTime() - Math.max(Date.parse(order.createdAt), paid, due)) / 60_000);
  return Math.max(minutes, 0); // the screen's clock can be a little behind
}

// When the waiting time on a card turns amber, then red.
export function waitColour(minutes: number): "normal" | "slow" | "late" {
  return minutes >= 20 ? "late" : minutes >= 10 ? "slow" : "normal";
}

// Today's date in Cambodia, like "2026-12-25", to load today's orders.
export function cambodiaToday(now: Date): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// null for today, "yesterday", or a date like "24/12". orderDate is like "2026-12-24".
export function earlierDay(orderDate: string, now: Date): string | null {
  if (orderDate === cambodiaToday(now)) return null;
  if (orderDate === cambodiaToday(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return "yesterday";
  const [, month, day] = orderDate.split("-");
  return `${day}/${month}`;
}

// Which orders the order screen loads: all of today's, unfinished ones from the last
// 24 hours, and refunds still to give back from the last 7 days. Written for Supabase's .or().
const KEEP_UNFINISHED_HOURS = 24;
const KEEP_REFUNDS_HOURS = 7 * 24;

export function boardFilter(now: Date): string {
  const since = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
  return [
    `order_date.eq.${cambodiaToday(now)}`,
    `and(status.in.(${ACTIVE.join(",")}),created_at.gte."${since(KEEP_UNFINISHED_HOURS)}")`,
    `and(status.eq.cancelled,payment_status.eq.paid,created_at.gte."${since(KEEP_REFUNDS_HOURS)}")`,
  ].join(",");
}

// When a ready order turns into "not collected" if nobody picks it up (issue #15).
// The same rule as the database job: hold time counts from ready, or from the
// chosen pickup time if the order was made early.
export function holdUntil(order: Pick<BoardOrder, "readyAt" | "pickupAt">, holdMinutes: number): Date | null {
  if (!order.readyAt) return null;
  const start = Math.max(Date.parse(order.readyAt), order.pickupAt ? Date.parse(order.pickupAt) : 0);
  return new Date(start + holdMinutes * 60 * 1000);
}
