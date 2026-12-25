// Rules for the menu that both the pages and the server actions use.
// (A "use server" file can only export async functions, so shared rules live here.)
// The words shown to the owner come from the translation files (owner-en.json, owner-km.json).

import type { Currency } from "./money";
import { t } from "@/i18n";
import type { OwnerError, OwnerWords } from "@/i18n/owner";

// The cup preview is a stack of picture layers. An option can change one of them,
// for example "Large" changes the cup and "Pearls" changes the toppings.
// Their names are in the "layers" part of the translation files.
export const PREVIEW_LAYERS = ["cup", "tea", "ice", "toppings", "lid"] as const;

export type PreviewLayer = (typeof PREVIEW_LAYERS)[number];

export function isPreviewLayer(value: string): value is PreviewLayer {
  return (PREVIEW_LAYERS as readonly string[]).includes(value);
}

// Limits for how many options a customer picks in one group.
// min 0 = optional (for example toppings), min 1 = must pick (for example size).
export const MAX_PICKS = 20;

// Returns an error word, or null when the numbers make sense.
export function checkPickLimits(min: number, max: number): OwnerError | null {
  if (!Number.isInteger(min) || !Number.isInteger(max)) return "pickWhole";
  if (min < 0 || min > MAX_PICKS) return "pickFewest";
  if (max < 1 || max > MAX_PICKS) return "pickMost";
  if (max < min) return "pickOrder";
  return null;
}

// Plain words for the owner: "Must pick 1", "Optional, pick up to 3", "Pick 1 to 2".
export function describePicks(min: number, max: number, words: OwnerWords): string {
  const values = { min: String(min), max: String(max) };
  if (min === max) return t(words.drink.picksExact, values);
  if (min === 0) return t(words.drink.picksOptional, values);
  return t(words.drink.picksRange, values);
}

// The hint in price boxes: "like 1.50" or "whole riel, like 5000".
export function priceHint(currency: Currency, words: OwnerWords): string {
  return currency === "USD" ? words.menu.priceHintUsd : words.menu.priceHintKhr;
}

// Ids from Supabase are UUIDs. Checking them first gives a clear error
// instead of a database error when a form is changed by hand.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
