// The customer's menu page: /s/{slug}. Customers open it from a QR code or a Facebook link.
// No login. "?table=5" means they sit at table 5 (dine-in); no table means pickup.
// It is built on the server, so the phone gets ready HTML and opens fast.

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, type Currency } from "@/lib/money";
import { getDictionary, pickLang, t } from "@/i18n";
import { shopLink } from "@/lib/links";
import { levelColour, levelWords, shopWaitLine, type WaitInfo } from "@/lib/wait";
import { CartBar } from "./cart-bar";
import { LangToggle } from "./lang-toggle";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ table?: string; lang?: string }>;
};


async function Menu({ params, searchParams }: Props) {
  await connection();
  const { slug } = await params;
  const query = await searchParams;
  const lang = pickLang(query.lang);
  const words = getDictionary(lang);
  // A table label is short, like "5" or "A2". Anything longer is ignored.
  const tableParam = query.table?.trim().slice(0, 10) || null;

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, logo_url, currency, is_open, brand_color")
    .eq("slug", slug)
    .maybeSingle();
  if (!shop) notFound();

  // Load the drinks, check the table and ask how busy the shop is, all at the same time.
  const [{ data: drinks }, tableResult, { data: wait }] = await Promise.all([
    supabase
      .from("menu_items")
      .select("id, name, description, photo_url, base_price")
      .eq("shop_id", shop.id)
      .eq("is_available", true)
      .order("sort_order"),
    tableParam
      ? supabase
          .from("dining_tables")
          .select("label")
          .eq("shop_id", shop.id)
          .eq("label", tableParam)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.rpc("get_wait", { p_slug: slug }),
  ]);
  const busy = wait as WaitInfo | null;
  const table = tableResult.data?.label ?? null;
  const currency = shop.currency as Currency;
  const keep = { table: tableParam, lang: query.lang ? lang : null };

  return (
    <div lang={lang} className="flex flex-col gap-4 pb-24">
      <header className="flex items-center gap-3">
        {shop.logo_url ? (
          <Image src={shop.logo_url} alt="" width={56} height={56} unoptimized className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-200 text-xl font-bold">
            {shop.name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex-1">
          <h1 className="text-xl font-bold">{shop.name}</h1>
          <p className="text-sm text-gray-600">
            {table ? t(words.dineIn, { table }) : words.pickup}
          </p>
        </div>
        <LangToggle slug={slug} path="" lang={lang} table={tableParam} />
      </header>

      {tableParam && !table ? (
        <p className="rounded bg-yellow-50 p-3 text-sm text-yellow-800">{t(words.tableNotFound, { table: tableParam })}</p>
      ) : null}

      {!shop.is_open ? (
        <p className="rounded bg-red-50 p-4 text-center font-semibold text-red-700">{words.closed}</p>
      ) : null}

      {shop.is_open && busy ? (
        <p className="flex items-center gap-2 rounded border p-3 text-sm">
          <span aria-hidden="true" className={`h-3 w-3 rounded-full ${levelColour(busy.level)}`} />
          <span className="font-semibold">{levelWords(busy.level, words)}</span>
          <span className="text-gray-600">· {shopWaitLine(busy, words)}</span>
        </p>
      ) : null}

      <h2 className="text-lg font-semibold">{words.menu}</h2>
      {drinks && drinks.length > 0 ? (
        <ul className={`flex flex-col gap-3 ${shop.is_open ? "" : "opacity-50"}`}>
          {drinks.map((drink) => (
            <li key={drink.id}>
              <Link
                href={shopLink(slug, `/drink/${drink.id}`, keep)}
                className="flex gap-3 rounded border p-3 active:bg-gray-50"
              >
                {drink.photo_url ? (
                  <Image src={drink.photo_url} alt={drink.name} width={80} height={80} unoptimized className="h-20 w-20 rounded object-cover" />
                ) : (
                  <div className="h-20 w-20 rounded bg-gray-100" />
                )}
                <div className="flex flex-1 flex-col">
                  <p className="font-semibold">{drink.name}</p>
                  {drink.description ? <p className="text-sm text-gray-600">{drink.description}</p> : null}
                  <p className="mt-auto font-semibold">{formatPrice(drink.base_price, currency)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-gray-600">{words.empty}</p>
      )}
      <CartBar slug={slug} href={shopLink(slug, "/checkout", keep)} label={words.viewOrder} colour={shop.brand_color} />
    </div>
  );
}

export default function ShopMenuPage(props: Props) {
  return (
    // Customer pages always use a light page with dark text, even when the phone is in
    // dark mode, so every word and button stays easy to read.
    <div className="min-h-screen bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <Suspense fallback={<p className="text-gray-500">…</p>}>
          <Menu {...props} />
        </Suspense>
      </main>
    </div>
  );
}
