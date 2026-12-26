"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { OwnerError } from "@/i18n/owner";
import { createClient } from "@/lib/supabase/server";
import { PHOTO_BUCKET, photoPathFromUrl } from "@/lib/photos";

// A shop link like /s/cha-tea: lowercase letters, numbers and hyphens, 3 to 30 long.
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Sends the owner back with an error word from the translation files (owner-en.json "errors").
function backWithError(key: OwnerError): never {
  redirect("/dashboard?error=" + key);
}

// A database error the owner can't fix: keep the details in the server log, show the general message.
function databaseError(error: { message: string }): never {
  console.error(error.message);
  backWithError("generic");
}

export async function createShop(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const currency = String(formData.get("currency") ?? "USD");

  // Check on the server too: the browser's checks can be skipped.
  if (name.length < 2 || name.length > 60) backWithError("shopName");
  if (slug.length < 3 || slug.length > 30 || !SLUG_PATTERN.test(slug)) {
    backWithError("shopLink");
  }
  if (currency !== "USD" && currency !== "KHR") backWithError("currency");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // v1: one shop per owner.
  const { data: existing } = await supabase
    .from("shops")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (existing) redirect("/dashboard");

  const { error } = await supabase
    .from("shops")
    .insert({ owner_id: user.id, name, slug, currency });

  if (error) {
    // 23505 = Postgres "unique value already used", here: the slug.
    if (error.code === "23505") backWithError("linkTaken");
    databaseError(error);
  }

  redirect("/dashboard");
}

// Opens or closes the shop for new orders. The form says which one, so a tap on an old
// screen can't flip it the wrong way.
export async function setShopOpen(formData: FormData) {
  const open = formData.get("open");
  if (open !== "true" && open !== "false") backWithError("generic");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("shops")
    .update({ is_open: open === "true" })
    .eq("owner_id", user.id)
    .select("id");
  if (error) databaseError(error);
  if (data.length === 0) backWithError("createShopFirst");

  redirect(formData.get("from") === "/dashboard/orders" ? "/dashboard/orders" : "/dashboard");
}

// A colour like #8b5e3c (what the browser's colour picker sends).
const COLOUR_PATTERN = /^#[0-9a-f]{6}$/;

export async function updateShopColour(formData: FormData) {
  const colour = String(formData.get("brand_color") ?? "").trim().toLowerCase();
  if (!COLOUR_PATTERN.test(colour)) backWithError("colour");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Only the owner's own shop changes (the database rules check this too).
  const { error } = await supabase.from("shops").update({ brand_color: colour }).eq("owner_id", user.id);
  if (error) databaseError(error);

  redirect("/dashboard");
}

// How long a ready order waits before it counts as not collected (issue #15).
export async function updateHoldMinutes(formData: FormData) {
  const minutes = Number(formData.get("hold_minutes"));
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) backWithError("holdMinutes");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("shops").update({ hold_minutes: minutes }).eq("owner_id", user.id);
  if (error) databaseError(error);

  redirect("/dashboard");
}

// Rough minutes to make one drink, for the customer's wait time (issue #17).
export async function updateMinutesPerDrink(formData: FormData) {
  const minutes = Number(formData.get("avg_minutes_per_item"));
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) backWithError("minutesPerDrink");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("shops").update({ avg_minutes_per_item: minutes }).eq("owner_id", user.id);
  if (error) databaseError(error);

  redirect("/dashboard");
}

// ---------- KHQR code (the shop's own payment QR) ----------

type Result = { error?: OwnerError };

async function getMyShopForKhqr() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: shop } = await supabase.from("shops").select("id, khqr_url").eq("owner_id", user.id).maybeSingle();
  if (!shop) redirect("/dashboard");
  return { supabase, shop };
}

async function deleteOldKhqr(supabase: Awaited<ReturnType<typeof createClient>>, url: string | null) {
  const path = url ? photoPathFromUrl(url) : null;
  if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
}

// The browser uploads the picture first, then tells the server where it put it.
export async function setShopKhqr(path: string): Promise<Result> {
  const { supabase, shop } = await getMyShopForKhqr();
  // The file must be in this shop's folder and named like khqr-1735100000000.png.
  const expected = new RegExp(`^${shop.id}/khqr-\\d+\\.png$`);
  if (!expected.test(path)) return { error: "generic" };

  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
  const { error } = await supabase.from("shops").update({ khqr_url: data.publicUrl }).eq("id", shop.id);
  if (error) {
    console.error(error.message);
    return { error: "generic" };
  }

  await deleteOldKhqr(supabase, shop.khqr_url);
  revalidatePath("/dashboard");
  return {};
}

export async function removeShopKhqr(): Promise<Result> {
  const { supabase, shop } = await getMyShopForKhqr();
  const { error } = await supabase.from("shops").update({ khqr_url: null }).eq("id", shop.id);
  if (error) {
    console.error(error.message);
    return { error: "generic" };
  }

  await deleteOldKhqr(supabase, shop.khqr_url);
  revalidatePath("/dashboard");
  return {};
}
