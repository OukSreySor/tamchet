// The language switch on every customer page: "ខ្មែរ | EN".
// The language the page is in now is filled in; tapping the other one switches.

import Link from "next/link";
import type { Lang } from "@/i18n";
import { shopLink } from "@/lib/links";

const LANGUAGES: { lang: Lang; label: string }[] = [
  { lang: "km", label: "ខ្មែរ" },
  { lang: "en", label: "EN" },
];

type Props = { slug: string; path: string; lang: Lang; table: string | null };

export function LangToggle({ slug, path, lang, table }: Props) {
  return (
    <div className="flex shrink-0 overflow-hidden rounded-full border border-gray-400 text-sm font-medium">
      {LANGUAGES.map((item) =>
        item.lang === lang ? (
          <span key={item.lang} aria-current="true" className="bg-gray-900 px-3 py-1 text-white">
            {item.label}
          </span>
        ) : (
          <Link
            key={item.lang}
            href={shopLink(slug, path, { table, lang: item.lang })}
            lang={item.lang}
            className="bg-white px-3 py-1 text-gray-900 active:bg-gray-100"
          >
            {item.label}
          </Link>
        ),
      )}
    </div>
  );
}
