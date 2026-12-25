// Rules for building one drink: what is picked, whether the picks follow each group's
// limits, and the price. Plain functions with no page code, so the server can use the
// same rules again when the order is saved (#11) and a future mobile app can copy them.

export const MAX_QUANTITY = 20;

export type BuilderOption = {
  id: string;
  name: string;
  extra_price: number; // smallest unit: cents or riel
  preview_layer: string | null;
};

export type BuilderGroup = {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  options: BuilderOption[]; // only options that aren't sold out, in the shop's order
};

// Group id -> the option ids picked in that group.
export type Picks = Record<string, string[]>;

// Starting picks: a group that must be picked gets its first options picked,
// so "Size: Regular" is already chosen. Optional groups start empty.
export function defaultPicks(groups: BuilderGroup[]): Picks {
  const picks: Picks = {};
  for (const group of groups) {
    picks[group.id] = group.options.slice(0, group.min_select).map((option) => option.id);
  }
  return picks;
}

// What happens when the customer taps an option.
export function togglePick(picks: Picks, group: BuilderGroup, optionId: string): Picks {
  const current = picks[group.id] ?? [];
  const isPicked = current.includes(optionId);
  let next: string[];

  if (group.max_select === 1) {
    // One choice only, like size: tapping another one swaps it.
    // Tapping the picked one again clears it, unless the group must be picked.
    if (isPicked) next = group.min_select >= 1 ? current : [];
    else next = [optionId];
  } else if (isPicked) {
    next = current.filter((id) => id !== optionId);
  } else if (current.length < group.max_select) {
    next = [...current, optionId];
  } else {
    next = current; // already at the most allowed
  }

  return { ...picks, [group.id]: next };
}

// "tooFew" or "tooMany" when a group's picks break its limits, otherwise null.
export function groupProblem(group: BuilderGroup, picked: string[]): "tooFew" | "tooMany" | null {
  if (picked.length < group.min_select) return "tooFew";
  if (picked.length > group.max_select) return "tooMany";
  return null;
}

export function picksAreValid(groups: BuilderGroup[], picks: Picks): boolean {
  return groups.every((group) => groupProblem(group, picks[group.id] ?? []) === null);
}

// Price = (base price + every picked option's extra price) x quantity, in whole cents or riel.
export function linePrice(basePrice: number, groups: BuilderGroup[], picks: Picks, quantity: number): number {
  let unit = basePrice;
  for (const group of groups) {
    const picked = picks[group.id] ?? [];
    for (const option of group.options) {
      if (picked.includes(option.id)) unit += option.extra_price;
    }
  }
  return unit * quantity;
}

// All picked option ids, in the order of the groups.
export function pickedOptionIds(groups: BuilderGroup[], picks: Picks): string[] {
  return groups.flatMap((group) => picks[group.id] ?? []);
}
