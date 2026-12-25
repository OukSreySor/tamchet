import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, priceHint, pricePattern, toInputValue, type Currency } from "@/lib/money";
import { describePicks, isUuid, MAX_PICKS, PREVIEW_LAYERS } from "@/lib/menu";
import {
  addGroup,
  addOption,
  deleteGroup,
  deleteOption,
  moveGroup,
  moveOption,
  toggleOption,
  updateDrink,
  updateGroup,
  updateOption,
} from "../actions";
import { MoveButtons } from "../move-buttons";
import { PhotoUpload } from "./photo-upload";

// One drink's page: change its name and price, and set up its option groups
// (Size, Sugar, Ice, Toppings) and the options inside each group.

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

type Option = {
  id: string;
  name: string;
  extra_price: number;
  preview_layer: string | null;
  is_available: boolean;
  sort_order: number;
};

type Group = {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  sort_order: number;
  options: Option[];
};

type Drink = {
  id: string;
  name: string;
  description: string | null;
  base_price: number;
  photo_url: string | null;
  option_groups: Group[];
};

const input = "rounded border p-2";
const smallButton = "rounded border px-2 py-1 text-sm";

function bySortOrder<T extends { sort_order: number; id: string }>(a: T, b: T) {
  return a.sort_order - b.sort_order || a.id.localeCompare(b.id);
}

function PriceInput({ name, currency, defaultValue, label }: { name: string; currency: Currency; defaultValue?: string; label: string }) {
  return (
    <input
      name={name}
      required
      inputMode="decimal"
      defaultValue={defaultValue}
      placeholder={`${label}, ${priceHint(currency)}`}
      pattern={pricePattern(currency)}
      title={priceHint(currency)}
      className={input}
    />
  );
}

function LayerSelect({ defaultValue }: { defaultValue?: string | null }) {
  return (
    <select name="preview_layer" defaultValue={defaultValue ?? ""} className={input}>
      <option value="">Picture: no change</option>
      {PREVIEW_LAYERS.map((layer) => (
        <option key={layer.value} value={layer.value}>
          Picture: {layer.label}
        </option>
      ))}
    </select>
  );
}

// The two number boxes for how many options a customer picks in a group.
function PickInputs({ min, max }: { min: number; max: number }) {
  return (
    <div className="flex gap-2">
      <label className="flex flex-1 flex-col text-xs text-gray-600">
        Fewest picks
        <input name="min_select" type="number" min={0} max={MAX_PICKS} defaultValue={min} required className={input} />
      </label>
      <label className="flex flex-1 flex-col text-xs text-gray-600">
        Most picks
        <input name="max_select" type="number" min={1} max={MAX_PICKS} defaultValue={max} required className={input} />
      </label>
    </div>
  );
}

function DrinkForm({ drink, currency }: { drink: Drink; currency: Currency }) {
  return (
    <form action={updateDrink} className="flex flex-col gap-3 rounded border p-4">
      <h2 className="text-lg font-semibold">Drink</h2>
      <input type="hidden" name="id" value={drink.id} />
      <input name="name" defaultValue={drink.name} required maxLength={60} className={input} />
      <input name="description" defaultValue={drink.description ?? ""} placeholder="Short description (optional)" maxLength={200} className={input} />
      <PriceInput name="price" currency={currency} label="Base price" defaultValue={toInputValue(drink.base_price, currency)} />
      <button className="rounded bg-black p-2 text-white">Save drink</button>
    </form>
  );
}

function OptionRow({ option, currency, isFirst, isLast }: { option: Option; currency: Currency; isFirst: boolean; isLast: boolean }) {
  const layer = PREVIEW_LAYERS.find((l) => l.value === option.preview_layer);
  return (
    <li className="rounded border p-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoveButtons action={moveOption} id={option.id} isFirst={isFirst} isLast={isLast} />
          <div>
            <p className={option.is_available ? "text-sm font-medium" : "text-sm font-medium text-gray-400 line-through"}>{option.name}</p>
            <p className="text-xs text-gray-600">
              +{formatPrice(option.extra_price, currency)}
              {layer ? ` · changes ${layer.label.toLowerCase()}` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-1">
          <form action={toggleOption}>
            <input type="hidden" name="id" value={option.id} />
            <input type="hidden" name="available" value={String(!option.is_available)} />
            <button className={smallButton}>{option.is_available ? "Sold out" : "Back on"}</button>
          </form>
          <form action={deleteOption}>
            <input type="hidden" name="id" value={option.id} />
            <button className={`${smallButton} text-red-600`}>Delete</button>
          </form>
        </div>
      </div>
      {/* <details> opens and closes without any JavaScript. */}
      <details className="mt-1">
        <summary className="cursor-pointer text-xs underline">Edit</summary>
        <form action={updateOption} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={option.id} />
          <input name="name" defaultValue={option.name} required maxLength={40} className={input} />
          <PriceInput name="extra_price" currency={currency} label="Extra price" defaultValue={toInputValue(option.extra_price, currency)} />
          <LayerSelect defaultValue={option.preview_layer} />
          <button className="rounded bg-black p-2 text-sm text-white">Save option</button>
        </form>
      </details>
    </li>
  );
}

function GroupCard({ group, currency, isFirst, isLast }: { group: Group; currency: Currency; isFirst: boolean; isLast: boolean }) {
  const options = [...group.options].sort(bySortOrder);
  const available = options.filter((o) => o.is_available).length;

  return (
    <section className="flex flex-col gap-3 rounded border p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoveButtons action={moveGroup} id={group.id} isFirst={isFirst} isLast={isLast} />
          <div>
            <h3 className="font-semibold">{group.name}</h3>
            <p className="text-xs text-gray-600">{describePicks(group.min_select, group.max_select)}</p>
          </div>
        </div>
        <form action={deleteGroup}>
          <input type="hidden" name="id" value={group.id} />
          <button className={`${smallButton} text-red-600`}>Delete group</button>
        </form>
      </div>

      {available < group.min_select ? (
        <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">
          Customers must pick {group.min_select} here, but only {available} {available === 1 ? "option is" : "options are"} available.
          Add more options, or customers can&apos;t order this drink.
        </p>
      ) : null}

      <details>
        <summary className="cursor-pointer text-xs underline">Edit group</summary>
        <form action={updateGroup} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={group.id} />
          <input name="name" defaultValue={group.name} required maxLength={40} className={input} />
          <PickInputs min={group.min_select} max={group.max_select} />
          <button className="rounded bg-black p-2 text-sm text-white">Save group</button>
        </form>
      </details>

      {options.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {options.map((option, index) => (
            <OptionRow key={option.id} option={option} currency={currency} isFirst={index === 0} isLast={index === options.length - 1} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">No options yet.</p>
      )}

      <form action={addOption} className="flex flex-col gap-2 border-t pt-3">
        <p className="text-sm font-medium">Add an option</p>
        <input type="hidden" name="option_group_id" value={group.id} />
        <input name="name" placeholder="e.g. Large, 50% sugar, Pearls" required maxLength={40} className={input} />
        <PriceInput name="extra_price" currency={currency} label="Extra price" defaultValue={toInputValue(0, currency)} />
        <LayerSelect />
        <button className="rounded border p-2 text-sm">Add option</button>
      </form>
    </section>
  );
}

function AddGroupForm({ drinkId }: { drinkId: string }) {
  return (
    <form action={addGroup} className="flex flex-col gap-3 rounded border border-dashed p-4">
      <h2 className="text-lg font-semibold">Add an option group</h2>
      <p className="text-xs text-gray-600">
        For example Size (fewest 1, most 1), Sugar (1, 1), Ice (1, 1) or Toppings (fewest 0, most 3).
      </p>
      <input type="hidden" name="menu_item_id" value={drinkId} />
      <input name="name" placeholder="Group name, e.g. Size" required maxLength={40} className={input} />
      <PickInputs min={1} max={1} />
      <button className="rounded bg-black p-2 text-white">Add group</button>
    </form>
  );
}

async function DrinkContent({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase
    .from("shops")
    .select("id, currency")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!shop) redirect("/dashboard");

  // One query gets the drink, its groups and each group's options.
  const { data } = await supabase
    .from("menu_items")
    .select(
      "id, name, description, base_price, photo_url, option_groups(id, name, min_select, max_select, sort_order, options(id, name, extra_price, preview_layer, is_available, sort_order))",
    )
    .eq("id", id)
    .eq("shop_id", shop.id)
    .maybeSingle();
  if (!data) notFound();

  const drink = data as Drink;
  const currency = shop.currency as Currency;
  const groups = [...drink.option_groups].sort(bySortOrder);
  const { error } = await searchParams;

  return (
    <>
      {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p> : null}
      <DrinkForm drink={drink} currency={currency} />
      <PhotoUpload shopId={shop.id} drinkId={drink.id} drinkName={drink.name} photoUrl={drink.photo_url} />
      {groups.map((group, index) => (
        <GroupCard key={group.id} group={group} currency={currency} isFirst={index === 0} isLast={index === groups.length - 1} />
      ))}
      <AddGroupForm drinkId={drink.id} />
    </>
  );
}

export default function DrinkPage(props: Props) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <Link href="/dashboard/menu" className="text-sm underline">
        Back to menu
      </Link>
      <Suspense fallback={<p>Loading...</p>}>
        <DrinkContent {...props} />
      </Suspense>
    </main>
  );
}
