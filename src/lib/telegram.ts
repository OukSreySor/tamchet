// Talking to the Telegram Bot API. Server only: it uses TELEGRAM_BOT_TOKEN, which
// lives only in the environment variables (.env.local and Vercel), never in the repo
// and never in the browser. Never import this file from a "use client" file.

const API = "https://api.telegram.org";

function token(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN || null;
}

export function telegramIsSetUp(): boolean {
  return token() !== null;
}

async function call<T>(method: string, body: Record<string, unknown> = {}): Promise<T | null> {
  const key = token();
  if (!key) return null;
  try {
    const response = await fetch(`${API}/bot${key}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = (await response.json()) as { ok: boolean; result?: T };
    return data.ok && data.result !== undefined ? data.result : null;
  } catch {
    return null; // Telegram down or no internet: the order is saved anyway
  }
}

export async function sendTelegram(chatId: number, text: string): Promise<boolean> {
  return (await call("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true })) !== null;
}

// The bot's @username, for the "Connect Telegram" links.
let cachedUsername: string | null = null;
export async function botUsername(): Promise<string | null> {
  if (cachedUsername) return cachedUsername;
  const me = await call<{ username: string }>("getMe");
  cachedUsername = me?.username ?? null;
  return cachedUsername;
}

// "/start CODE" messages people sent the bot (from the Connect links).
export type StartMessage = { code: string; chatId: number; chatTitle: string };

type Update = {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number; title?: string; first_name?: string; last_name?: string };
  };
};

const START = /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{16,64})$/;

// Reads new messages to the bot and marks them as read. Every waiting
// "/start CODE" is returned, for every shop, so none is lost.
export async function takeStartMessages(): Promise<StartMessage[]> {
  const updates = await call<Update[]>("getUpdates", { timeout: 0, allowed_updates: ["message"] });
  if (!updates || updates.length === 0) return [];
  await call("getUpdates", { offset: updates[updates.length - 1].update_id + 1, timeout: 0 });

  const found: StartMessage[] = [];
  for (const update of updates) {
    const message = update.message;
    const match = message?.text ? START.exec(message.text.trim()) : null;
    if (!message || !match) continue;
    const chat = message.chat;
    const title = chat.title ?? [chat.first_name, chat.last_name].filter(Boolean).join(" ");
    found.push({ code: match[1], chatId: chat.id, chatTitle: title || "Telegram" });
  }
  return found;
}
