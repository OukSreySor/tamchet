import { headers } from "next/headers";

// The site's address for links printed on QR codes, e.g. https://tamchet.vercel.app.
// Set NEXT_PUBLIC_SITE_URL to fix it; otherwise it uses the address the owner opened.
export async function siteOrigin(): Promise<string> {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (fixed) return fixed;
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const proto = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
