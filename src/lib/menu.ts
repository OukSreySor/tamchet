// Rules for the menu that both the pages and the server actions use.
// (A "use server" file can only export async functions, so shared rules live here.)

// The cup preview is a stack of picture layers. An option can change one of them,
// for example "Large" changes the cup and "Pearls" changes the toppings.
export const PREVIEW_LAYERS = [
  { value: "cup", label: "Cup (size)" },
  { value: "tea", label: "Tea (drink colour)" },
  { value: "ice", label: "Ice" },
  { value: "toppings", label: "Toppings" },
  { value: "lid", label: "Lid" },
] as const;

export type PreviewLayer = (typeof PREVIEW_LAYERS)[number]["value"];

export function isPreviewLayer(value: string): value is PreviewLayer {
  return PREVIEW_LAYERS.some((layer) => layer.value === value);
}

// Limits for how many options a customer picks in one group.
// min 0 = optional (for example toppings), min 1 = must pick (for example size).
export const MAX_PICKS = 20;

// Returns an error message, or null when the numbers make sense.
export function checkPickLimits(min: number, max: number): string | null {
  if (!Number.isInteger(min) || !Number.isInteger(max)) return "Pick limits must be whole numbers.";
  if (min < 0 || min > MAX_PICKS) return `Fewest picks must be 0 to ${MAX_PICKS}.`;
  if (max < 1 || max > MAX_PICKS) return `Most picks must be 1 to ${MAX_PICKS}.`;
  if (max < min) return "Most picks can't be smaller than fewest picks.";
  return null;
}

// Plain words for the owner: "Pick 1", "Pick up to 3", "Pick 1 to 2".
export function describePicks(min: number, max: number): string {
  if (min === max) return `Must pick ${min}`;
  if (min === 0) return max === 1 ? "Optional, pick up to 1" : `Optional, pick up to ${max}`;
  return `Pick ${min} to ${max}`;
}

// Ids from Supabase are UUIDs. Checking them first gives a clear error
// instead of a database error when a form is changed by hand.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
