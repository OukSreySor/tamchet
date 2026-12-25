// The website's front page, for shop owners. Customers never see it: they open
// their shop's own link (/s/{slug}).

import { Suspense } from "react";
import Link from "next/link";
import { getOwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { OwnerLangToggle } from "./lang/owner-lang-toggle";

async function HomeContent() {
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);
  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">TamChet</h1>
        <OwnerLangToggle lang={lang} from="/" />
      </div>
      <p className="text-gray-700">{words.home.tagline}</p>
      <Link href="/dashboard" className="rounded bg-black p-3 text-center font-semibold text-white">
        {words.home.openDashboard}
      </Link>
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-sm p-6">
      <Suspense>
        <HomeContent />
      </Suspense>
    </main>
  );
}
