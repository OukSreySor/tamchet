import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/i18n";
import { errorText, getOwnerWords, type OwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { siteOrigin } from "@/lib/site-url";
import { orderLink, qrDataUrl, qrFileName } from "@/lib/tables";
import { OwnerLangToggle } from "../../lang/owner-lang-toggle";
import { addTables, deleteTable } from "./actions";
import { PrintButton } from "./print-button";

type Props = { searchParams: Promise<{ error?: string }> };

type CardProps = {
  shopName: string;
  title: string;
  qr: string;
  link: string;
  fileName: string;
  words: OwnerWords;
  tableId?: string;
};

// One printable card: shop name, table name, QR, "Scan to order".
function QrCard({ shopName, title, qr, link, fileName, words, tableId }: CardProps) {
  return (
    <li className="flex break-inside-avoid flex-col items-center gap-1 rounded border p-3 text-center">
      <p className="text-sm text-gray-600">{shopName}</p>
      <p className="text-lg font-bold">{title}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG made on the server */}
      <img src={qr} alt={link} width={160} height={160} className="h-40 w-40" />
      <p className="text-sm">{words.tables.scanToOrder}</p>
      <div className="flex gap-2 print:hidden">
        <a href={qr} download={fileName} className="rounded border px-2 py-1 text-sm">
          {words.tables.download}
        </a>
        {tableId ? (
          <form action={deleteTable}>
            <input type="hidden" name="id" value={tableId} />
            <button className="rounded border px-2 py-1 text-sm text-red-600">{words.common.delete}</button>
          </form>
        ) : null}
      </div>
    </li>
  );
}

async function TablesContent({ searchParams }: Props) {
  await connection();
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase.from("shops").select("id, name, slug").eq("owner_id", user.id).maybeSingle();
  if (!shop) redirect("/dashboard");

  const { data: tables } = await supabase
    .from("dining_tables")
    .select("id, label")
    .eq("shop_id", shop.id)
    .order("sort_order")
    .order("label");

  const origin = await siteOrigin();
  const pickupLink = orderLink(origin, shop.slug);
  const cards = await Promise.all(
    (tables ?? []).map(async (table) => {
      const link = orderLink(origin, shop.slug, table.label);
      return { id: table.id as string, label: table.label as string, link, qr: await qrDataUrl(link) };
    }),
  );
  const error = errorText(words, (await searchParams).error);

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href="/dashboard" className="text-sm underline">
          {words.common.backToDashboard}
        </Link>
        <OwnerLangToggle lang={lang} from="/dashboard/tables" />
      </div>
      <div className="print:hidden">
        <h1 className="text-2xl font-bold">{words.tables.title}</h1>
        <p className="text-sm text-gray-600">{words.tables.help}</p>
      </div>
      {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-600 print:hidden">{error}</p> : null}
      <form action={addTables} className="flex flex-col gap-2 rounded border p-4 print:hidden">
        <label htmlFor="labels" className="font-semibold">
          {words.tables.addLabel}
        </label>
        <input id="labels" name="labels" required maxLength={20} placeholder={words.tables.addPlaceholder} className="rounded border p-2" />
        <button className="rounded bg-black p-2 text-white">{words.tables.addButton}</button>
      </form>
      <div className="print:hidden">
        <PrintButton label={words.tables.print} />
      </div>
      <p className="text-sm text-gray-600 print:hidden">{words.tables.pickupHelp}</p>
      <ul className="grid grid-cols-2 gap-3">
        <QrCard
          shopName={shop.name}
          title={words.tables.pickupTitle}
          qr={await qrDataUrl(pickupLink)}
          link={pickupLink}
          fileName={qrFileName(shop.slug)}
          words={words}
        />
        {cards.map((card) => (
          <QrCard
            key={card.id}
            shopName={shop.name}
            title={t(words.tables.tableName, { label: card.label })}
            qr={card.qr}
            link={card.link}
            fileName={qrFileName(shop.slug, card.label)}
            words={words}
            tableId={card.id}
          />
        ))}
      </ul>
      {cards.length === 0 ? <p className="text-sm text-gray-600 print:hidden">{words.tables.none}</p> : null}
    </div>
  );
}

export default function TablesPage({ searchParams }: Props) {
  return (
    <main className="mx-auto max-w-md p-6 print:max-w-none print:p-0">
      <Suspense fallback={<p>…</p>}>
        <TablesContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
