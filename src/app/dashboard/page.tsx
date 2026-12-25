import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import { createShop, updateHoldMinutes, updateShopColour } from "./actions";
import { KhqrUpload } from "./khqr-upload";
import { TelegramAlerts } from "./telegram/telegram-alerts";
import { botUsername } from "@/lib/telegram";

function notExpired(when: string): boolean {
  return new Date(when).getTime() > Date.now();
}

type Props = { searchParams: Promise<{ error?: string }> };

function CreateShopForm({ error }: { error?: string }) {
  return (
    <form action={createShop} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Create your shop</h2>
      <input name="name" placeholder="Shop name, e.g. Cha Tea" required minLength={2} maxLength={60} className="rounded border p-2" />
      <label className="text-sm text-gray-600">
        Shop link: your customers open /s/<b>your-link</b>
      </label>
      <input
        name="slug"
        placeholder="cha-tea"
        required
        minLength={3}
        maxLength={30}
        pattern="[a-z0-9]+(-[a-z0-9]+)*"
        title="Lowercase letters, numbers and hyphens"
        className="rounded border p-2"
      />
      <select name="currency" defaultValue="USD" className="rounded border p-2">
        <option value="USD">Prices in US dollars</option>
        <option value="KHR">Prices in riel</option>
      </select>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button className="rounded bg-black p-2 text-white">Create shop</button>
    </form>
  );
}

async function DashboardContent({ searchParams }: Props) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, slug, currency, brand_color, khqr_url, hold_minutes")
    .eq("owner_id", user.id)
    .maybeSingle();

  const { error } = await searchParams;

  // Telegram alerts box: is the bot set up, and is this shop's chat connected?
  const { data: telegram } = shop
    ? await supabase.from("shop_telegram").select("chat_id, chat_title, link_code, link_expires_at").eq("shop_id", shop.id).maybeSingle()
    : { data: null };
  const bot = shop ? await botUsername() : null;
  const freshCode = telegram?.link_code && notExpired(telegram.link_expires_at) ? telegram.link_code : null;

  return (
    <>
      <p className="text-sm text-gray-600">Logged in as {user.email}</p>
      {shop ? (
        <div className="rounded border p-4">
          <p className="text-lg font-semibold">{shop.name}</p>
          <p className="text-sm">Customer link: /s/{shop.slug}</p>
          <p className="text-sm">Currency: {shop.currency}</p>
          <Link href="/dashboard/orders" className="mt-3 block rounded bg-black p-3 text-center font-semibold text-white">
            Open order screen
          </Link>
          <form action={updateShopColour} className="mt-2 flex items-center gap-2 text-sm">
            <label htmlFor="brand_color">Cup colour</label>
            <input id="brand_color" name="brand_color" type="color" defaultValue={shop.brand_color} className="h-8 w-12" />
            <button className="rounded border px-2 py-1">Save</button>
          </form>
          <form action={updateHoldMinutes} className="mt-2 flex items-center gap-2 text-sm">
            <label htmlFor="hold_minutes">Keep ready orders for</label>
            <input
              id="hold_minutes"
              name="hold_minutes"
              type="number"
              min={5}
              max={240}
              defaultValue={shop.hold_minutes}
              className="w-16 rounded border p-1"
            />
            <span>min</span>
            <button className="rounded border px-2 py-1">Save</button>
          </form>
          <KhqrUpload shopId={shop.id} khqrUrl={shop.khqr_url} />
          <TelegramAlerts
            botUsername={bot}
            chatTitle={telegram?.chat_id ? (telegram.chat_title ?? "your Telegram chat") : null}
            linkCode={telegram?.chat_id ? null : freshCode}
          />
          <Link href="/dashboard/menu" className="mt-2 inline-block text-sm underline">
            Manage menu
          </Link>
        </div>
      ) : (
        <CreateShopForm error={error} />
      )}
    </>
  );
}

export default function DashboardPage({ searchParams }: Props) {
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <Suspense fallback={<p>Loading...</p>}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
      <form>
        <button formAction={logout} className="rounded border p-2">
          Log out
        </button>
      </form>
    </main>
  );
}
