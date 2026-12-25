"use server";

// The owner's buttons in the dashboard's "Telegram alerts" box.

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/i18n";
import { getOwnerWords, type OwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { sendTelegram, takeStartMessages } from "@/lib/telegram";

// message is a word from the "telegram" or "errors" part of the translation files.
export type TelegramResult = { message: TelegramMessage; ok: boolean } | null;
type TelegramMessage = "connected" | "notFoundYet" | "notConnected" | "testSent" | "testFailed" | "logInAgain";

async function ownerWords(): Promise<OwnerWords> {
  return getOwnerWords(await getOwnerLang());
}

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
  if (!own) return { ok: false, message: "logInAgain" };
  const words = await ownerWords();

  let connectedHere = false;
  for (const start of await takeStartMessages()) {
    const { data: shopName } = await own.supabase.rpc("link_telegram_chat", {
      p_code: start.code,
      p_chat_id: start.chatId,
      p_chat_title: start.chatTitle,
    });
    if (typeof shopName !== "string") continue; // wrong or old code
    await sendTelegram(start.chatId, t(words.alert.welcome, { shop: shopName }));
    if (shopName === own.shop.name) connectedHere = true;
  }
  revalidatePath("/dashboard");
  if (connectedHere) return { ok: true, message: "connected" };
  return { ok: false, message: "notFoundYet" };
}

export async function sendTelegramTest(): Promise<TelegramResult> {
  const own = await ownShop();
  if (!own) return { ok: false, message: "logInAgain" };
  const { data } = await own.supabase.from("shop_telegram").select("chat_id").eq("shop_id", own.shop.id).maybeSingle();
  if (!data?.chat_id) return { ok: false, message: "notConnected" };
  const words = await ownerWords();
  const sent = await sendTelegram(data.chat_id, t(words.alert.test, { shop: own.shop.name }));
  return sent
    ? { ok: true, message: "testSent" }
    : { ok: false, message: "testFailed" };
}

export async function disconnectTelegram(): Promise<void> {
  const own = await ownShop();
  if (!own) return;
  await own.supabase.from("shop_telegram").delete().eq("shop_id", own.shop.id);
  revalidatePath("/dashboard");
}
