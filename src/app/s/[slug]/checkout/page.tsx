// The checkout page: /s/{slug}/checkout. The server loads the shop, checks the table
// and loads the menu; CheckoutForm (on the phone) reads the saved order and shows it.

import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { shopLink } from "@/lib/links";
import type { Currency } from "@/lib/money";
import { paymentMethodsFor } from "@/lib/payment";
import { getDictionary, pickLang } from "@/i18n";
import { BackHeader, BrandPage, BrandTop, CustomerPage, Sheet } from "../customer-ui";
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
    .select("id, name, logo_url, currency, is_open, brand_color, khqr_url")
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
    <BrandPage lang={lang} colour={shop.brand_color}>
      <BackHeader
        colour={shop.brand_color}
        menuLink={menuLink}
        backWords={words.backToMenu}
        slug={slug}
        path="/checkout"
        lang={lang}
        table={tableParam}
      />
      <BrandTop colour={shop.brand_color} className="pt-1 pb-5">
        <h1 className="text-2xl leading-normal font-bold">{words.checkout}</h1>
        <p className="text-sm">{shop.name}</p>
      </BrandTop>
      <Sheet className="pt-5 pb-32">
        <CheckoutForm
          shop={{
            slug,
            name: shop.name,
            currency: shop.currency as Currency,
            brandColour: shop.brand_color,
            logoUrl: shop.logo_url,
            isOpen: shop.is_open,
            payments: paymentMethodsFor(shop),
          }}
          table={table}
          menu={menu}
          words={words}
          menuLink={menuLink}
          keep={keep}
        />
      </Sheet>
    </BrandPage>
  );
}

export default function CheckoutPage(props: Props) {
  return (
    <CustomerPage>
      <Checkout {...props} />
    </CustomerPage>
  );
}
