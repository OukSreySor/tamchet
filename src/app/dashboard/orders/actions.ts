"use server";

// Runs on the server when staff tap a button on the order screen.
// Row-level security lets an owner change only their own shop's orders, and the
// database checks the order rules again (supabase/009_order_screen.sql).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/menu";
import { ORDER_ACTIONS, planChange, type OrderAction } from "@/lib/order-flow";

export type ChangeResult = { ok: true } | { ok: false; message: string };

const MAX_REASON = 100;

// What staff see when the database refuses a change.
const MESSAGES: Record<string, string> = {
  payFirst: "This pickup order isn't paid yet. Mark it paid before making it.",
  needReason: "Please write a reason for cancelling. The customer sees it.",
  badStep: "This order can't move that way.",
};

export async function changeOrder(orderId: string, action: OrderAction, reason?: string): Promise<ChangeResult> {
  if (!isUuid(orderId) || !ORDER_ACTIONS.includes(action)) return { ok: false, message: "Something went wrong. Please try again." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };
  const { data: shop } = await supabase.from("shops").select("id").eq("owner_id", user.id).maybeSingle();
  if (!shop) return { ok: false, message: "Please create your shop first." };

  const { from, set } = planChange(action);
  const update: Record<string, string> = { ...set };
  if (action === "cancel") {
    const text = (reason ?? "").trim().slice(0, MAX_REASON);
    if (!text) return { ok: false, message: MESSAGES.needReason };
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
    return { ok: false, message: MESSAGES[word] ?? "Something went wrong. Please try again." };
  }
  if (!data || data.length === 0) return { ok: false, message: "This order changed on another screen. The list is up to date now." };
  return { ok: true };
}
