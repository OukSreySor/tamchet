// Loads a shop's whole menu (drinks, option groups, options that aren't sold out)
// in three queries. Checkout needs it to show names and prices for what is in the
// order, and the server needs it to check an order before saving it.

import type { createClient } from "@/lib/supabase/server";
import type { BuilderGroup } from "@/lib/builder";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type MenuDrink = { id: string; name: string; base_price: number; groups: BuilderGroup[] };

export async function loadMenu(supabase: Supabase, shopId: string): Promise<MenuDrink[]> {
  const { data: drinks } = await supabase
    .from("menu_items")
    .select("id, name, base_price")
    .eq("shop_id", shopId)
    .eq("is_available", true)
    .order("sort_order");
  if (!drinks || drinks.length === 0) return [];

  const { data: groups } = await supabase
    .from("option_groups")
    .select("id, menu_item_id, name, min_select, max_select")
    .eq("shop_id", shopId)
    .order("sort_order");

  const { data: options } = await supabase
    .from("options")
    .select("id, option_group_id, name, extra_price, preview_layer")
    .eq("shop_id", shopId)
    .eq("is_available", true)
    .order("sort_order");

  return drinks.map((drink) => ({
    id: drink.id,
    name: drink.name,
    base_price: drink.base_price,
    groups: (groups ?? [])
      .filter((group) => group.menu_item_id === drink.id)
      .map((group) => ({
        id: group.id,
        name: group.name,
        min_select: group.min_select,
        max_select: group.max_select,
        options: (options ?? [])
          .filter((option) => option.option_group_id === group.id)
          .map((option) => ({
            id: option.id,
            name: option.name,
            extra_price: option.extra_price,
            preview_layer: option.preview_layer,
          })),
      })),
  }));
}
