// One id per order, made on the phone (issue #43). If the signal drops and the customer
// sends the same order again, it goes out with the same id, and the database gives back
// the first order instead of saving a second one. A changed order gets a new id.

import type { CheckoutRequest } from "./checkout";

type Saved = { id: string; order: string; at: number };

// Kept until the tab closes, so it survives a page reload. After 30 minutes the same
// drinks are more likely a new order than another try.
const KEEP_MS = 30 * 60 * 1000;

function storageKey(slug: string) {
  return `tamchet:request:${slug}`;
}

// crypto.randomUUID is missing on older phones, so the id is made from random bytes.
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

// For browsers that block storage: enough for a second tap, but not for a page reload.
const memory = new Map<string, Saved>();

function read(slug: string): Saved | null {
  try {
    const text = window.sessionStorage.getItem(storageKey(slug));
    return text ? (JSON.parse(text) as Saved) : (memory.get(slug) ?? null);
  } catch {
    return memory.get(slug) ?? null;
  }
}

export function requestIdFor(order: Omit<CheckoutRequest, "requestId">): string {
  const text = JSON.stringify(order);
  const saved = read(order.slug);
  if (saved && saved.order === text && Date.now() - saved.at < KEEP_MS) return saved.id;

  const next: Saved = { id: newId(), order: text, at: Date.now() };
  memory.set(order.slug, next);
  try {
    window.sessionStorage.setItem(storageKey(order.slug), JSON.stringify(next));
  } catch {
    // Storage is blocked: the copy in memory is used.
  }
  return next.id;
}

// After the shop has the order, so ordering the same drinks again is a new order.
export function forgetRequestId(slug: string) {
  memory.delete(slug);
  try {
    window.sessionStorage.removeItem(storageKey(slug));
  } catch {
    // Storage is blocked: there was nothing saved there.
  }
}
