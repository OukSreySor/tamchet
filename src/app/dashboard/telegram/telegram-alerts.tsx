"use client";

// The "Telegram alerts" box on the dashboard. Three states:
// not connected → "Connect Telegram"; waiting → two Telegram links + "I pressed Start";
// connected → chat name + "Send test message" + "Disconnect".

import { useActionState } from "react";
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
};

function Note({ result }: { result: TelegramResult }) {
  if (!result) return null;
  return <p className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>{result.message}</p>;
}

export function TelegramAlerts({ botUsername, chatTitle, linkCode }: Props) {
  const [checkResult, check, checking] = useActionState(checkTelegramLink, null);
  const [testResult, test, testing] = useActionState(sendTelegramTest, null);

  let body;
  if (!botUsername) {
    body = <p className="text-sm text-gray-600">Telegram is not set up on this website yet (TELEGRAM_BOT_TOKEN).</p>;
  } else if (chatTitle) {
    body = (
      <>
        <p className="text-sm">
          New orders go to <b>{chatTitle}</b>.
        </p>
        <div className="flex gap-2">
          <form action={test}>
            <button disabled={testing} className="rounded border px-2 py-1 text-sm">
              {testing ? "Sending..." : "Send test message"}
            </button>
          </form>
          <form action={disconnectTelegram}>
            <button className="rounded border px-2 py-1 text-sm text-red-600">Disconnect</button>
          </form>
        </div>
        <Note result={testResult} />
      </>
    );
  } else if (linkCode) {
    body = (
      <>
        <p className="text-sm">Open one link, press Start in Telegram, then come back and check.</p>
        <a
          href={`https://t.me/${botUsername}?start=${linkCode}`}
          target="_blank"
          rel="noreferrer"
          className="rounded bg-sky-600 p-2 text-center text-sm font-semibold text-white"
        >
          Send alerts to me
        </a>
        <a
          href={`https://t.me/${botUsername}?startgroup=${linkCode}`}
          target="_blank"
          rel="noreferrer"
          className="rounded border border-sky-600 p-2 text-center text-sm font-semibold text-sky-700"
        >
          Send alerts to a staff group
        </a>
        <form action={check}>
          <button disabled={checking} className="w-full rounded bg-black p-2 text-sm text-white">
            {checking ? "Checking..." : "I pressed Start, check now"}
          </button>
        </form>
        <Note result={checkResult} />
        <p className="text-xs text-gray-500">The links work for 15 minutes.</p>
      </>
    );
  } else {
    body = (
      <form action={startTelegramLink}>
        <button className="rounded border px-2 py-1 text-sm">Connect Telegram</button>
      </form>
    );
  }

  return (
    <section className="mt-3 flex flex-col gap-2 rounded border p-3">
      <h2 className="font-semibold">Telegram alerts</h2>
      <p className="text-xs text-gray-500">Get a message for every new order.</p>
      {body}
    </section>
  );
}
