import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, pricePattern, toInputValue, type Currency } from "@/lib/money";
import { describePicks, isUuid, MAX_PICKS, PREVIEW_LAYERS, priceHint, type PreviewLayer } from "@/lib/menu";
import { t } from "@/i18n";
import { errorText, getOwnerWords, type OwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { OwnerLangToggle } from "../../../lang/owner-lang-toggle";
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

function moveLabels(words: OwnerWords) {
  return { up: words.common.moveUp, down: words.common.moveDown };
}

function bySortOrder<T extends { sort_order: number; id: string }>(a: T, b: T) {
  return a.sort_order - b.sort_order || a.id.localeCompare(b.id);
}

type PriceInputProps = { name: string; currency: Currency; defaultValue?: string; label: string; words: OwnerWords };

function PriceInput({ name, currency, defaultValue, label, words }: PriceInputProps) {
  return (
    <input
      name={name}
      required
      inputMode="decimal"
      defaultValue={defaultValue}
      placeholder={`${label}, ${priceHint(currency, words)}`}
      pattern={pricePattern(currency)}
      title={priceHint(currency, words)}
      className={input}
    />
  );
}

function LayerSelect({ defaultValue, words }: { defaultValue?: string | null; words: OwnerWords }) {
  return (
    <select name="preview_layer" defaultValue={defaultValue ?? ""} className={input}>
      <option value="">{words.drink.pictureNone}</option>
      {PREVIEW_LAYERS.map((layer) => (
        <option key={layer} value={layer}>
          {t(words.drink.picture, { layer: words.layers[layer] })}
        </option>
      ))}
    </select>
  );
}

// The two number boxes for how many options a customer picks in a group.
function PickInputs({ min, max, words }: { min: number; max: number; words: OwnerWords }) {
  return (
    <div className="flex gap-2">
      <label className="flex flex-1 flex-col text-xs text-gray-600">
        {words.drink.fewest}
        <input name="min_select" type="number" min={0} max={MAX_PICKS} defaultValue={min} required className={input} />
      </label>
      <label className="flex flex-1 flex-col text-xs text-gray-600">
        {words.drink.most}
        <input name="max_select" type="number" min={1} max={MAX_PICKS} defaultValue={max} required className={input} />
      </label>
    </div>
  );
}

function DrinkForm({ drink, currency, words }: { drink: Drink; currency: Currency; words: OwnerWords }) {
  return (
    <form action={updateDrink} className="flex flex-col gap-3 rounded border p-4">
      <h2 className="text-lg font-semibold">{words.drink.title}</h2>
      <input type="hidden" name="id" value={drink.id} />
      <input name="name" defaultValue={drink.name} required maxLength={60} className={input} />
      <input name="description" defaultValue={drink.description ?? ""} placeholder={words.menu.descriptionPlaceholder} maxLength={200} className={input} />
      <PriceInput name="price" currency={currency} label={words.menu.basePrice} defaultValue={toInputValue(drink.base_price, currency)} words={words} />
      <button className="rounded bg-black p-2 text-white">{words.drink.save}</button>
    </form>
  );
}

type RowProps<T> = { currency: Currency; isFirst: boolean; isLast: boolean; words: OwnerWords } & T;

function OptionRow({ option, currency, isFirst, isLast, words }: RowProps<{ option: Option }>) {
  const layer = (PREVIEW_LAYERS as readonly string[]).includes(option.preview_layer ?? "")
    ? words.layers[option.preview_layer as PreviewLayer]
    : null;
  return (
    <li className="rounded border p-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoveButtons action={moveOption} id={option.id} isFirst={isFirst} isLast={isLast} labels={moveLabels(words)} />
          <div>
            <p className={option.is_available ? "text-sm font-medium" : "text-sm font-medium text-gray-400 line-through"}>{option.name}</p>
            <p className="text-xs text-gray-600">
              +{formatPrice(option.extra_price, currency)}
              {layer ? ` · ${t(words.drink.changes, { layer })}` : ""}
            </p>
          </div>
        </div>
        <div className="flex gap-1">
          <form action={toggleOption}>
            <input type="hidden" name="id" value={option.id} />
            <input type="hidden" name="available" value={String(!option.is_available)} />
            <button className={smallButton}>{option.is_available ? words.drink.soldOut : words.drink.backOn}</button>
          </form>
          <form action={deleteOption}>
            <input type="hidden" name="id" value={option.id} />
            <button className={`${smallButton} text-red-600`}>{words.common.delete}</button>
          </form>
        </div>
      </div>
      {/* <details> opens and closes without any JavaScript. */}
      <details className="mt-1">
        <summary className="cursor-pointer text-xs underline">{words.drink.edit}</summary>
        <form action={updateOption} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={option.id} />
          <input name="name" defaultValue={option.name} required maxLength={40} className={input} />
          <PriceInput
            name="extra_price"
            currency={currency}
            label={words.drink.extraPrice}
            defaultValue={toInputValue(option.extra_price, currency)}
            words={words}
          />
          <LayerSelect defaultValue={option.preview_layer} words={words} />
          <button className="rounded bg-black p-2 text-sm text-white">{words.drink.saveOption}</button>
        </form>
      </details>
    </li>
  );
}

function GroupCard({ group, currency, isFirst, isLast, words }: RowProps<{ group: Group }>) {
  const options = [...group.options].sort(bySortOrder);
  const available = options.filter((o) => o.is_available).length;

  return (
    <section className="flex flex-col gap-3 rounded border p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoveButtons action={moveGroup} id={group.id} isFirst={isFirst} isLast={isLast} labels={moveLabels(words)} />
          <div>
            <h3 className="font-semibold">{group.name}</h3>
            <p className="text-xs text-gray-600">{describePicks(group.min_select, group.max_select, words)}</p>
          </div>
        </div>
        <form action={deleteGroup}>
          <input type="hidden" name="id" value={group.id} />
          <button className={`${smallButton} text-red-600`}>{words.drink.deleteGroup}</button>
        </form>
      </div>

      {available < group.min_select ? (
        <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">
          {t(words.drink.tooFewOptions, { min: String(group.min_select), available: String(available) })}
        </p>
      ) : null}

      <details>
        <summary className="cursor-pointer text-xs underline">{words.drink.editGroup}</summary>
        <form action={updateGroup} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={group.id} />
          <input name="name" defaultValue={group.name} required maxLength={40} className={input} />
          <PickInputs min={group.min_select} max={group.max_select} words={words} />
          <button className="rounded bg-black p-2 text-sm text-white">{words.drink.saveGroup}</button>
        </form>
      </details>

      {options.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {options.map((option, index) => (
            <OptionRow
              key={option.id}
              option={option}
              currency={currency}
              isFirst={index === 0}
              isLast={index === options.length - 1}
              words={words}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">{words.drink.noOptions}</p>
      )}

      <form action={addOption} className="flex flex-col gap-2 border-t pt-3">
        <p className="text-sm font-medium">{words.drink.addOption}</p>
        <input type="hidden" name="option_group_id" value={group.id} />
        <input name="name" placeholder={words.drink.optionPlaceholder} required maxLength={40} className={input} />
        <PriceInput name="extra_price" currency={currency} label={words.drink.extraPrice} defaultValue={toInputValue(0, currency)} words={words} />
        <LayerSelect words={words} />
        <button className="rounded border p-2 text-sm">{words.drink.addOptionButton}</button>
      </form>
    </section>
  );
}

function AddGroupForm({ drinkId, words }: { drinkId: string; words: OwnerWords }) {
  return (
    <form action={addGroup} className="flex flex-col gap-3 rounded border border-dashed p-4">
      <h2 className="text-lg font-semibold">{words.drink.addGroupTitle}</h2>
      <p className="text-xs text-gray-600">{words.drink.addGroupHelp}</p>
      <input type="hidden" name="menu_item_id" value={drinkId} />
      <input name="name" placeholder={words.drink.groupPlaceholder} required maxLength={40} className={input} />
      <PickInputs min={1} max={1} words={words} />
      <button className="rounded bg-black p-2 text-white">{words.drink.addGroupButton}</button>
    </form>
  );
}

async function DrinkContent({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);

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
  const error = errorText(words, (await searchParams).error);

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard/menu" className="text-sm underline">
          {words.common.backToMenu}
        </Link>
        <OwnerLangToggle lang={lang} from={`/dashboard/menu/${drink.id}`} />
      </div>
      {error ? <p className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p> : null}
      <DrinkForm drink={drink} currency={currency} words={words} />
      <PhotoUpload shopId={shop.id} drinkId={drink.id} drinkName={drink.name} photoUrl={drink.photo_url} words={words} />
      {groups.map((group, index) => (
        <GroupCard
          key={group.id}
          group={group}
          currency={currency}
          isFirst={index === 0}
          isLast={index === groups.length - 1}
          words={words}
        />
      ))}
      <AddGroupForm drinkId={drink.id} words={words} />
    </div>
  );
}

export default function DrinkPage(props: Props) {
  return (
    <main className="mx-auto max-w-md p-6">
      <Suspense fallback={<p className="text-gray-500">…</p>}>
        <DrinkContent {...props} />
      </Suspense>
    </main>
  );
}
