// The frame every customer page shares: the shop's colour on top, a white sheet below
// and a bar with the main button at the bottom. Change the look here, not on each page.

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import type { Lang } from "@/i18n";
import { inkOn } from "@/lib/colour";
import { LangToggle } from "./lang-toggle";

// Customer pages always use a light page with dark text, even when the phone is in
// dark mode, so every word and button stays easy to read.
export function CustomerPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<p className="p-4 text-gray-500">…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}

// Fills the page with the shop's colour. The Sheet covers the lower part.
export function BrandPage({ lang, colour, children }: { lang: Lang; colour: string; children: ReactNode }) {
  return (
    <div lang={lang} className="flex flex-1 flex-col" style={{ backgroundColor: colour }}>
      {children}
    </div>
  );
}

// Text straight on the shop's colour, in dark or white, whichever is readable.
export function BrandTop({ colour, className = "", children }: { colour: string; className?: string; children: ReactNode }) {
  return (
    <div className={`mx-auto w-full max-w-md px-4 ${className}`} style={{ color: inkOn(colour) }}>
      {children}
    </div>
  );
}

type BackHeaderProps = {
  colour: string;
  menuLink: string;
  backWords: string;
  slug: string;
  path: string;
  lang: Lang;
  table: string | null;
};

export function BackHeader({ colour, menuLink, backWords, slug, path, lang, table }: BackHeaderProps) {
  return (
    <BrandTop colour={colour} className="pt-3">
      <header className="flex items-center justify-between gap-3">
        <Link href={menuLink} className="flex min-h-11 items-center text-sm font-medium">
          ← {backWords}
        </Link>
        <LangToggle slug={slug} path={path} lang={lang} table={table} />
      </header>
    </BrandTop>
  );
}

export function Sheet({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div className="flex-1 rounded-t-3xl bg-white">
      <div className={`mx-auto flex max-w-md flex-col px-4 ${className}`}>{children}</div>
    </div>
  );
}

// Stays at the bottom of the screen while scrolling, clear of the iPhone's home bar.
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 bg-white pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-md flex-col gap-2 px-4">{children}</div>
    </div>
  );
}

export const MAIN_BUTTON =
  "flex min-h-13 w-full items-center justify-between gap-2 rounded-full bg-ink px-5 font-bold text-white disabled:opacity-40";
