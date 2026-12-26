import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import { createShop, updateHoldMinutes, updateMinutesPerDrink, updateShopColour } from "./actions";
import { KhqrUpload } from "./khqr-upload";
import { ShopOpenSwitch } from "./shop-open-switch";
import { TelegramAlerts } from "./telegram/telegram-alerts";
import { botUsername } from "@/lib/telegram";
import { formatPrice, type Currency } from "@/lib/money";
import { cambodiaToday } from "@/lib/order-flow";
import { summariseSales, type SaleRow } from "@/lib/sales";
import { t } from "@/i18n";
import { errorText, getOwnerWords, type OwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { OwnerLangToggle } from "../lang/owner-lang-toggle";

function today(): string {
  return cambodiaToday(new Date());
}

function notExpired(when: string): boolean {
  return new Date(when).getTime() > Date.now();
}

type Props = { searchParams: Promise<{ error?: string }> };

function CreateShopForm({ words }: { words: OwnerWords }) {
  return (
    <form action={createShop} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{words.dashboard.createTitle}</h2>
      <input name="name" placeholder={words.dashboard.shopNamePlaceholder} required minLength={2} maxLength={60} className="rounded border p-2" />
      <label className="text-sm text-gray-600">{words.dashboard.shopLinkHelp}</label>
      <input
        name="slug"
        placeholder="cha-tea"
        required
        minLength={3}
        maxLength={30}
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        title={words.dashboard.shopLinkRule}
        className="rounded border p-2"
      />
      <select name="currency" defaultValue="USD" className="rounded border p-2">
        <option value="USD">{words.dashboard.currencyUsd}</option>
        <option value="KHR">{words.dashboard.currencyKhr}</option>
      </select>
      <button className="rounded bg-black p-2 text-white">{words.dashboard.createButton}</button>
    </form>
  );
}

async function DashboardContent({ searchParams }: Props) {
  await connection();
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, slug, currency, brand_color, khqr_url, hold_minutes, avg_minutes_per_item, is_open")
    .eq("owner_id", user.id)
    .maybeSingle();

  const error = errorText(words, (await searchParams).error);

  // Today's sales (Cambodia date): only paid orders that were not cancelled.
  const { data: todayRows, error: salesError } = shop
    ? await supabase
        .from("orders")
        .select("status, payment_status, paid_by, total")
        .eq("shop_id", shop.id)
        .eq("order_date", today())
    : { data: null, error: null };
  if (salesError) console.error(`Could not load today's sales: ${salesError.message}`);
  const sales = summariseSales((todayRows ?? []) as SaleRow[]);

  // Telegram alerts box: is the bot set up, and is this shop's chat connected?
  const { data: telegram } = shop
    ? await supabase.from("shop_telegram").select("chat_id, chat_title, link_code, link_expires_at").eq("shop_id", shop.id).maybeSingle()
    : { data: null };
  const bot = shop ? await botUsername() : null;
  const freshCode = telegram?.link_code && notExpired(telegram.link_expires_at) ? telegram.link_code : null;

  const currency = shop?.currency as Currency;

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{words.dashboard.title}</h1>
        <OwnerLangToggle lang={lang} from="/dashboard" />
      </div>
      <p className="text-sm text-gray-600">{t(words.dashboard.loggedInAs, { email: user.email ?? "" })}</p>
      {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p> : null}
      {shop ? (
        <div className="rounded border p-4">
          <p className="text-lg font-semibold">{shop.name}</p>
          <p className="text-sm">{t(words.dashboard.customerLink, { link: `/s/${shop.slug}` })}</p>
          <p className="text-sm">{t(words.dashboard.currency, { currency: shop.currency })}</p>
          <div className="mt-3">
            <ShopOpenSwitch isOpen={shop.is_open} from="/dashboard" words={words} />
          </div>
          <section className="mt-3 rounded bg-gray-50 p-3">
            <p className="text-sm text-gray-600">{words.dashboard.salesTitle}</p>
            {salesError ? <p className="text-sm text-red-700">{words.errors.reload}</p> : null}
            <p className="text-3xl font-bold">{salesError ? "—" : formatPrice(sales.total, currency)}</p>
            <p className="text-sm text-gray-600">
              {t(words.dashboard.salesLine, {
                count: String(sales.orders),
                cash: formatPrice(sales.cash, currency),
                khqr: formatPrice(sales.khqr, currency),
              })}
            </p>
          </section>
          <Link href="/dashboard/orders" className="mt-3 block rounded bg-black p-3 text-center font-semibold text-white">
            {words.dashboard.openOrders}
          </Link>
          <form action={updateShopColour} className="mt-2 flex items-center gap-2 text-sm">
            <label htmlFor="brand_color">{words.dashboard.cupColour}</label>
            <input id="brand_color" name="brand_color" type="color" defaultValue={shop.brand_color} className="h-8 w-12" />
            <button className="rounded border px-2 py-1">{words.common.save}</button>
          </form>
          <form action={updateHoldMinutes} className="mt-2 flex items-center gap-2 text-sm">
            <label htmlFor="hold_minutes">{words.dashboard.holdLabel}</label>
            <input
              id="hold_minutes"
              name="hold_minutes"
              type="number"
              min={5}
              max={240}
              defaultValue={shop.hold_minutes}
              className="w-16 rounded border p-1"
            />
            <span>{words.common.minutes}</span>
            <button className="rounded border px-2 py-1">{words.common.save}</button>
          </form>
          <form action={updateMinutesPerDrink} className="mt-2 flex items-center gap-2 text-sm">
            <label htmlFor="avg_minutes_per_item">{words.dashboard.minutesPerDrink}</label>
            <input
              id="avg_minutes_per_item"
              name="avg_minutes_per_item"
              type="number"
              min={1}
              max={30}
              defaultValue={shop.avg_minutes_per_item}
              className="w-16 rounded border p-1"
            />
            <button className="rounded border px-2 py-1">{words.common.save}</button>
          </form>
          <KhqrUpload shopId={shop.id} khqrUrl={shop.khqr_url} words={words} />
          <TelegramAlerts
            botUsername={bot}
            chatTitle={telegram?.chat_id ? (telegram.chat_title ?? words.telegram.yourChat) : null}
            linkCode={telegram?.chat_id ? null : freshCode}
            words={words}
          />
          <Link href="/dashboard/menu" className="mt-2 inline-block text-sm underline">
            {words.dashboard.manageMenu}
          </Link>
          <Link href="/dashboard/tables" className="inline-block text-sm underline">
            {words.dashboard.manageTables}
          </Link>
        </div>
      ) : (
        <CreateShopForm words={words} />
      )}
      <form>
        <button formAction={logout} className="rounded border p-2">
          {words.common.logOut}
        </button>
      </form>
    </div>
  );
}

export default function DashboardPage({ searchParams }: Props) {
  return (
    <main className="mx-auto max-w-sm p-6">
      <Suspense fallback={<p className="text-gray-500">…</p>}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
