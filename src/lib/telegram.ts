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

type Answer<T> = { ok: true; result: T } | { ok: false; problem: string; canRetry: boolean; waitSeconds?: number };

const TIMEOUT_MS = 8_000;

async function ask<T>(method: string, body: Record<string, unknown>): Promise<Answer<T>> {
  const key = token();
  if (!key) return { ok: false, problem: "TELEGRAM_BOT_TOKEN is not set", canRetry: false };
  try {
    const response = await fetch(`${API}/bot${key}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await response.json()) as {
      ok: boolean;
      result?: T;
      description?: string;
      parameters?: { retry_after?: number };
    };
    if (data.ok && data.result !== undefined) return { ok: true, result: data.result };
    return {
      ok: false,
      problem: `${response.status} ${data.description ?? "no description"}`,
      // 429 = too many messages, 5xx = Telegram has a problem. Others (like a removed bot) won't fix themselves.
      canRetry: response.status === 429 || response.status >= 500,
      waitSeconds: data.parameters?.retry_after,
    };
  } catch (error) {
    // No internet, too slow, or an answer that isn't JSON. Only the error's name: never log the address, it has the token.
    return { ok: false, problem: error instanceof Error ? error.name : "unknown error", canRetry: true };
  }
}

async function call<T>(method: string, body: Record<string, unknown> = {}): Promise<T | null> {
  const answer = await ask<T>(method, body);
  if (answer.ok) return answer.result;
  if (token()) console.error(`Telegram ${method} failed: ${answer.problem}`);
  return null;
}

export async function sendTelegram(chatId: number, text: string): Promise<boolean> {
  return (await call("sendMessage", messageBody(chatId, text))) !== null;
}

function messageBody(chatId: number, text: string) {
  return { chat_id: chatId, text, disable_web_page_preview: true };
}

// For new order alerts: up to 3 tries, so one short problem doesn't lose the message.
// If Telegram took a message but its answer got lost, the shop may see it twice. That is
// better than not at all, and the order number shows it is the same order.
const RETRY_WAITS_SECONDS = [1, 4];
const MAX_WAIT_SECONDS = 15;

export async function sendTelegramWithRetry(chatId: number, text: string): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    const answer = await ask("sendMessage", messageBody(chatId, text));
    if (answer.ok) return true;
    console.error(`Telegram alert, try ${attempt + 1} failed: ${answer.problem}`);
    if (!answer.canRetry || attempt >= RETRY_WAITS_SECONDS.length) return false;
    const seconds = Math.min(Math.max(RETRY_WAITS_SECONDS[attempt], answer.waitSeconds ?? 0), MAX_WAIT_SECONDS);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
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
