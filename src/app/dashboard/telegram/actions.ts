"use server";

// The owner's buttons in the dashboard's "Telegram alerts" box.

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendTelegram, takeStartMessages } from "@/lib/telegram";

export type TelegramResult = { message: string; ok: boolean } | null;

async function ownShop() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: shop } = await supabase.from("shops").select("id, name").eq("owner_id", user.id).maybeSingle();
  return shop ? { supabase, shop } : null;
}

// "Connect Telegram": make a one-time code for the Telegram links, good for 15 minutes.
export async function startTelegramLink(): Promise<void> {
  const own = await ownShop();
  if (!own) return;
  const code = randomBytes(18).toString("base64url"); // 24 letters, too long to guess
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await own.supabase
    .from("shop_telegram")
    .upsert({ shop_id: own.shop.id, link_code: code, link_expires_at: expires }, { onConflict: "shop_id" });
  revalidatePath("/dashboard");
}

// "I pressed Start": read what people sent the bot and connect the chats with a valid code.
export async function checkTelegramLink(): Promise<TelegramResult> {
  const own = await ownShop();
  if (!own) return { ok: false, message: "Please log in again." };

  let connectedHere = false;
  for (const start of await takeStartMessages()) {
    const { data: shopName } = await own.supabase.rpc("link_telegram_chat", {
      p_code: start.code,
      p_chat_id: start.chatId,
      p_chat_title: start.chatTitle,
    });
    if (typeof shopName !== "string") continue; // wrong or old code
    await sendTelegram(start.chatId, `✅ TamChet: new orders for ${shopName} will show up here.`);
    if (shopName === own.shop.name) connectedHere = true;
  }
  revalidatePath("/dashboard");
  if (connectedHere) return { ok: true, message: "Connected. Check Telegram for the welcome message." };
  return { ok: false, message: "Not found yet. Press Start in Telegram first, then check again." };
}

export async function sendTelegramTest(): Promise<TelegramResult> {
  const own = await ownShop();
  if (!own) return { ok: false, message: "Please log in again." };
  const { data } = await own.supabase.from("shop_telegram").select("chat_id").eq("shop_id", own.shop.id).maybeSingle();
  if (!data?.chat_id) return { ok: false, message: "Telegram is not connected." };
  const sent = await sendTelegram(data.chat_id, `🔔 Test from TamChet: alerts for ${own.shop.name} work.`);
  return sent
    ? { ok: true, message: "Sent. Check Telegram." }
    : { ok: false, message: "Telegram did not take it. If you removed the bot from the chat, connect again." };
}

export async function disconnectTelegram(): Promise<void> {
  const own = await ownShop();
  if (!own) return;
  await own.supabase.from("shop_telegram").delete().eq("shop_id", own.shop.id);
  revalidatePath("/dashboard");
}
