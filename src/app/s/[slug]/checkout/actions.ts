"use server";

// Runs on the server when the customer taps "Place order".
// It never trusts the phone: it checks the order again against the database.
// Saving the order, the price and the queue number come in #11 (createOrder).

import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkCheckout, type CheckoutError } from "@/lib/checkout";
import { paymentMethodsFor } from "@/lib/payment";
import { loadMenu } from "./menu-data";
import { matchLines } from "./order-lines";

export type PlaceOrderResult = { ok: true } | { ok: false; error: CheckoutError | "closed" };

export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  await connection();
  const checked = checkCheckout(input, new Date());
  if (!checked.ok) return checked;
  const order = checked.value;

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("id, is_open, khqr_url")
    .eq("slug", order.slug)
    .maybeSingle();
  if (!shop) return { ok: false, error: "errorGeneric" };
  if (!shop.is_open) return { ok: false, error: "closed" };
  if (!paymentMethodsFor(shop).includes(order.payment)) return { ok: false, error: "errorPayment" };

  if (order.orderType === "dine_in") {
    const { data: table } = await supabase
      .from("dining_tables")
      .select("id")
      .eq("shop_id", shop.id)
      .eq("label", order.table ?? "")
      .maybeSingle();
    if (!table) return { ok: false, error: "errorTable" };
  }

  // Every drink and option must belong to this shop, be available, and follow the group limits.
  const menu = await loadMenu(supabase, shop.id);
  const { dropped } = matchLines(order.lines, menu);
  if (dropped > 0) return { ok: false, error: "errorCart" };

  // #11 saves the order here and sends the customer to their order status page.
  return { ok: true };
}
