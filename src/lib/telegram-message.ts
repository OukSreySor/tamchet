// The text of the Telegram message the shop gets for a new order.
// A plain function, so it is easy to test and a future app can reuse it.
// The words come from the "alert" part of the owner translation files, in the shop's staff language.

import { formatPrice, type Currency } from "./money";
import { cambodiaTime } from "./order-status";
import type { PaymentMethod } from "./payment";
import { t } from "@/i18n";
import type { OwnerWords } from "@/i18n/owner";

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

export function orderAlertText(alert: OrderAlert, orderScreenUrl: string | null, words: OwnerWords["alert"]): string {
  const where =
    alert.orderType === "dine_in"
      ? t(words.table, { table: alert.table ?? "?" })
      : alert.pickupAt
        ? t(words.pickupAt, { time: cambodiaTime(alert.pickupAt) })
        : words.pickupNow;
  const lines = [t(words.newOrder, { number: String(alert.queueNumber) }), where, ""];
  for (const item of alert.items) {
    lines.push(`${item.quantity} × ${item.name}`);
    if (item.options.length > 0) lines.push(`   ${item.options.join(", ")}`);
  }
  lines.push("");
  const pay = alert.paymentMethod === "khqr" ? words.payKhqr : words.payCounter;
  lines.push(t(words.total, { total: formatPrice(alert.total, alert.currency), pay }));
  const who = [alert.customerName, alert.customerPhone].filter(Boolean).join(" · ");
  if (who) lines.push(who);
  if (orderScreenUrl) lines.push("", t(words.orderScreen, { url: orderScreenUrl }));
  return lines.join("\n");
}
