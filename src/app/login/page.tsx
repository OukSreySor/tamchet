import { Suspense } from "react";
import { errorText, getOwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { OwnerLangToggle } from "../lang/owner-lang-toggle";
import { login, signup } from "./actions";

type Props = { searchParams: Promise<{ error?: string }> };

// Inside <Suspense> because it reads the language cookie and the link, which only a real request has.
async function LoginForm({ searchParams }: Props) {
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);
  const error = errorText(words, (await searchParams).error);

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{words.login.title}</h1>
        <OwnerLangToggle lang={lang} from="/login" />
      </div>
      <form className="flex flex-col gap-3">
        <input name="email" type="email" placeholder={words.login.email} required className="rounded border p-2" />
        <input
          name="password"
          type="password"
          placeholder={words.login.password}
          required
          minLength={6}
          className="rounded border p-2"
        />
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button formAction={login} className="rounded bg-black p-2 text-white">
          {words.login.logIn}
        </button>
        <button formAction={signup} className="rounded border p-2">
          {words.login.createAccount}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <main className="mx-auto max-w-sm p-6">
      <Suspense>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
