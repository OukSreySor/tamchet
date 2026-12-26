// Turns the customer's picks into what the cup picture should show. Shops name their
// groups and options freely, so this works from the layer the shop linked, or else
// from the words in the name. Plain functions, so other screens can draw the same cup.

import type { BuilderGroup, Picks } from "./builder";
import { isPreviewLayer, type PreviewLayer } from "./menu";

// Like in a real drink: pearls, jelly and pudding sink, foam and crumbs stay on top.
export type ToppingKind = "pearl" | "jelly" | "pudding" | "foam" | "crumbs";

export function sitsOnTop(kind: ToppingKind): boolean {
  return kind === "foam" || kind === "crumbs";
}

export type CupTopping = {
  id: string;
  kind: ToppingKind;
  colour: string;
  level: number | null; // place in its pile, top or bottom (0 = first), null = not picked
};

export type CupLook = {
  size: number; // 0 (smallest) to 1 (largest)
  sweetness: number | null; // 0 to 1, or null when the drink has no sugar choice
  strength: number; // how dark the tea is, 0 to 1
  ice: number; // 0 to 1
  domeLid: boolean;
  toppings: CupTopping[]; // every topping of the drink, so each one can drop in and out
};

const SUGAR_WORDS = /sugar|sweet|ស្ករ|ផ្អែម/;

// When the shop didn't link an option to a layer, guess it from the group's name,
// so a group called "Ice" still changes the ice.
function layerFromGroupName(name: string): PreviewLayer | null {
  const text = name.toLowerCase();
  if (/\bice\b(?! cream)|ទឹកកក/.test(text)) return "ice";
  if (/size|ទំហំ|កែវ/.test(text)) return "cup";
  if (SUGAR_WORDS.test(text)) return "tea";
  if (/topping|ល្បាយ|គ្រាប់|គ្រឿង/.test(text)) return "toppings";
  if (/\blid\b|គម្រប/.test(text)) return "lid";
  return null;
}

function layerOf(previewLayer: string | null, groupName: string): PreviewLayer | null {
  if (previewLayer && isPreviewLayer(previewLayer)) return previewLayer;
  return layerFromGroupName(groupName);
}

// The part of the cup a whole group is about, or null when it changes nothing we draw.
export function groupLayer(group: BuilderGroup): PreviewLayer | null {
  for (const option of group.options) {
    const layer = layerOf(option.preview_layer, group.name);
    if (layer) return layer;
  }
  return null;
}

// How much an option means, from 0 (none) to 1 (the most). Its name decides when it says so
// ("No ice", "Less", "50%"), otherwise its place in the group does (first = least).
function amountOf(name: string, index: number, count: number): number {
  const text = name.toLowerCase();
  const percent = text.match(/(\d{1,3})\s*%/);
  if (percent) return Math.min(Number(percent[1]) / 100, 1);
  if (/\b(no|none|without|zero)\b|គ្មាន|អត់/.test(text)) return 0;
  if (/\b(less|light|little|half|low)\b|តិច|ពាក់កណ្ដាល/.test(text)) return 0.4;
  if (/\b(extra|more|full|lots|heavy)\b|ច្រើន|បន្ថែម/.test(text)) return 1;
  if (/\b(normal|regular|standard|medium)\b|ធម្មតា|មធ្យម/.test(text)) return 0.7;
  return index / Math.max(count - 1, 1);
}

// Sizes use their place in the list, so "Regular" and "Large" look clearly different.
function sizeOf(name: string, index: number, count: number): number {
  const text = name.toLowerCase();
  if (/\bsmall\b|តូច/.test(text)) return 0;
  if (/\blarge\b|ធំ/.test(text)) return 1;
  return index / Math.max(count - 1, 1);
}

const PEARL_COLOURS = ["#24120b", "#c8102e", "#5b8c2a", "#e07a1f", "#f1ebdd"];

function toppingLook(name: string, index: number): { kind: ToppingKind; colour: string } {
  const text = name.toLowerCase();
  if (/jelly|ចាហួយ/.test(text)) return { kind: "jelly", colour: "#1f3a34" };
  if (/pudding|custard|flan|ពុឌីង/.test(text)) return { kind: "pudding", colour: "#f6c95f" };
  if (/pearl|boba|tapioca|គុជ/.test(text)) return { kind: "pearl", colour: PEARL_COLOURS[0] };
  if (/foam|cream\b|cheese|ហ្វូម|ក្រែម|ឈីស/.test(text)) return { kind: "foam", colour: "#fff6e3" };
  if (/crumb|oreo|cookie|biscuit|\bnuts?\b|peanut|powder|ម្សៅ|សណ្ដែកដី/.test(text)) return { kind: "crumbs", colour: "#4a2c1a" };
  if (/\bbeans?\b|សណ្ដែក/.test(text)) return { kind: "pearl", colour: "#7d2018" };
  return { kind: "pearl", colour: PEARL_COLOURS[index % PEARL_COLOURS.length] };
}

// One option as the cup needs it. It can come from the menu or from a saved order.
export type CupChoice = {
  id: string;
  name: string;
  groupName: string;
  previewLayer: string | null;
  place: number; // place in its group, 0 = first
  count: number; // how many options the group has
  picked: boolean;
};

export function cupLookFrom(choices: CupChoice[]): CupLook {
  const look: CupLook = { size: 1, sweetness: null, strength: 0.5, ice: 0, domeLid: false, toppings: [] };
  const pile = { top: 0, bottom: 0 };

  for (const { id, name, groupName, previewLayer, place, count, picked } of choices) {
    const layer = layerOf(previewLayer, groupName);
    if (layer === "toppings") {
      const topping = toppingLook(name, place);
      const side = sitsOnTop(topping.kind) ? "top" : "bottom";
      look.toppings.push({ id, ...topping, level: picked ? pile[side]++ : null });
      continue;
    }
    if (!picked) continue;
    const amount = amountOf(name, place, count);
    if (layer === "cup") look.size = sizeOf(name, place, count);
    if (layer === "ice") look.ice = amount;
    if (layer === "lid") look.domeLid = amount > 0;
    if (layer === "tea") {
      look.strength = amount;
      if (SUGAR_WORDS.test(groupName.toLowerCase()) || name.includes("%")) look.sweetness = amount;
    }
  }
  return look;
}

// The cup while the customer is choosing.
export function cupLook(groups: BuilderGroup[], picks: Picks): CupLook {
  return cupLookFrom(
    groups.flatMap((group) =>
      group.options.map((option, place) => ({
        id: option.id,
        name: option.name,
        groupName: group.name,
        previewLayer: option.preview_layer,
        place,
        count: group.options.length,
        picked: (picks[group.id] ?? []).includes(option.id),
      })),
    ),
  );
}

// True when every topping in the group sits on top, so its label should point there.
export function isTopGroup(group: BuilderGroup): boolean {
  return group.options.every((option, index) => sitsOnTop(toppingLook(option.name, index).kind));
}

// The names picked in one group: "Pearls, Pudding". Empty when nothing is picked.
export function pickedNames(group: BuilderGroup, picks: Picks): string {
  const picked = picks[group.id] ?? [];
  return group.options
    .filter((option) => picked.includes(option.id))
    .map((option) => option.name)
    .join(", ");
}
