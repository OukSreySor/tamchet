// Shop owner and staff words (dashboard, order screen, Telegram alerts).
// Kept apart from the customer words (index.ts), so customer pages stay small.

import type { Lang } from "./index";
import ownerEn from "./owner-en.json";
import ownerKm from "./owner-km.json";

export type OwnerWords = typeof ownerEn;
export type OwnerError = keyof OwnerWords["errors"];

const OWNER_DICTIONARIES: Record<Lang, OwnerWords> = { en: ownerEn, km: ownerKm };

export function getOwnerWords(lang: Lang): OwnerWords {
  return OWNER_DICTIONARIES[lang];
}

export function isOwnerError(value: string): value is OwnerError {
  return Object.hasOwn(ownerEn.errors, value);
}

// The words for an error key from a link like ?error=drinkName. Unknown keys show the general message.
export function errorText(words: OwnerWords, key: string | undefined): string | null {
  if (!key) return null;
  return isOwnerError(key) ? words.errors[key] : words.errors.generic;
}
