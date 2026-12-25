"use server";

// Server actions for tables. Row-level security makes sure an owner only changes their own shop's tables.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/menu";
import { parseTableLabels, tableSortOrder } from "@/lib/tables";

const TABLES = "/dashboard/tables";

async function getMyShopId() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: shop } = await supabase.from("shops").select("id").eq("owner_id", user.id).maybeSingle();
  if (!shop) redirect("/dashboard");
  return { supabase, shopId: shop.id as string };
}

function finish(error?: { message: string } | null): never {
  if (error) {
    console.error(error.message);
    redirect(TABLES + "?error=generic");
  }
  revalidatePath(TABLES);
  redirect(TABLES);
}

// Adds one table or a range like 1-10. Tables that already exist are skipped.
export async function addTables(formData: FormData) {
  const parsed = parseTableLabels(String(formData.get("labels") ?? ""));
  if ("error" in parsed) redirect(TABLES + "?error=" + parsed.error);
  const { supabase, shopId } = await getMyShopId();
  const rows = parsed.labels.map((label) => ({ shop_id: shopId, label, sort_order: tableSortOrder(label) }));
  const { error } = await supabase
    .from("dining_tables")
    .upsert(rows, { onConflict: "shop_id,label", ignoreDuplicates: true });
  finish(error);
}

// Old orders keep their items; their table link is just cleared.
export async function deleteTable(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) redirect(TABLES + "?error=reload");
  const { supabase, shopId } = await getMyShopId();
  const { error } = await supabase.from("dining_tables").delete().eq("id", id).eq("shop_id", shopId);
  finish(error);
}
