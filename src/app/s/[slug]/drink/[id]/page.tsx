// The drink builder page: /s/{slug}/drink/{id}. The server loads the drink, its option
// groups and the options that aren't sold out, then hands them to DrinkBuilder,
// which runs on the phone.

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { BuilderGroup } from "@/lib/builder";
import { inkOn } from "@/lib/colour";
import { shopLink } from "@/lib/links";
import { isUuid } from "@/lib/menu";
import type { Currency } from "@/lib/money";
import { getDictionary, pickLang } from "@/i18n";
import { LangToggle } from "../../lang-toggle";
import { DrinkBuilder } from "./drink-builder";

type Props = {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ table?: string; lang?: string }>;
};

async function Builder({ params, searchParams }: Props) {
  await connection();
  const { slug, id } = await params;
  const query = await searchParams;
  const lang = pickLang(query.lang);
  const words = getDictionary(lang);
  const table = query.table?.trim().slice(0, 10) || null;
  const keep = { table, lang: query.lang ? lang : null };
  const menuLink = shopLink(slug, "", keep);
  const checkoutLink = shopLink(slug, "/checkout", keep);
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, logo_url, currency, is_open, brand_color")
    .eq("slug", slug)
    .maybeSingle();
  if (!shop) notFound();

  const { data: drink } = await supabase
    .from("menu_items")
    .select("id, name, description, base_price, is_available")
    .eq("id", id)
    .eq("shop_id", shop.id)
    .maybeSingle();
  if (!drink) notFound();

  if (!drink.is_available) {
    return (
      <div lang={lang} className="flex flex-col gap-3 p-4">
        <p>{words.notAvailable}</p>
        <Link href={menuLink} className="underline">
          {words.backToMenu}
        </Link>
      </div>
    );
  }

  const { data: groupRows } = await supabase
    .from("option_groups")
    .select("id, name, min_select, max_select")
    .eq("menu_item_id", drink.id)
    .order("sort_order");
  const groupIds = (groupRows ?? []).map((group) => group.id);

  const { data: optionRows } = groupIds.length
    ? await supabase
        .from("options")
        .select("id, option_group_id, name, extra_price, preview_layer")
        .in("option_group_id", groupIds)
        .eq("is_available", true)
        .order("sort_order")
    : { data: [] };

  const groups: BuilderGroup[] = (groupRows ?? []).map((group) => ({
    id: group.id,
    name: group.name,
    min_select: group.min_select,
    max_select: group.max_select,
    options: (optionRows ?? [])
      .filter((option) => option.option_group_id === group.id)
      .map((option) => ({
        id: option.id,
        name: option.name,
        extra_price: option.extra_price,
        preview_layer: option.preview_layer,
      })),
  }));

  return (
    <div lang={lang} className="flex flex-1 flex-col" style={{ backgroundColor: shop.brand_color }}>
      <header
        className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 pt-3"
        style={{ color: inkOn(shop.brand_color) }}
      >
        <Link href={menuLink} className="flex min-h-11 items-center text-sm font-medium">
          ← {words.backToMenu}
        </Link>
        <LangToggle slug={slug} path={`/drink/${id}`} lang={lang} table={table} />
      </header>
      <DrinkBuilder
        shop={{
          slug,
          name: shop.name,
          currency: shop.currency as Currency,
          brandColour: shop.brand_color,
          logoUrl: shop.logo_url,
          isOpen: shop.is_open,
        }}
        drink={{ id: drink.id, name: drink.name, description: drink.description, basePrice: drink.base_price }}
        groups={groups}
        words={words}
        checkoutLink={checkoutLink}
      />
    </div>
  );
}

export default function DrinkPage(props: Props) {
  return (
    // Customer pages always use a light page with dark text, even when the phone is in
    // dark mode, so every word and button stays easy to read.
    <div className="flex min-h-svh flex-col bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<p className="p-4 text-gray-500">…</p>}>
          <Builder {...props} />
        </Suspense>
      </main>
    </div>
  );
}
