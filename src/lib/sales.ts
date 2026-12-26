// Today's sales (issues #16 and #46): which orders count, and how they add up.
// A plain function, so the dashboard and a future mobile app use the same rule.

import type { OrderStatus } from "./order-status";
import type { PaidBy, PaymentStatus } from "./payment";

export type SaleRow = {
  status: OrderStatus;
  payment_status: PaymentStatus;
  paid_by: PaidBy | null; // the database fills it in for every paid order
  total: number; // smallest unit: cents or riel
};

export type SalesSummary = { total: number; orders: number; cash: number; khqr: number };

// Paid orders count, even if nobody collected them: the shop kept the money.
// Cancelled orders don't, because that money goes back to the customer.
export function countsAsSale(row: SaleRow): boolean {
  return row.payment_status === "paid" && row.status !== "cancelled";
}

export function summariseSales(rows: SaleRow[]): SalesSummary {
  const summary: SalesSummary = { total: 0, orders: 0, cash: 0, khqr: 0 };
  for (const row of rows) {
    if (!countsAsSale(row)) continue;
    summary.total += row.total;
    summary.orders += 1;
    if (row.paid_by === "khqr") summary.khqr += row.total;
    else summary.cash += row.total;
  }
  return summary;
}
