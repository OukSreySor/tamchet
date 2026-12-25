// Which language the shop owner's pages use. It is kept in a cookie, because the
// dashboard links have no ?lang= like the customer pages. Khmer first.
// Server only: it reads the request's cookies.

import { cookies } from "next/headers";
import { pickLang, type Lang } from "@/i18n";

export const OWNER_LANG_COOKIE = "tamchet_lang";

export async function getOwnerLang(): Promise<Lang> {
  return pickLang((await cookies()).get(OWNER_LANG_COOKIE)?.value);
}
