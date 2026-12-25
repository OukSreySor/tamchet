// The customer's order status page: /s/{slug}/order/{id}.
// The checkout sends the customer here after "Place order". The server loads the
// order once; OrderStatusLive (on the phone) then keeps it up to date by itself.

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { shopLink } from "@/lib/links";
import { isUuid } from "@/lib/menu";
import type { Currency } from "@/lib/money";
import type { OrderStatusView } from "@/lib/order-status";
import { getDictionary, pickLang } from "@/i18n";
import { LangToggle } from "../../lang-toggle";
import { OrderStatusLive } from "./order-status-live";
import type { WaitInfo } from "@/lib/wait";

type Props = {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ table?: string; lang?: string }>;
};

async function OrderPage({ params, searchParams }: Props) {
  await connection();
  const { slug, id } = await params;
  const query = await searchParams;
  const lang = pickLang(query.lang);
  const words = getDictionary(lang);
  const tableParam = query.table?.trim().slice(0, 10) || null;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const [{ data: shop }, { data: order }, { data: wait }] = await Promise.all([
    supabase.from("shops").select("name, currency, brand_color, khqr_url").eq("slug", slug).maybeSingle(),
    supabase.rpc("get_order_status", { p_slug: slug, p_order_id: id }),
    supabase.rpc("get_wait", { p_slug: slug, p_order_id: id }),
  ]);
  if (!shop || !order) notFound();

  const menuLink = shopLink(slug, "", { table: tableParam, lang: query.lang ? lang : null });

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <Link href={menuLink} className="text-sm underline">
          ← {words.backToMenu}
        </Link>
        <LangToggle slug={slug} path={`/order/${id}`} lang={lang} table={tableParam} />
      </header>
      <h1 className="text-xl font-bold">
        {words.orderStatus} · {shop.name}
      </h1>
      <OrderStatusLive
        slug={slug}
        initial={order as OrderStatusView}
        initialWait={wait as WaitInfo | null}
        shop={{
          name: shop.name,
          currency: shop.currency as Currency,
          brandColour: shop.brand_color,
          khqrUrl: shop.khqr_url,
        }}
        words={words}
        menuLink={menuLink}
      />
    </div>
  );
}

export default function OrderStatusPage(props: Props) {
  return (
    // Light page with dark text even in dark mode, like the other customer pages.
    <div className="min-h-screen bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <Suspense fallback={<p className="text-gray-500">…</p>}>
          <OrderPage {...props} />
        </Suspense>
      </main>
    </div>
  );
}
