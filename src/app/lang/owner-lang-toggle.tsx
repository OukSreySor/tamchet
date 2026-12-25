// The language switch on the owner's pages: "ខ្មែរ | EN", like the one customers have.
// The language in use is filled in; tapping the other one switches.

import type { Lang } from "@/i18n";
import { setOwnerLang } from "./actions";

const LANGUAGES: { lang: Lang; label: string }[] = [
  { lang: "km", label: "ខ្មែរ" },
  { lang: "en", label: "EN" },
];

type Props = { lang: Lang; from: string };

export function OwnerLangToggle({ lang, from }: Props) {
  return (
    <form action={setOwnerLang} className="flex shrink-0 overflow-hidden rounded-full border border-gray-400 text-sm font-medium">
      <input type="hidden" name="from" value={from} />
      {LANGUAGES.map((item) =>
        item.lang === lang ? (
          <span key={item.lang} aria-current="true" className="bg-gray-900 px-3 py-1 text-white">
            {item.label}
          </span>
        ) : (
          <button key={item.lang} name="lang" value={item.lang} lang={item.lang} className="bg-white px-3 py-1 text-gray-900 active:bg-gray-100">
            {item.label}
          </button>
        ),
      )}
    </form>
  );
}
