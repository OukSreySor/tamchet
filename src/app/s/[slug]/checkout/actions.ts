"use server";

// Runs on the server when the customer taps "Place order".
// It first checks the shape of what the phone sent (phone, time, ids), then asks the
// database function place_order (supabase/007_place_order.sql) to check everything
// again, work out the price, give the queue number and save the order in one step.
// The phone never sends a price, and nothing it sends is trusted.

import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkCheckout, type CheckoutError } from "@/lib/checkout";

export type PlaceOrderResult =
  | { ok: true; orderId: string; queueNumber: number; total: number }
  | { ok: false; error: CheckoutError | "closed" };

const KNOWN_ERRORS = ["errorCart", "errorPhone", "errorTime", "errorTable", "errorPayment", "errorGeneric", "closed"];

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
  return { ok: true, orderId: saved.orderId, queueNumber: saved.queueNumber, total: saved.total };
}
