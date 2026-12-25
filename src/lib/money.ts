// Prices are saved as whole numbers in the smallest unit:
// USD in cents (1.50 -> 150), KHR in riel (5000 -> 5000).
// Whole numbers avoid rounding mistakes like 0.1 + 0.2 = 0.30000000000000004.

export type Currency = "USD" | "KHR";

// The biggest price we accept: $10,000.00 or 10,000,000 riel.
// It keeps typing mistakes (an extra zero) out of the menu.
const MAX_PRICE: Record<Currency, number> = { USD: 1_000_000, KHR: 10_000_000 };

// Turns what the owner typed ("1.5", "1.50", "5000") into the saved number.
// Returns null when it isn't a valid price.
export function toSmallestUnit(input: string, currency: Currency): number | null {
  const text = input.trim();
  let amount: number;
  if (currency === "USD") {
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
    const [whole, cents = ""] = text.split(".");
    amount = Number(whole) * 100 + Number(cents.padEnd(2, "0"));
  } else {
    if (!/^\d+$/.test(text)) return null;
    amount = Number(text);
  }
  return amount <= MAX_PRICE[currency] ? amount : null;
}

// The opposite, to fill an edit form: 150 -> "1.50", 5000 -> "5000".
export function toInputValue(amount: number, currency: Currency): string {
  return currency === "USD" ? (amount / 100).toFixed(2) : String(amount);
}

// Turns the saved number into text to show: 150 -> "$1.50", 5000 -> "5,000៛".
export function formatPrice(amount: number, currency: Currency): string {
  if (currency === "USD") return "$" + (amount / 100).toFixed(2);
  return amount.toLocaleString("en-US") + "៛";
}

// What to show next to a price box, so the owner knows how to type it.
export function priceHint(currency: Currency): string {
  return currency === "USD" ? "like 1.50" : "whole riel, like 5000";
}

// The same rule as toSmallestUnit, for the browser's own check on the input.
export function pricePattern(currency: Currency): string {
  return currency === "USD" ? "\\d+(\\.\\d{1,2})?" : "\\d+";
}
