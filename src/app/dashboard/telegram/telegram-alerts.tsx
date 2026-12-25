"use client";

// The "Telegram alerts" box on the dashboard. Three states:
// not connected → "Connect Telegram"; waiting → two Telegram links + "I pressed Start";
// connected → chat name + "Send test message" + "Disconnect".

import { useActionState } from "react";
import type { OwnerWords } from "@/i18n/owner";
import {
  checkTelegramLink,
  disconnectTelegram,
  sendTelegramTest,
  startTelegramLink,
  type TelegramResult,
} from "./actions";

type Props = {
  botUsername: string | null; // null = TELEGRAM_BOT_TOKEN is missing or wrong
  chatTitle: string | null; // set when connected
  linkCode: string | null; // set while waiting for Start
  words: OwnerWords;
};

function Note({ result, words }: { result: TelegramResult; words: OwnerWords }) {
  if (!result) return null;
  const text = result.message === "logInAgain" ? words.errors.logInAgain : words.telegram[result.message];
  return <p className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>{text}</p>;
}

export function TelegramAlerts({ botUsername, chatTitle, linkCode, words }: Props) {
  const [checkResult, check, checking] = useActionState(checkTelegramLink, null);
  const [testResult, test, testing] = useActionState(sendTelegramTest, null);

  let body;
  if (!botUsername) {
    body = <p className="text-sm text-gray-600">{words.telegram.notSetUp}</p>;
  } else if (chatTitle) {
    body = (
      <>
        <p className="text-sm">
          {words.telegram.goesTo} <b>{chatTitle}</b>
        </p>
        <div className="flex gap-2">
          <form action={test}>
            <button disabled={testing} className="rounded border px-2 py-1 text-sm">
              {testing ? words.telegram.sending : words.telegram.sendTest}
            </button>
          </form>
          <form action={disconnectTelegram}>
            <button className="rounded border px-2 py-1 text-sm text-red-600">{words.telegram.disconnect}</button>
          </form>
        </div>
        <Note result={testResult} words={words} />
      </>
    );
  } else if (linkCode) {
    body = (
      <>
        <p className="text-sm">{words.telegram.openLink}</p>
        <a
          href={`https://t.me/${botUsername}?start=${linkCode}`}
          target="_blank"
          rel="noreferrer"
          className="rounded bg-sky-600 p-2 text-center text-sm font-semibold text-white"
        >
          {words.telegram.toMe}
        </a>
        <a
          href={`https://t.me/${botUsername}?startgroup=${linkCode}`}
          target="_blank"
          rel="noreferrer"
          className="rounded border border-sky-600 p-2 text-center text-sm font-semibold text-sky-700"
        >
          {words.telegram.toGroup}
        </a>
        <form action={check}>
          <button disabled={checking} className="w-full rounded bg-black p-2 text-sm text-white">
            {checking ? words.telegram.checking : words.telegram.check}
          </button>
        </form>
        <Note result={checkResult} words={words} />
        <p className="text-xs text-gray-500">{words.telegram.linksExpire}</p>
      </>
    );
  } else {
    body = (
      <form action={startTelegramLink}>
        <button className="rounded border px-2 py-1 text-sm">{words.telegram.connect}</button>
      </form>
    );
  }

  return (
    <section className="mt-3 flex flex-col gap-2 rounded border p-3">
      <h2 className="font-semibold">{words.telegram.title}</h2>
      <p className="text-xs text-gray-500">{words.telegram.help}</p>
      {body}
    </section>
  );
}
