// Links between the customer pages. They keep "?table=" and "?lang=",
// so a customer at table 5 stays at table 5 and in their language.

export function shopLink(
  slug: string,
  path: string,
  keep: { table?: string | null; lang?: string | null },
): string {
  const query = new URLSearchParams();
  if (keep.table) query.set("table", keep.table);
  if (keep.lang) query.set("lang", keep.lang);
  const search = query.toString();
  return `/s/${slug}${path}${search ? `?${search}` : ""}`;
}
