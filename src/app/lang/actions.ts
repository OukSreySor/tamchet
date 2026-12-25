"use server";

// The owner's language switch. It saves the choice in a cookie for the pages,
// and on the shop too, so Telegram alerts for new orders use the same language.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pickLang } from "@/i18n";
import { OWNER_LANG_COOKIE } from "@/lib/owner-lang";
import { createClient } from "@/lib/supabase/server";

const ONE_YEAR = 60 * 60 * 24 * 365;

// Only go back to a page on this website, like "/dashboard/menu".
function safePath(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/dashboard";
}

export async function setOwnerLang(formData: FormData) {
  const lang = pickLang(String(formData.get("lang") ?? ""));
  (await cookies()).set(OWNER_LANG_COOKIE, lang, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await supabase.from("shops").update({ staff_lang: lang }).eq("owner_id", user.id);

  redirect(safePath(String(formData.get("from") ?? "")));
}
