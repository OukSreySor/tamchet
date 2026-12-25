// The text of the Telegram message the shop gets for a new order.
// A plain function, so it is easy to test and a future app can reuse it.

import { formatPrice, type Currency } from "./money";
import { cambodiaTime } from "./order-status";
import type { PaymentMethod } from "./payment";

export type OrderAlert = {
  chatId: number;
  currency: Currency;
  queueNumber: number;
  orderType: "dine_in" | "pickup";
  table: string | null;
  pickupAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: PaymentMethod;
  total: number;
  items: { name: string; quantity: number; options: string[] }[];
};

export function orderAlertText(alert: OrderAlert, orderScreenUrl: string | null): string {
  const where =
    alert.orderType === "dine_in"
      ? `🪑 Table ${alert.table ?? "?"}`
      : alert.pickupAt
        ? `🕒 Pickup at ${cambodiaTime(alert.pickupAt)}`
        : "🛍️ Pickup now";
  const lines = [`🧋 New order #${alert.queueNumber}`, where, ""];
  for (const item of alert.items) {
    lines.push(`${item.quantity} × ${item.name}`);
    if (item.options.length > 0) lines.push(`   ${item.options.join(", ")}`);
  }
  lines.push("");
  const pay = alert.paymentMethod === "khqr" ? "KHQR, check your bank app" : "Pay at counter";
  lines.push(`Total: ${formatPrice(alert.total, alert.currency)} · ${pay}`);
  const who = [alert.customerName, alert.customerPhone].filter(Boolean).join(" · ");
  if (who) lines.push(who);
  if (orderScreenUrl) lines.push("", `Order screen: ${orderScreenUrl}`);
  return lines.join("\n");
}
