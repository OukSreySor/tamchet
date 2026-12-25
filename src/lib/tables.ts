// Rules for dine-in tables and their QR codes.

import QRCode from "qrcode";
import type { OwnerError } from "@/i18n/owner";

const MAX_LABEL = 20;
const MAX_AT_ONCE = 50;

// Reads what the owner typed: one table ("5", "Window 2") or a range of numbers ("1-10").
export function parseTableLabels(input: string): { labels: string[] } | { error: OwnerError } {
  const value = input.trim();
  const range = /^(\d{1,4})\s*-\s*(\d{1,4})$/.exec(value);
  if (range) {
    const from = Number(range[1]);
    const to = Number(range[2]);
    if (from > to) return { error: "tableLabel" };
    if (to - from + 1 > MAX_AT_ONCE) return { error: "tooManyTables" };
    return { labels: Array.from({ length: to - from + 1 }, (_, i) => String(from + i)) };
  }
  if (value.length < 1 || value.length > MAX_LABEL) return { error: "tableLabel" };
  return { labels: [value] };
}

// Numbered tables sort by their number; named ones go after them.
export function tableSortOrder(label: string): number {
  return /^\d{1,4}$/.test(label) ? Number(label) : 10000;
}

// The link a QR opens. No table = pickup.
export function orderLink(origin: string, slug: string, table?: string): string {
  const base = `${origin}/s/${slug}`;
  return table ? `${base}?table=${encodeURIComponent(table)}` : base;
}

// The QR as an SVG picture, ready for an <img> or a download link.
export async function qrDataUrl(link: string): Promise<string> {
  const svg = await QRCode.toString(link, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

// A safe file name for the download, e.g. "cha-tea-table-5.svg".
export function qrFileName(slug: string, table?: string): string {
  const part = table ? "table-" + table.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-") : "pickup";
  return `${slug}-${part}.svg`;
}
