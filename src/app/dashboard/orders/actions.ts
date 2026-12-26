"use server";

// Runs on the server when staff tap a button on the order screen.
// Row-level security lets an owner change only their own shop's orders, and the
// database checks the order rules again (supabase/009_order_screen.sql).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/menu";
import { ORDER_ACTIONS, needsPaidBy, planChange, type OrderAction } from "@/lib/order-flow";
import { isPaidBy, type PaidBy } from "@/lib/payment";
import type { OwnerError } from "@/i18n/owner";

// error is a word from the "errors" part of the translation files.
export type ChangeResult = { ok: true } | { ok: false; error: OwnerError };

const MAX_REASON = 100;

// The database refuses a change with a word like "tamchet:payFirst".
const DATABASE_ERRORS: OwnerError[] = ["payFirst", "needReason", "badStep"];

// reason is for "cancel"; paidBy is for "paid" and "paidDone".
export type ChangeDetails = { reason?: string; paidBy?: PaidBy };

export async function changeOrder(orderId: string, action: OrderAction, details: ChangeDetails = {}): Promise<ChangeResult> {
  if (!isUuid(orderId) || !ORDER_ACTIONS.includes(action)) return { ok: false, error: "generic" };
  if (needsPaidBy(action) && !isPaidBy(details.paidBy)) return { ok: false, error: "generic" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "logInAgain" };
  const { data: shop } = await supabase.from("shops").select("id").eq("owner_id", user.id).maybeSingle();
  if (!shop) return { ok: false, error: "createShopFirst" };

  const { from, set } = planChange(action);
  const update: Record<string, string> = { ...set };
  if (needsPaidBy(action) && details.paidBy) update.paid_by = details.paidBy;
  if (action === "cancel") {
    const text = (details.reason ?? "").trim().slice(0, MAX_REASON);
    if (!text) return { ok: false, error: "needReason" };
    update.cancel_reason = text;
  }

  // Only change it if it is still where this screen thinks it is.
  const { data, error } = await supabase
    .from("orders")
    .update(update)
    .eq("id", orderId)
    .eq("shop_id", shop.id)
    .in("status", from)
    .select("id");

  revalidatePath("/dashboard/orders");
  if (error) {
    const word = error.message.startsWith("tamchet:") ? error.message.slice("tamchet:".length) : "";
    return { ok: false, error: DATABASE_ERRORS.find((known) => known === word) ?? "generic" };
  }
  if (!data || data.length === 0) return { ok: false, error: "changedElsewhere" };
  return { ok: true };
}
