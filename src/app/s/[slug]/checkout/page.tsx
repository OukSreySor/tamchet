// The checkout page: /s/{slug}/checkout. The server loads the shop, checks the table
// and loads the menu; CheckoutForm (on the phone) reads the saved order and shows it.

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { shopLink } from "@/lib/links";
import type { Currency } from "@/lib/money";
import { paymentMethodsFor } from "@/lib/payment";
import { getDictionary, pickLang } from "@/i18n";
import { LangToggle } from "../lang-toggle";
import { CheckoutForm } from "./checkout-form";
import { loadMenu } from "./menu-data";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ table?: string; lang?: string }>;
};

async function Checkout({ params, searchParams }: Props) {
  await connection();
  const { slug } = await params;
  const query = await searchParams;
  const lang = pickLang(query.lang);
  const words = getDictionary(lang);
  const tableParam = query.table?.trim().slice(0, 10) || null;

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, currency, is_open, brand_color, khqr_url")
    .eq("slug", slug)
    .maybeSingle();
  if (!shop) notFound();

  const [menu, tableResult] = await Promise.all([
    loadMenu(supabase, shop.id),
    tableParam
      ? supabase.from("dining_tables").select("label").eq("shop_id", shop.id).eq("label", tableParam).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const table = tableResult.data?.label ?? null;
  const keep = { table: tableParam, lang: query.lang ? lang : null };
  const menuLink = shopLink(slug, "", keep);

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <Link href={menuLink} className="text-sm underline">
          ← {words.backToMenu}
        </Link>
        <LangToggle slug={slug} path="/checkout" lang={lang} table={tableParam} />
      </header>
      <h1 className="text-xl font-bold">
        {words.checkout} · {shop.name}
      </h1>
      <CheckoutForm
        shop={{
          slug,
          name: shop.name,
          currency: shop.currency as Currency,
          brandColour: shop.brand_color,
          isOpen: shop.is_open,
          khqrUrl: shop.khqr_url,
          payments: paymentMethodsFor(shop),
        }}
        table={table}
        menu={menu}
        words={words}
        menuLink={menuLink}
        keep={keep}
      />
    </div>
  );
}

export default function CheckoutPage(props: Props) {
  return (
    // Customer pages always use a light page with dark text, even when the phone is in
    // dark mode, so every word and button stays easy to read.
    <div className="min-h-screen bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <Suspense fallback={<p className="text-gray-500">…</p>}>
          <Checkout {...props} />
        </Suspense>
      </main>
    </div>
  );
}
