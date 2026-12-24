import { Suspense } from "react";
import { login, signup } from "./actions";

type Props = { searchParams: Promise<{ error?: string }> };

async function ErrorMessage({ searchParams }: Props) {
  const { error } = await searchParams;
  return error ? <p className="text-sm text-red-600">{error}</p> : null;
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="mb-4 text-2xl font-bold">TamChet for shops</h1>
      <form className="flex flex-col gap-3">
        <input name="email" type="email" placeholder="Email" required className="rounded border p-2" />
        <input
          name="password"
          type="password"
          placeholder="Password (6+ characters)"
          required
          minLength={6}
          className="rounded border p-2"
        />
        <Suspense>
          <ErrorMessage searchParams={searchParams} />
        </Suspense>
        <button formAction={login} className="rounded bg-black p-2 text-white">
          Log in
        </button>
        <button formAction={signup} className="rounded border p-2">
          Create account
        </button>
      </form>
    </main>
  );
}
