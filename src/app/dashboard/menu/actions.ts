"use server";

// Server actions for the menu manager. Each one runs on the server when a form is sent.
// The browser's checks (required, pattern...) can be skipped, so every rule is checked
// again here. Row-level security in Supabase is the last guard: an owner can only
// change rows of their own shop.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toSmallestUnit, type Currency } from "@/lib/money";
import type { OwnerError } from "@/i18n/owner";
import { checkPickLimits, isPreviewLayer, isUuid } from "@/lib/menu";
import { PHOTO_BUCKET, photoPathFromUrl } from "@/lib/photos";

const MENU = "/dashboard/menu";
type Table = "menu_items" | "option_groups" | "options";

// ---------- helpers ----------

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

// Sends the owner back to the page with an error word from the translation files
// (owner-en.json "errors"), shown in red.
function backWithError(path: string, key: OwnerError): never {
  redirect(path + "?error=" + key);
}

// A database error the owner can't fix: keep the details in the server log, show the general message.
function databaseError(path: string, error: { message: string }): never {
  console.error(error.message);
  backWithError(path, "generic");
}

// Reloads the page so it shows the new data.
function done(path: string): never {
  revalidatePath(path);
  redirect(path);
}

function drinkPage(id: string) {
  return `${MENU}/${id}`;
}

// Finds the logged-in owner's shop.
async function getMyShop() {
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

  return { supabase, shop: shop as { id: string; currency: Currency } };
}

type Supabase = Awaited<ReturnType<typeof getMyShop>>["supabase"];

// Reads an id from the form and checks it looks like a real id.
function idFrom(formData: FormData, key: string, path: string): string {
  const id = text(formData, key);
  if (!isUuid(id)) backWithError(path, "reload");
  return id;
}

// Name rules shared by drinks (1 to 60 characters), groups and options (1 to 40).
function checkName(name: string, key: "drinkName" | "groupName" | "optionName", path: string) {
  const max = key === "drinkName" ? 60 : 40;
  if (name.length < 1 || name.length > max) backWithError(path, key);
}

function readPrice(formData: FormData, key: string, currency: Currency, path: string): number {
  const price = toSmallestUnit(text(formData, key), currency);
  if (price === null) backWithError(path, currency === "USD" ? "priceUsd" : "priceKhr");
  return price;
}

// Next position at the end of a list, so new things go to the bottom.
async function nextSortOrder(supabase: Supabase, table: Table, column: string, value: string) {
  const { data } = await supabase
    .from(table)
    .select("sort_order")
    .eq(column, value)
    .order("sort_order", { ascending: false })
    .limit(1);
  return data && data.length > 0 ? data[0].sort_order + 1 : 0;
}

// Moves one row up or down inside its list (drinks of a shop, groups of a drink,
// options of a group). It numbers the whole list again 0, 1, 2... so the order
// stays clean even if two rows had the same number before.
async function move(
  supabase: Supabase,
  table: Table,
  shopId: string,
  parentColumn: string,
  parentId: string,
  id: string,
  direction: string,
  path: string,
) {
  const { data: rows, error } = await supabase
    .from(table)
    .select("id, sort_order")
    .eq("shop_id", shopId)
    .eq(parentColumn, parentId)
    .order("sort_order")
    .order("id");
  if (error) databaseError(path, error);

  const ids = (rows ?? []).map((row) => row.id as string);
  const from = ids.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= ids.length) done(path); // already at the top or bottom
  [ids[from], ids[to]] = [ids[to], ids[from]];

  // Only save the rows whose number changed.
  for (const [index, rowId] of ids.entries()) {
    const old = rows!.find((row) => row.id === rowId)!;
    if (old.sort_order === index) continue;
    const { error: updateError } = await supabase
      .from(table)
      .update({ sort_order: index })
      .eq("id", rowId)
      .eq("shop_id", shopId);
    if (updateError) databaseError(path, updateError);
  }
  done(path);
}

// Makes sure a drink belongs to this shop before we add a group to it.
async function checkDrinkIsMine(supabase: Supabase, shopId: string, drinkId: string) {
  const { data } = await supabase
    .from("menu_items")
    .select("id")
    .eq("id", drinkId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data) backWithError(MENU, "drinkNotFound");
}

// Finds a group of this shop, so we know which drink page to go back to.
async function getMyGroup(supabase: Supabase, shopId: string, groupId: string, path: string) {
  const { data } = await supabase
    .from("option_groups")
    .select("id, menu_item_id")
    .eq("id", groupId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data) backWithError(path, "groupNotFound");
  return data as { id: string; menu_item_id: string };
}

// ---------- drinks ----------

export async function addDrink(formData: FormData) {
  const name = text(formData, "name");
  const description = text(formData, "description");
  checkName(name, "drinkName", MENU);
  if (description.length > 200) backWithError(MENU, "description");

  const { supabase, shop } = await getMyShop();
  const basePrice = readPrice(formData, "price", shop.currency, MENU);

  const { data, error } = await supabase
    .from("menu_items")
    .insert({
      shop_id: shop.id,
      name,
      description: description || null,
      base_price: basePrice,
      mode: "order",
      sort_order: await nextSortOrder(supabase, "menu_items", "shop_id", shop.id),
    })
    .select("id")
    .single();
  if (error) databaseError(MENU, error);

  // Go straight to the new drink, where the owner adds size, sugar, toppings...
  revalidatePath(MENU);
  done(drinkPage(data.id));
}

export async function updateDrink(formData: FormData) {
  const id = idFrom(formData, "id", MENU);
  const path = drinkPage(id);
  const name = text(formData, "name");
  const description = text(formData, "description");
  checkName(name, "drinkName", path);
  if (description.length > 200) backWithError(path, "description");

  const { supabase, shop } = await getMyShop();
  const basePrice = readPrice(formData, "price", shop.currency, path);

  const { error } = await supabase
    .from("menu_items")
    .update({ name, description: description || null, base_price: basePrice })
    .eq("id", id)
    .eq("shop_id", shop.id);
  if (error) databaseError(path, error);
  done(path);
}

export async function toggleDrink(formData: FormData) {
  const id = idFrom(formData, "id", MENU);
  const makeAvailable = formData.get("available") === "true";
  const { supabase, shop } = await getMyShop();

  const { error } = await supabase
    .from("menu_items")
    .update({ is_available: makeAvailable })
    .eq("id", id)
    .eq("shop_id", shop.id);
  if (error) databaseError(MENU, error);
  done(MENU);
}

export async function deleteDrink(formData: FormData) {
  const id = idFrom(formData, "id", MENU);
  const { supabase, shop } = await getMyShop();

  const { data: drink } = await supabase
    .from("menu_items")
    .select("photo_url")
    .eq("id", id)
    .eq("shop_id", shop.id)
    .maybeSingle();

  // Its option groups and options are deleted too (on delete cascade).
  // Old orders keep working: they saved a copy of the name and price.
  const { error } = await supabase.from("menu_items").delete().eq("id", id).eq("shop_id", shop.id);
  if (error) databaseError(MENU, error);

  // Delete its photo file too, so it doesn't use storage space.
  await deletePhotoFile(supabase, drink?.photo_url ?? null);
  done(MENU);
}

export async function moveDrink(formData: FormData) {
  const id = idFrom(formData, "id", MENU);
  const { supabase, shop } = await getMyShop();
  await move(supabase, "menu_items", shop.id, "shop_id", shop.id, id, text(formData, "direction"), MENU);
}

// ---------- option groups (Size, Sugar, Ice, Toppings...) ----------

function readPickLimits(formData: FormData, path: string) {
  const min = Number(text(formData, "min_select"));
  const max = Number(text(formData, "max_select"));
  const problem = checkPickLimits(min, max);
  if (problem) backWithError(path, problem);
  return { min_select: min, max_select: max };
}

export async function addGroup(formData: FormData) {
  const drinkId = idFrom(formData, "menu_item_id", MENU);
  const path = drinkPage(drinkId);
  const name = text(formData, "name");
  checkName(name, "groupName", path);
  const limits = readPickLimits(formData, path);

  const { supabase, shop } = await getMyShop();
  await checkDrinkIsMine(supabase, shop.id, drinkId);

  const { error } = await supabase.from("option_groups").insert({
    shop_id: shop.id,
    menu_item_id: drinkId,
    name,
    ...limits,
    sort_order: await nextSortOrder(supabase, "option_groups", "menu_item_id", drinkId),
  });
  if (error) databaseError(path, error);
  done(path);
}

export async function updateGroup(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const group = await getMyGroup(supabase, shop.id, idFrom(formData, "id", MENU), MENU);
  const path = drinkPage(group.menu_item_id);
  const name = text(formData, "name");
  checkName(name, "groupName", path);
  const limits = readPickLimits(formData, path);

  const { error } = await supabase
    .from("option_groups")
    .update({ name, ...limits })
    .eq("id", group.id)
    .eq("shop_id", shop.id);
  if (error) databaseError(path, error);
  done(path);
}

export async function deleteGroup(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const group = await getMyGroup(supabase, shop.id, idFrom(formData, "id", MENU), MENU);
  const path = drinkPage(group.menu_item_id);

  // Its options are deleted too (on delete cascade).
  const { error } = await supabase.from("option_groups").delete().eq("id", group.id).eq("shop_id", shop.id);
  if (error) databaseError(path, error);
  done(path);
}

export async function moveGroup(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const group = await getMyGroup(supabase, shop.id, idFrom(formData, "id", MENU), MENU);
  await move(
    supabase,
    "option_groups",
    shop.id,
    "menu_item_id",
    group.menu_item_id,
    group.id,
    text(formData, "direction"),
    drinkPage(group.menu_item_id),
  );
}

// ---------- options (Large, 50% sugar, Pearls...) ----------

function readLayer(formData: FormData, path: string): string | null {
  const layer = text(formData, "preview_layer");
  if (layer === "") return null; // this option doesn't change the picture (for example sugar)
  if (!isPreviewLayer(layer)) backWithError(path, "layer");
  return layer;
}

// Finds an option of this shop, with the drink it belongs to.
async function getMyOption(supabase: Supabase, shopId: string, optionId: string) {
  const { data } = await supabase
    .from("options")
    .select("id, option_group_id, option_groups(menu_item_id)")
    .eq("id", optionId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data) backWithError(MENU, "optionNotFound");
  const group = data.option_groups as unknown as { menu_item_id: string } | null;
  return { id: data.id as string, groupId: data.option_group_id as string, path: drinkPage(group?.menu_item_id ?? "") };
}

export async function addOption(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  // The group must be ours. Without this check, an owner could attach an option
  // to another shop's group by changing the hidden id in the form.
  const group = await getMyGroup(supabase, shop.id, idFrom(formData, "option_group_id", MENU), MENU);
  const path = drinkPage(group.menu_item_id);

  const name = text(formData, "name");
  checkName(name, "optionName", path);
  const extraPrice = readPrice(formData, "extra_price", shop.currency, path);
  const layer = readLayer(formData, path);

  const { error } = await supabase.from("options").insert({
    shop_id: shop.id,
    option_group_id: group.id,
    name,
    extra_price: extraPrice,
    preview_layer: layer,
    sort_order: await nextSortOrder(supabase, "options", "option_group_id", group.id),
  });
  if (error) databaseError(path, error);
  done(path);
}

export async function updateOption(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const option = await getMyOption(supabase, shop.id, idFrom(formData, "id", MENU));
  const name = text(formData, "name");
  checkName(name, "optionName", option.path);
  const extraPrice = readPrice(formData, "extra_price", shop.currency, option.path);
  const layer = readLayer(formData, option.path);

  const { error } = await supabase
    .from("options")
    .update({ name, extra_price: extraPrice, preview_layer: layer })
    .eq("id", option.id)
    .eq("shop_id", shop.id);
  if (error) databaseError(option.path, error);
  done(option.path);
}

// "Sold out for today": hide one option, like when pearls run out.
export async function toggleOption(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const option = await getMyOption(supabase, shop.id, idFrom(formData, "id", MENU));
  const { error } = await supabase
    .from("options")
    .update({ is_available: formData.get("available") === "true" })
    .eq("id", option.id)
    .eq("shop_id", shop.id);
  if (error) databaseError(option.path, error);
  done(option.path);
}

export async function deleteOption(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const option = await getMyOption(supabase, shop.id, idFrom(formData, "id", MENU));
  const { error } = await supabase.from("options").delete().eq("id", option.id).eq("shop_id", shop.id);
  if (error) databaseError(option.path, error);
  done(option.path);
}

export async function moveOption(formData: FormData) {
  const { supabase, shop } = await getMyShop();
  const option = await getMyOption(supabase, shop.id, idFrom(formData, "id", MENU));
  await move(
    supabase,
    "options",
    shop.id,
    "option_group_id",
    option.groupId,
    option.id,
    text(formData, "direction"),
    option.path,
  );
}

// ---------- drink photos ----------
// The browser uploads the photo file to Supabase Storage itself (see photo-upload.tsx),
// then calls these to save or clear the link on the drink.

type Result = { error?: OwnerError };

async function deletePhotoFile(supabase: Supabase, url: string | null) {
  const path = url ? photoPathFromUrl(url) : null;
  if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
}

async function getMyDrinkPhoto(supabase: Supabase, shopId: string, drinkId: string) {
  if (!isUuid(drinkId)) return null;
  const { data } = await supabase
    .from("menu_items")
    .select("id, photo_url")
    .eq("id", drinkId)
    .eq("shop_id", shopId)
    .maybeSingle();
  return data as { id: string; photo_url: string | null } | null;
}

export async function setDrinkPhoto(drinkId: string, path: string): Promise<Result> {
  const { supabase, shop } = await getMyShop();
  const drink = await getMyDrinkPhoto(supabase, shop.id, drinkId);
  if (!drink) return { error: "drinkNotFound" };

  // The file must be in this shop's folder and named after this drink.
  const expected = new RegExp(`^${shop.id}/${drinkId}-\\d+\\.jpg$`);
  if (!expected.test(path)) return { error: "generic" };

  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
  const { error } = await supabase
    .from("menu_items")
    .update({ photo_url: data.publicUrl })
    .eq("id", drink.id)
    .eq("shop_id", shop.id);
  if (error) {
    console.error(error.message);
    return { error: "generic" };
  }

  await deletePhotoFile(supabase, drink.photo_url); // the old photo, if there was one
  revalidatePath(MENU);
  revalidatePath(drinkPage(drink.id));
  return {};
}

export async function removeDrinkPhoto(drinkId: string): Promise<Result> {
  const { supabase, shop } = await getMyShop();
  const drink = await getMyDrinkPhoto(supabase, shop.id, drinkId);
  if (!drink) return { error: "drinkNotFound" };

  const { error } = await supabase
    .from("menu_items")
    .update({ photo_url: null })
    .eq("id", drink.id)
    .eq("shop_id", shop.id);
  if (error) {
    console.error(error.message);
    return { error: "generic" };
  }

  await deletePhotoFile(supabase, drink.photo_url);
  revalidatePath(MENU);
  revalidatePath(drinkPage(drink.id));
  return {};
}
