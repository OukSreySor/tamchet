// Customer-facing words live in translation files (km.json, en.json), not in the pages.
// To add a language later, add a file and put it in DICTIONARIES.

import en from "./en.json";
import km from "./km.json";

export type Lang = "km" | "en";
export type Dictionary = typeof en;

const DICTIONARIES: Record<Lang, Dictionary> = { en, km };

// Khmer first, because most customers are in Cambodia. "?lang=en" switches to English.
export function pickLang(value: string | undefined): Lang {
  return value === "en" ? "en" : "km";
}

export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang];
}

// Fills in {words} in a sentence: t("Table {table}", { table: "5" }) -> "Table 5".
export function t(text: string, values: Record<string, string> = {}): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);
}

