"use server";

// Runs on the server when the customer taps "Place order".
// It first checks the shape of what the phone sent (phone, time, ids), then asks the
// database function place_order (supabase/007_place_order.sql) to check everything
// again, work out the price, give the queue number and save the order in one step.
// The phone never sends a price, and nothing it sends is trusted.
// After the order is saved, the shop gets a Telegram message (issue #14).

import { headers } from "next/headers";
import { after, connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkCheckout, type CheckoutError } from "@/lib/checkout";
import { sendTelegramWithRetry } from "@/lib/telegram";
import { orderAlertText, type OrderAlert } from "@/lib/telegram-message";
import { pickLang } from "@/i18n";
import { getOwnerWords } from "@/i18n/owner";

export type PlaceOrderResult =
  | { ok: true; orderId: string; queueNumber: number; total: number }
  | { ok: false; error: CheckoutError | "closed" };

const KNOWN_ERRORS = ["errorCart", "errorPhone", "errorTime", "errorTable", "errorPayment", "errorTooMany", "errorGeneric", "closed"];

export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  await connection();
  const checked = checkCheckout(input, new Date());
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", { p_order: checked.value });
  if (error || !data) {
    // The database answers with a word from the translation files, like "tamchet:errorCart".
    const word = error?.message.startsWith("tamchet:") ? error.message.slice("tamchet:".length) : "";
    return { ok: false, error: (KNOWN_ERRORS.includes(word) ? word : "errorGeneric") as CheckoutError | "closed" };
  }
  const saved = data as { orderId: string; queueNumber: number; total: number };

  // Tell the shop on Telegram, after the customer already has their answer, so a slow
  // or broken Telegram never slows down or fails the order.
  const origin = (await headers()).get("origin");
  after(async () => {
    const { data: alert, error: alertError } = await supabase.rpc("claim_order_alert", { p_order_id: saved.orderId });
    if (alertError) console.error(`Order ${saved.orderId}: could not get its Telegram alert: ${alertError.message}`);
    if (!alert) return; // shop has no Telegram chat, or it was already sent
    // The message is in the language the owner picked on the dashboard (supabase/013_staff_lang.sql).
    const { data: shop } = await supabase.from("shops").select("staff_lang").eq("slug", checked.value.slug).maybeSingle();
    const words = getOwnerWords(pickLang(shop?.staff_lang)).alert;
    const orderScreen = origin ? `${origin}/dashboard/orders` : null;
    const sent = await sendTelegramWithRetry((alert as OrderAlert).chatId, orderAlertText(alert as OrderAlert, orderScreen, words));
    if (!sent) console.error(`Order ${saved.orderId}: the shop got no Telegram alert.`);
  });

  return { ok: true, orderId: saved.orderId, queueNumber: saved.queueNumber, total: saved.total };
}
