// Matches what is saved on the phone (ids only) with the shop's menu.
// A line is dropped when its drink or one of its options is gone or sold out,
// or when its picks no longer follow the group limits (the shop changed them).
// The checkout page uses this for display, and the server uses it again to check.

import { groupProblem, linePrice, type BuilderGroup, type Picks } from "@/lib/builder";
import type { CartLine } from "@/lib/cart";
import type { MenuDrink } from "./menu-data";

export type OrderLine = {
  line: CartLine;
  drinkName: string;
  optionNames: string[];
  groups: BuilderGroup[]; // with picks, so the page can draw this cup
  picks: Picks;
  price: number; // for showing only; the server works it out again
};

export function matchLines(lines: CartLine[], menu: MenuDrink[]): { matched: OrderLine[]; dropped: number } {
  const matched: OrderLine[] = [];
  let dropped = 0;

  for (const line of lines) {
    const drink = menu.find((item) => item.id === line.menuItemId);
    const picks: Picks = {};
    const optionNames: string[] = [];
    let ok = Boolean(drink) && Array.isArray(line.optionIds);

    if (drink && ok) {
      const known = new Set(drink.groups.flatMap((group) => group.options.map((option) => option.id)));
      if (!line.optionIds.every((id) => known.has(id))) ok = false;
      for (const group of drink.groups) {
        picks[group.id] = group.options.filter((option) => line.optionIds.includes(option.id)).map((option) => option.id);
        if (groupProblem(group, picks[group.id]) !== null) ok = false;
        optionNames.push(...group.options.filter((option) => picks[group.id].includes(option.id)).map((option) => option.name));
      }
    }

    if (!drink || !ok) {
      dropped += 1;
      continue;
    }
    matched.push({
      line,
      drinkName: drink.name,
      optionNames,
      groups: drink.groups,
      picks,
      price: linePrice(drink.base_price, drink.groups, picks, line.quantity),
    });
  }

  return { matched, dropped };
}
