import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, priceHint, pricePattern, type Currency } from "@/lib/money";
import { addDrink, deleteDrink, moveDrink, toggleDrink } from "./actions";
import { MoveButtons } from "./move-buttons";

type Props = { searchParams: Promise<{ error?: string }> };

type Drink = {
  id: string;
  name: string;
  base_price: number;
  photo_url: string | null;
  is_available: boolean;
  option_groups: { count: number }[];
};

function AddDrinkForm({ currency }: { currency: Currency }) {
  return (
    <form action={addDrink} className="flex flex-col gap-3 rounded border p-4">
      <h2 className="text-lg font-semibold">Add a drink</h2>
      <input name="name" placeholder="Drink name, e.g. Brown sugar milk tea" required maxLength={60} className="rounded border p-2" />
      <input name="description" placeholder="Short description (optional)" maxLength={200} className="rounded border p-2" />
      <input
        name="price"
        required
        inputMode="decimal"
        placeholder={`Base price, ${priceHint(currency)}`}
        pattern={pricePattern(currency)}
        title={priceHint(currency)}
        className="rounded border p-2"
      />
      <p className="text-xs text-gray-600">Base price is for the smallest size. You add sizes, sugar and toppings on the next page.</p>
      <button className="rounded bg-black p-2 text-white">Add drink</button>
    </form>
  );
}

function DrinkRow({ drink, currency, isFirst, isLast }: { drink: Drink; currency: Currency; isFirst: boolean; isLast: boolean }) {
  const groupCount = drink.option_groups[0]?.count ?? 0;
  return (
    <li className="flex items-center justify-between gap-2 rounded border p-3">
      <div className="flex items-center gap-2">
        <MoveButtons action={moveDrink} id={drink.id} isFirst={isFirst} isLast={isLast} />
        {drink.photo_url ? (
          <Image src={drink.photo_url} alt="" width={96} height={96} unoptimized className="h-12 w-12 rounded object-cover" />
        ) : (
          <div className="h-12 w-12 rounded bg-gray-100" />
        )}
        <div>
          <Link
            href={`/dashboard/menu/${drink.id}`}
            className={drink.is_available ? "font-medium underline" : "font-medium text-gray-400 line-through"}
          >
            {drink.name}
          </Link>
          <p className="text-sm text-gray-600">
            {formatPrice(drink.base_price, currency)} · {groupCount} option {groupCount === 1 ? "group" : "groups"}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <form action={toggleDrink}>
          <input type="hidden" name="id" value={drink.id} />
          <input type="hidden" name="available" value={String(!drink.is_available)} />
          <button className="rounded border px-2 py-1 text-sm">{drink.is_available ? "Hide" : "Show"}</button>
        </form>
        <form action={deleteDrink}>
          <input type="hidden" name="id" value={drink.id} />
          <button className="rounded border px-2 py-1 text-sm text-red-600">Delete</button>
        </form>
      </div>
    </li>
  );
}

async function MenuContent({ searchParams }: Props) {
  // Reading the database must wait for a real request (not build time).
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, currency")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!shop) redirect("/dashboard");

  // option_groups(count) asks Supabase to count each drink's groups in the same query.
  const { data: drinks } = await supabase
    .from("menu_items")
    .select("id, name, base_price, photo_url, is_available, option_groups(count)")
    .eq("shop_id", shop.id)
    .order("sort_order")
    .order("id");

  const { error } = await searchParams;
  const currency = shop.currency as Currency;
  const list = (drinks ?? []) as Drink[];

  return (
    <>
      <p className="text-sm text-gray-600">{shop.name}</p>
      {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p> : null}
      <AddDrinkForm currency={currency} />
      {list.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {list.map((drink, index) => (
            <DrinkRow key={drink.id} drink={drink} currency={currency} isFirst={index === 0} isLast={index === list.length - 1} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">No drinks yet. Add your first one above.</p>
      )}
      <p className="text-xs text-gray-600">Tap a drink name to change it, add a photo and add its options. Hidden drinks are not shown to customers.</p>
    </>
  );
}

export default function MenuPage({ searchParams }: Props) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <Link href="/dashboard" className="text-sm underline">
        Back to dashboard
      </Link>
      <h1 className="text-2xl font-bold">Menu</h1>
      <Suspense fallback={<p>Loading...</p>}>
        <MenuContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
