// What the phone sends when the customer places an order, and the checks on it.
// It holds ids, quantities and order details, never a price: the server looks
// up prices itself. Plain functions, so a future mobile app can follow the same rules.

import { MAX_QUANTITY } from "./builder";
import { isUuid } from "./menu";
import { isPaymentMethod, type PaymentMethod } from "./payment";

export const MAX_LINES = 20;
export const MAX_OPTIONS_PER_LINE = 40;
export const MAX_NAME_LENGTH = 40;
// A set pickup time must be at least this many minutes away, so the shop has time to make it.
export const MIN_PICKUP_MINUTES = 10;

export type OrderType = "dine_in" | "pickup";

export type CheckoutRequest = {
  slug: string;
  orderType: OrderType;
  table: string | null; // dine-in only
  pickupAt: string | null; // "HH:MM" Cambodia time, or null for "as soon as possible"
  phone: string | null; // may be empty for dine-in
  name: string;
  payment: PaymentMethod;
  requestId: string; // made by the phone, so the same order sent twice is saved once
  lines: { menuItemId: string; optionIds: string[]; quantity: number }[];
};

// The error names match words in the translation files (errorPhone, errorTime...).
export type CheckoutError = "errorCart" | "errorPhone" | "errorTime" | "errorTable" | "errorPayment" | "errorTooMany" | "errorGeneric";

// Cambodian phone numbers: 0 + 8 or 9 digits (012 345 678), or +855 without the 0.
// Spaces and dashes are fine. Returns the number as 0XXXXXXXX, or null.
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const local = digits.startsWith("+855") ? "0" + digits.slice(4) : digits.startsWith("855") ? "0" + digits.slice(3) : digits;
  return /^0\d{8,9}$/.test(local) ? local : null;
}

// Minutes since midnight in Cambodia (UTC+7, no daylight saving), for the given moment.
export function cambodiaMinutesNow(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + 7 * 60) % (24 * 60);
}

// A pickup time like "14:30" must be later today and at least MIN_PICKUP_MINUTES away.
export function pickupTimeIsOk(hhmm: string, now: Date): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return false;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes - cambodiaMinutesNow(now) >= MIN_PICKUP_MINUTES;
}

type Checked = { ok: true; value: CheckoutRequest } | { ok: false; error: CheckoutError };

// Checks the shape of what the phone sent. The server then checks it against the
// database (shop open, table exists, drinks and options belong to the shop).
export function checkCheckout(input: unknown, now: Date): Checked {
  if (typeof input !== "object" || input === null) return { ok: false, error: "errorGeneric" };
  const data = input as Record<string, unknown>;

  const slug = typeof data.slug === "string" ? data.slug : "";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { ok: false, error: "errorGeneric" };

  if (!Array.isArray(data.lines) || data.lines.length === 0 || data.lines.length > MAX_LINES) {
    return { ok: false, error: "errorCart" };
  }
  const lines: CheckoutRequest["lines"] = [];
  for (const raw of data.lines) {
    const line = (raw ?? {}) as Record<string, unknown>;
    const quantity = line.quantity;
    const optionIds = line.optionIds;
    if (typeof line.menuItemId !== "string" || !isUuid(line.menuItemId)) return { ok: false, error: "errorCart" };
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
      return { ok: false, error: "errorCart" };
    }
    if (!Array.isArray(optionIds) || optionIds.length > MAX_OPTIONS_PER_LINE) return { ok: false, error: "errorCart" };
    if (!optionIds.every((id) => typeof id === "string" && isUuid(id))) return { ok: false, error: "errorCart" };
    if (new Set(optionIds).size !== optionIds.length) return { ok: false, error: "errorCart" };
    lines.push({ menuItemId: line.menuItemId, optionIds: optionIds as string[], quantity: quantity as number });
  }

  const orderType = data.orderType;
  if (orderType !== "dine_in" && orderType !== "pickup") return { ok: false, error: "errorGeneric" };

  let table: string | null = null;
  let pickupAt: string | null = null;
  if (orderType === "dine_in") {
    table = typeof data.table === "string" ? data.table.trim().slice(0, 10) : "";
    if (!table) return { ok: false, error: "errorTable" };
  } else if (data.pickupAt !== null && data.pickupAt !== undefined) {
    if (typeof data.pickupAt !== "string" || !pickupTimeIsOk(data.pickupAt, now)) return { ok: false, error: "errorTime" };
    pickupAt = data.pickupAt;
  }

  // Pickup needs a phone number. At a table it can be empty, but a wrong number is still wrong.
  const typedPhone = typeof data.phone === "string" ? data.phone.trim() : "";
  const phone = normalisePhone(typedPhone);
  if (!phone && (orderType === "pickup" || typedPhone)) return { ok: false, error: "errorPhone" };

  const name = (typeof data.name === "string" ? data.name : "").trim().slice(0, MAX_NAME_LENGTH);

  if (!isPaymentMethod(data.payment)) return { ok: false, error: "errorPayment" };

  if (typeof data.requestId !== "string" || !isUuid(data.requestId)) return { ok: false, error: "errorGeneric" };

  return { ok: true, value: { slug, orderType, table, pickupAt, phone, name, payment: data.payment, requestId: data.requestId, lines } };
}
