import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import { createShop, updateShopColour } from "./actions";
import { KhqrUpload } from "./khqr-upload";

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
    .select("id, name, slug, currency, brand_color, khqr_url")
    .eq("owner_id", user.id)
    .maybeSingle();

  const { error } = await searchParams;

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
          <KhqrUpload shopId={shop.id} khqrUrl={shop.khqr_url} />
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
