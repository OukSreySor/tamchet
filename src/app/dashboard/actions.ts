"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// A shop link like /s/cha-tea: lowercase letters, numbers and hyphens, 3 to 30 long.
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function backWithError(message: string): never {
  redirect("/dashboard?error=" + encodeURIComponent(message));
}

export async function createShop(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const currency = String(formData.get("currency") ?? "USD");

  // Check on the server too: the browser's checks can be skipped.
  if (name.length < 2 || name.length > 60) backWithError("Shop name must be 2 to 60 characters.");
  if (slug.length < 3 || slug.length > 30 || !SLUG_PATTERN.test(slug)) {
    backWithError("Shop link can use a-z, 0-9 and hyphens, 3 to 30 characters.");
  }
  if (currency !== "USD" && currency !== "KHR") backWithError("Pick USD or KHR.");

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
    if (error.code === "23505") backWithError("That shop link is taken. Try another.");
    backWithError(error.message);
  }

  redirect("/dashboard");
}

// A colour like #8b5e3c (what the browser's colour picker sends).
const COLOUR_PATTERN = /^#[0-9a-f]{6}$/;

export async function updateShopColour(formData: FormData) {
  const colour = String(formData.get("brand_color") ?? "").trim().toLowerCase();
  if (!COLOUR_PATTERN.test(colour)) backWithError("Pick a colour.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Only the owner's own shop changes (the database rules check this too).
  const { error } = await supabase.from("shops").update({ brand_color: colour }).eq("owner_id", user.id);
  if (error) backWithError(error.message);

  redirect("/dashboard");
}
