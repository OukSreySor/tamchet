// The customer's menu page: /s/{slug}. Customers open it from a QR code or a Facebook link.
// No login. "?table=5" means they sit at table 5 (dine-in); no table means pickup.
// It is built on the server, so the phone gets ready HTML and opens fast.

import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SmallCup } from "@/components/cup";
import { cupLook } from "@/lib/cup";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, type Currency } from "@/lib/money";
import { getDictionary, pickLang, t } from "@/i18n";
import { shopLink } from "@/lib/links";
import { levelColour, levelWords, shopWaitLine, type WaitInfo } from "@/lib/wait";
import { CartBar } from "./cart-bar";
import { BrandPage, BrandTop, CustomerPage, Sheet } from "./customer-ui";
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

  const colour = shop.brand_color;

  return (
    <BrandPage lang={lang} colour={colour}>
      <BrandTop colour={colour} className="flex flex-col gap-4 pt-4 pb-5">
        <header className="flex items-center gap-3">
          {shop.logo_url ? (
            <Image src={shop.logo_url} alt="" width={64} height={64} unoptimized className="h-16 w-16 rounded-full bg-white object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-2xl font-bold text-ink">
              {shop.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl leading-normal font-bold">{shop.name}</h1>
            <p className="text-sm">{table ? t(words.dineIn, { table }) : words.pickup}</p>
          </div>
          <LangToggle slug={slug} path="" lang={lang} table={tableParam} />
        </header>

        {tableParam && !table ? (
          <p className="rounded-2xl bg-amber-100 p-3 text-sm text-amber-900">{t(words.tableNotFound, { table: tableParam })}</p>
        ) : null}

        {!shop.is_open ? (
          <p className="rounded-2xl bg-red-50 p-4 text-center font-semibold text-red-700">{words.closed}</p>
        ) : null}

        {shop.is_open && busy ? (
          <p className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm text-gray-900">
            <span aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-full ${levelColour(busy.level)}`} />
            <span>
              <span className="font-semibold">{levelWords(busy.level, words)}</span> · {shopWaitLine(busy, words)}
            </span>
          </p>
        ) : null}
      </BrandTop>

      <Sheet className="gap-3 pt-5 pb-28">
        <h2 className="text-xl leading-normal font-bold">{words.menu}</h2>
        {drinks && drinks.length > 0 ? (
          <ul className={`grid grid-cols-2 gap-3 ${shop.is_open ? "" : "opacity-50"}`}>
            {drinks.map((drink) => (
              <li key={drink.id}>
                <Link
                  href={shopLink(slug, `/drink/${drink.id}`, keep)}
                  className="flex h-full flex-col overflow-hidden rounded-2xl bg-soft active:opacity-70"
                >
                  {drink.photo_url ? (
                    <Image src={drink.photo_url} alt="" width={240} height={240} unoptimized className="aspect-square w-full object-cover" />
                  ) : (
                    // No photo yet: a plain cup in the shop's colour
                    <div className="relative aspect-square" style={{ backgroundColor: colour }}>
                      <SmallCup look={cupLook([], {})} brandColour={colour} logoUrl={shop.logo_url} shopName={shop.name} className="absolute inset-0 h-full w-full p-4" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <p className="font-semibold">{drink.name}</p>
                    {drink.description ? <p className="line-clamp-2 text-sm text-gray-600">{drink.description}</p> : null}
                    <p className="mt-auto text-lg font-bold">{formatPrice(drink.base_price, currency)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-gray-600">{words.empty}</p>
        )}
      </Sheet>
      <CartBar slug={slug} href={shopLink(slug, "/checkout", keep)} label={words.viewOrder} />
    </BrandPage>
  );
}

export default function ShopMenuPage(props: Props) {
  return (
    <CustomerPage>
      <Menu {...props} />
    </CustomerPage>
  );
}
