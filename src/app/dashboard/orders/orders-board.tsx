"use client";

// The order screen in the browser at the counter.
// - New and changed orders arrive by themselves: Supabase Realtime tells the page,
//   and the page reloads the list. A backup reload runs every 30 seconds too.
// - Each order has one big button for its next step, so a usual order is 2 taps.
// - Unpaid pickup orders wait in their own list until staff mark them paid.
// - Set-time orders wait under "Later" until 10 minutes before their time.

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { SmallCup } from "@/components/cup";
import { cupLookFrom } from "@/lib/cup";
import { formatPrice, type Currency } from "@/lib/money";
import { cambodiaTime, cancelReasonText } from "@/lib/order-status";
import { PAID_BY, type PaidBy } from "@/lib/payment";
import { holdUntil, isActive, isDueNow, mainAction, mustPayFirst, needsPaidBy, needsRefund, waitColour, waitingMinutes, type BoardOrder, type OrderAction } from "@/lib/order-flow";
import { t } from "@/i18n";
import type { OwnerWords } from "@/i18n/owner";
import { changeOrder, type ChangeDetails } from "./actions";

type Shop = { id: string; name: string; currency: Currency; brandColour: string; logoUrl: string | null };
type Props = { shop: Shop; holdMinutes: number; orders: BoardOrder[]; words: OwnerWords };

const SMALL_BUTTON = "min-h-11 rounded-full border-2 border-gray-200 px-4 text-sm font-medium disabled:opacity-40";
const WAIT_STYLE = { normal: "bg-gray-100", slow: "bg-amber-200 text-amber-950", late: "bg-red-700 text-white" };

const BACKUP_RELOAD_MS = 30_000;

// A short beep for a new order. Browsers only allow sound after a tap on the page,
// so staff turn it on once with the "Sound" button.
function beep(audio: AudioContext) {
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0.3, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.4);
}

export function OrdersBoard({ shop, holdMinutes, orders, words }: Props) {
  const router = useRouter();
  const shopId = shop.id;
  const [now, setNow] = useState(() => new Date());
  const [audio, setAudio] = useState<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);

  // Live: reload the list whenever one of this shop's orders is added or changed.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`shop-orders:${shopId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `shop_id=eq.${shopId}` }, () =>
        router.refresh(),
      )
      .subscribe();
    const reload = setInterval(() => router.refresh(), BACKUP_RELOAD_MS);
    const clock = setInterval(() => setNow(new Date()), 30_000); // moves "Later" orders up on time
    return () => {
      clearInterval(reload);
      clearInterval(clock);
      supabase.removeChannel(channel);
    };
  }, [router, shopId]);

  // Beep when an order we haven't seen before appears.
  useEffect(() => {
    const ids = new Set(orders.map((order) => order.id));
    if (seen.current && audio && orders.some((order) => !seen.current!.has(order.id))) beep(audio);
    seen.current = ids;
  }, [orders, audio]);

  function toggleSound() {
    if (audio) {
      audio.close();
      setAudio(null);
    } else {
      const created = new AudioContext();
      beep(created); // a test beep, so staff know it works
      setAudio(created);
    }
  }

  const active = orders.filter((order) => isActive(order.status));
  const waitingPay = active.filter(mustPayFirst);
  const queue = active.filter((order) => !mustPayFirst(order));
  const dueNow = queue.filter((order) => isDueNow(order.pickupAt, now));
  const later = queue
    .filter((order) => !isDueNow(order.pickupAt, now))
    .sort((a, b) => (a.pickupAt ?? "").localeCompare(b.pickupAt ?? ""));
  const refunds = orders.filter(needsRefund);
  const finished = orders.filter((order) => !isActive(order.status) && !needsRefund(order)).reverse();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {t(words.orders.summary, { now: String(dueNow.length), unpaid: String(waitingPay.length), later: String(later.length), finished: String(finished.length) })}
        </p>
        <button onClick={toggleSound} className="min-h-11 rounded-full border-2 border-gray-300 px-4 font-medium">
          {audio ? words.orders.soundOn : words.orders.soundOff}
        </button>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{words.orders.now}</h2>
        {dueNow.length === 0 ? <p className="text-gray-500">{words.orders.noneNow}</p> : null}
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dueNow.map((order) => (
            <OrderCard key={order.id} order={order} shop={shop} now={now} holdMinutes={holdMinutes} words={words} />
          ))}
        </div>
      </section>

      {waitingPay.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{words.orders.waitingPay}</h2>
          <p className="text-sm text-gray-600">{words.orders.waitingPayHelp}</p>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {waitingPay.map((order) => (
              <OrderCard key={order.id} order={order} shop={shop} now={now} holdMinutes={holdMinutes} words={words} />
            ))}
          </div>
        </section>
      ) : null}

      {refunds.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{words.orders.refundTitle}</h2>
          <p className="text-sm text-gray-600">{words.orders.refundHelp}</p>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {refunds.map((order) => (
              <OrderCard key={order.id} order={order} shop={shop} now={now} holdMinutes={holdMinutes} words={words} />
            ))}
          </div>
        </section>
      ) : null}

      {later.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{words.orders.later}</h2>
          <p className="text-sm text-gray-600">{words.orders.laterHelp}</p>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {later.map((order) => (
              <OrderCard key={order.id} order={order} shop={shop} now={now} holdMinutes={holdMinutes} words={words} />
            ))}
          </div>
        </section>
      ) : null}

      {finished.length > 0 ? (
        <details className="rounded-2xl border-2 border-gray-200 p-4">
          <summary className="cursor-pointer font-semibold">{t(words.orders.finished, { count: String(finished.length) })}</summary>
          <div className="mt-3 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {finished.map((order) => (
              <OrderCard key={order.id} order={order} shop={shop} now={now} holdMinutes={holdMinutes} words={words} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

type CardProps = { order: BoardOrder; shop: Shop; now: Date; holdMinutes: number; words: OwnerWords };

function OrderCard({ order, shop, now, holdMinutes, words }: CardProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  // After a tap, the big button stays off for a moment. The next step's button appears
  // in the same place, so a quick double tap on "Ready" can't also hand the order over.
  const [resting, setResting] = useState(false);

  function run(action: OrderAction, details?: ChangeDetails) {
    setError(null);
    startTransition(async () => {
      const result = await changeOrder(order.id, action, details);
      if (!result.ok) {
        setError(words.errors[result.error]);
        return;
      }
      setCancelling(false);
      setResting(true);
      setTimeout(() => setResting(false), 1500);
    });
  }

  const main = mainAction(order);
  const where =
    order.orderType === "dine_in"
      ? t(words.orders.table, { table: order.table ?? "?" })
      : order.pickupAt
        ? t(words.orders.pickupAt, { time: cambodiaTime(order.pickupAt) })
        : words.orders.pickupNow;
  const buttons = words.orderButtons;
  const mainWords: Partial<Record<OrderAction, string>> = { ready: buttons.ready, done: buttons.done, refunded: buttons.refunded };
  const finished = !isActive(order.status);
  const methodWords: Record<PaidBy, string> = { khqr: "KHQR", cash: words.orders.cash };
  // What the customer chose comes first, so the usual tap is the big black button.
  const paidByButtons = order.paymentMethod === "khqr" ? PAID_BY : [...PAID_BY].reverse();
  const otherPaidBy: PaidBy = order.paidBy === "khqr" ? "cash" : "khqr";
  const refund = needsRefund(order);
  const paymentText = refund
    ? words.orders.refundNeeded
    : order.paymentStatus === "refunded"
      ? words.orders.refunded
      : order.paymentStatus === "paid"
        ? `${words.orders.paid} · ${order.paidBy ? methodWords[order.paidBy] : ""}`
        : `${words.orders.unpaid} · ${order.paymentMethod === "khqr" ? "KHQR" : words.orders.counter}`;
  const paymentColour = refund
    ? "bg-red-600 text-white"
    : order.paymentStatus === "paid"
      ? "bg-green-700 text-white"
      : order.paymentStatus === "refunded"
        ? "bg-gray-200"
        : "bg-amber-100 text-amber-900";
  const waited = waitingMinutes(order, now);
  const heldUntil = order.status === "ready" ? holdUntil(order, holdMinutes) : null;

  return (
    <article className={`flex flex-col gap-3 rounded-2xl border-2 bg-white p-4 ${order.status === "ready" ? "border-green-600" : "border-gray-300"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-5xl leading-none font-bold">#{order.queueNumber}</p>
          {order.earlierDay ? (
            <p className="mt-2 w-fit rounded-full bg-amber-100 px-3 py-0.5 font-semibold text-amber-900">{order.earlierDay === "yesterday" ? words.orders.yesterday : order.earlierDay}</p>
          ) : null}
          <p className="mt-2 text-lg font-bold">{where}</p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {/* The server's clock and this screen's can be a minute apart, which is fine here */}
          {waited !== null ? (
            <span suppressHydrationWarning className={`rounded-full px-3 py-0.5 text-lg font-bold ${WAIT_STYLE[waitColour(waited)]}`}>
              {waited < 60
                ? t(words.orders.waiting, { minutes: String(waited) })
                : t(words.orders.waitingLong, { hours: String(Math.floor(waited / 60)), minutes: String(waited % 60) })}
            </span>
          ) : null}
          <span className="rounded-full bg-gray-100 px-3 py-0.5">{words.orderStatus[order.status]}</span>
          <span className={`rounded-full px-3 py-0.5 font-semibold ${paymentColour}`}>{paymentText}</span>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {order.items.map((item, index) => (
          <OrderedDrink key={index} item={item} shop={shop} showCup={!finished} />
        ))}
      </ul>

      <p className="text-sm text-gray-600">
        {formatPrice(order.total, shop.currency)}
        {order.customerName ? ` · ${order.customerName}` : ""}
        {order.customerPhone ? (
          <>
            {" · "}
            <a href={`tel:${order.customerPhone}`} className="underline">
              {order.customerPhone}
            </a>
          </>
        ) : null}
      </p>
      {order.noShows > 0 && isActive(order.status) ? (
        <p className="rounded bg-red-50 px-2 py-1 text-sm font-semibold text-red-700">
          {t(words.orders.noShows, { count: String(order.noShows) })}
        </p>
      ) : null}
      {heldUntil ? (
        <p className="text-sm text-gray-600">{t(words.orders.heldUntil, { time: cambodiaTime(heldUntil.toISOString()) })}</p>
      ) : null}
      {order.status === "cancelled" && order.cancelReason ? <p className="text-sm text-red-700">{t(words.orders.reason, { reason: cancelReasonText(order.cancelReason, words.orders.notPaidInTime) })}</p> : null}

      {/* The one big button, or two when staff must say how it was paid */}
      {main && needsPaidBy(main) ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{main === "paidDone" ? words.orders.paidDoneWith : words.orders.paidWith}</p>
          <div className="grid grid-cols-2 gap-2">
            {paidByButtons.map((paidBy, index) => (
              <button
                key={paidBy}
                onClick={() => run(main, { paidBy })}
                disabled={isPending || resting}
                className={`rounded-full border-2 border-ink p-4 text-lg font-bold disabled:opacity-40 ${index === 0 ? "bg-ink text-white" : ""}`}
              >
                {methodWords[paidBy]}
              </button>
            ))}
          </div>
        </div>
      ) : main ? (
        <button
          onClick={() => run(main)}
          disabled={isPending || resting}
          className="rounded-full bg-ink p-4 text-lg font-bold text-white disabled:opacity-40"
        >
          {isPending ? "..." : mainWords[main]}
        </button>
      ) : null}

      {/* Small extra buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {order.status === "new" && !mustPayFirst(order) ? (
          <button onClick={() => run("start")} disabled={isPending} className={SMALL_BUTTON}>
            {buttons.start}
          </button>
        ) : null}
        {order.status !== "cancelled" && order.paymentStatus === "unpaid" && !(main && needsPaidBy(main)) ? (
          <span className="flex flex-wrap items-center gap-2">
            {words.orders.paidWith}
            {paidByButtons.map((paidBy) => (
              <button key={paidBy} onClick={() => run("paid", { paidBy })} disabled={isPending} className={SMALL_BUTTON}>
                {methodWords[paidBy]}
              </button>
            ))}
          </span>
        ) : null}
        {order.status !== "cancelled" && order.paymentStatus === "paid" ? (
          <>
            <button onClick={() => run("paid", { paidBy: otherPaidBy })} disabled={isPending} className={SMALL_BUTTON}>
              {t(buttons.changePaidBy, { method: methodWords[otherPaidBy] })}
            </button>
            <button onClick={() => run("unpaid")} disabled={isPending} className={SMALL_BUTTON}>
              {buttons.unpaid}
            </button>
          </>
        ) : null}
        {order.paymentStatus === "refunded" ? (
          <button onClick={() => run("undoRefund")} disabled={isPending} className={SMALL_BUTTON}>
            {buttons.undoRefund}
          </button>
        ) : null}
        {order.status === "done" ? (
          <button onClick={() => run("undoDone")} disabled={isPending} className={SMALL_BUTTON}>
            {buttons.undoDone}
          </button>
        ) : null}
        {order.status === "not_collected" ? (
          <button onClick={() => run("collectedLate")} disabled={isPending} className={SMALL_BUTTON}>
            {buttons.collectedLate}
          </button>
        ) : null}
        {!finished && !cancelling ? (
          <button onClick={() => setCancelling(true)} disabled={isPending} className={`${SMALL_BUTTON} text-red-700`}>
            {buttons.cancel}
          </button>
        ) : null}
      </div>

      {cancelling ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-red-50 p-3">
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={100}
            placeholder={words.orders.reasonPlaceholder}
            className="min-h-12 rounded-xl border-2 border-gray-300 bg-white px-3"
          />
          <div className="flex gap-2">
            <button
              onClick={() => run("cancel", { reason })}
              disabled={isPending || !reason.trim()}
              className="min-h-11 rounded-full bg-red-700 px-4 font-semibold text-white disabled:opacity-40"
            >
              {words.orders.cancelThis}
            </button>
            <button onClick={() => setCancelling(false)} className={SMALL_BUTTON}>
              {words.orders.keep}
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </article>
  );
}

// One drink on a card: the cup the customer saw, and each choice in large text. The group's
// name stays next to it, because "None" or "Less" alone could mean ice or sugar.
function OrderedDrink({ item, shop, showCup }: { item: BoardOrder["items"][number]; shop: Shop; showCup: boolean }) {
  const groups = new Map<string, string[]>();
  for (const option of item.options) groups.set(option.groupName, [...(groups.get(option.groupName) ?? []), option.name]);

  return (
    <li className="flex gap-3 rounded-2xl bg-soft p-3">
      {/* Finished orders don't need the picture, and there can be a hundred of them */}
      {showCup ? (
        <div className="flex h-40 w-24 shrink-0 items-center justify-center rounded-xl p-2" style={{ backgroundColor: shop.brandColour }}>
          <SmallCup look={cupLookFrom(item.options)} brandColour={shop.brandColour} logoUrl={shop.logoUrl} shopName={shop.name} className="h-full w-full" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-xl leading-snug font-bold">
          <span className={item.quantity > 1 ? "mr-1 rounded-lg bg-ink px-2 text-white" : ""}>{item.quantity} ×</span> {item.name}
        </p>
        <dl className="mt-1">
          {[...groups].map(([group, names]) => (
            <div key={group} className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-sm text-gray-600">{group}</dt>
              <dd className="text-lg leading-normal font-semibold">{names.join(", ")}</dd>
            </div>
          ))}
        </dl>
      </div>
    </li>
  );
}
