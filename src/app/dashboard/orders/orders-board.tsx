"use client";

// The order screen in the browser at the counter.
// - New and changed orders arrive by themselves: Supabase Realtime tells the page,
//   and the page reloads the list. A backup reload runs every 30 seconds too.
// - Each order has one big button for its next step, so a usual order is 2 taps.
// - Set-time orders wait under "Later" until 10 minutes before their time.

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatPrice, type Currency } from "@/lib/money";
import { cambodiaTime } from "@/lib/order-status";
import { holdUntil, isActive, isDueNow, mainAction, mustPayFirst, type BoardOrder, type OrderAction } from "@/lib/order-flow";
import { changeOrder } from "./actions";

type Props = { shopId: string; currency: Currency; holdMinutes: number; orders: BoardOrder[] };

const BACKUP_RELOAD_MS = 30_000;

const BUTTON_TEXT: Record<OrderAction, string> = {
  start: "Start making",
  ready: "Ready",
  done: "Handed over",
  paidDone: "Paid + handed over",
  paid: "Mark paid",
  unpaid: "Mark not paid",
  cancel: "Cancel order",
  undoDone: "Undo: back to ready",
  collectedLate: "Collected late",
};

const STATUS_TEXT: Record<BoardOrder["status"], string> = {
  new: "New",
  making: "Making",
  ready: "Ready",
  done: "Handed over",
  not_collected: "Not collected",
  cancelled: "Cancelled",
};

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

export function OrdersBoard({ shopId, currency, holdMinutes, orders }: Props) {
  const router = useRouter();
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
  const dueNow = active.filter((order) => isDueNow(order.pickupAt, now));
  const later = active
    .filter((order) => !isDueNow(order.pickupAt, now))
    .sort((a, b) => (a.pickupAt ?? "").localeCompare(b.pickupAt ?? ""));
  const finished = orders.filter((order) => !isActive(order.status)).reverse();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {dueNow.length} to make now · {later.length} later · {finished.length} finished today
        </p>
        <button onClick={toggleSound} className="rounded border px-3 py-1 text-sm">
          Sound: {audio ? "on" : "off"}
        </button>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Now</h2>
        {dueNow.length === 0 ? <p className="text-gray-500">No orders to make right now.</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {dueNow.map((order) => (
            <OrderCard key={order.id} order={order} currency={currency} holdMinutes={holdMinutes} />
          ))}
        </div>
      </section>

      {later.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Later (set pickup time)</h2>
          <p className="text-sm text-gray-600">These move up to Now 10 minutes before their time.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {later.map((order) => (
              <OrderCard key={order.id} order={order} currency={currency} holdMinutes={holdMinutes} />
            ))}
          </div>
        </section>
      ) : null}

      {finished.length > 0 ? (
        <details className="rounded border p-3">
          <summary className="cursor-pointer font-semibold">Finished today ({finished.length})</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {finished.map((order) => (
              <OrderCard key={order.id} order={order} currency={currency} holdMinutes={holdMinutes} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function OrderCard({ order, currency, holdMinutes }: { order: BoardOrder; currency: Currency; holdMinutes: number }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  // After a tap, the big button stays off for a moment. The next step's button appears
  // in the same place, so a quick double tap on "Ready" can't also hand the order over.
  const [resting, setResting] = useState(false);

  function run(action: OrderAction, cancelReason?: string) {
    setError(null);
    startTransition(async () => {
      const result = await changeOrder(order.id, action, cancelReason);
      if (!result.ok) {
        setError(result.message);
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
      ? `Table ${order.table ?? "?"}`
      : order.pickupAt
        ? `Pickup at ${cambodiaTime(order.pickupAt)}`
        : "Pickup now";
  const finished = !isActive(order.status);
  const heldUntil = order.status === "ready" ? holdUntil(order, holdMinutes) : null;

  return (
    <article className={`flex flex-col gap-2 rounded-lg border-2 p-3 ${order.status === "ready" ? "border-green-500" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-3xl font-bold">#{order.queueNumber}</p>
          <p className="text-sm font-semibold">{where}</p>
        </div>
        <div className="flex flex-col items-end gap-1 text-sm">
          <span className="rounded bg-gray-100 px-2 py-0.5">{STATUS_TEXT[order.status]}</span>
          <span
            className={`rounded px-2 py-0.5 font-semibold ${
              order.paymentStatus === "paid" ? "bg-green-600 text-white" : "bg-amber-100 text-amber-800"
            }`}
          >
            {order.paymentStatus === "paid" ? "✓ Paid" : "Not paid"} · {order.paymentMethod === "khqr" ? "KHQR" : "Counter"}
          </span>
        </div>
      </div>

      <ul className="flex flex-col gap-1">
        {order.items.map((item, index) => (
          <li key={index}>
            <span className="font-semibold">
              {item.quantity} × {item.name}
            </span>
            {item.options.length > 0 ? <span className="block text-sm text-gray-600">{item.options.join(", ")}</span> : null}
          </li>
        ))}
      </ul>

      <p className="text-sm text-gray-600">
        {formatPrice(order.total, currency)}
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
          ⚠ This phone didn&apos;t collect {order.noShows} earlier {order.noShows === 1 ? "order" : "orders"}.
        </p>
      ) : null}
      {heldUntil ? (
        <p className="text-sm text-gray-600">Waiting for pickup. Marked not collected after {cambodiaTime(heldUntil.toISOString())}.</p>
      ) : null}
      {order.status === "cancelled" && order.cancelReason ? <p className="text-sm text-red-700">Reason: {order.cancelReason}</p> : null}
      {mustPayFirst(order) && isActive(order.status) ? (
        <p className="text-sm text-amber-800">Pickup order: check the payment before making it.</p>
      ) : null}

      {/* The one big button */}
      {main ? (
        <button
          onClick={() => run(main)}
          disabled={isPending || resting}
          className="rounded-lg bg-black p-4 text-lg font-bold text-white disabled:opacity-40"
        >
          {isPending ? "..." : BUTTON_TEXT[main]}
        </button>
      ) : null}

      {/* Small extra buttons */}
      <div className="flex flex-wrap gap-3 text-sm">
        {order.status === "new" && !mustPayFirst(order) ? (
          <button onClick={() => run("start")} disabled={isPending} className="underline">
            {BUTTON_TEXT.start}
          </button>
        ) : null}
        {order.status !== "cancelled" && main !== "paid" && main !== "paidDone" ? (
          <button onClick={() => run(order.paymentStatus === "paid" ? "unpaid" : "paid")} disabled={isPending} className="underline">
            {order.paymentStatus === "paid" ? BUTTON_TEXT.unpaid : BUTTON_TEXT.paid}
          </button>
        ) : null}
        {order.status === "done" ? (
          <button onClick={() => run("undoDone")} disabled={isPending} className="underline">
            {BUTTON_TEXT.undoDone}
          </button>
        ) : null}
        {order.status === "not_collected" ? (
          <button onClick={() => run("collectedLate")} disabled={isPending} className="underline">
            {BUTTON_TEXT.collectedLate}
          </button>
        ) : null}
        {!finished && !cancelling ? (
          <button onClick={() => setCancelling(true)} disabled={isPending} className="text-red-600 underline">
            {BUTTON_TEXT.cancel}
          </button>
        ) : null}
      </div>

      {cancelling ? (
        <div className="flex flex-col gap-2 rounded bg-red-50 p-2">
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={100}
            placeholder="Reason, e.g. Out of milk"
            className="rounded border bg-white p-2 text-sm"
          />
          <div className="flex gap-3 text-sm">
            <button
              onClick={() => run("cancel", reason)}
              disabled={isPending || !reason.trim()}
              className="rounded bg-red-600 px-3 py-1 text-white disabled:opacity-40"
            >
              Cancel this order
            </button>
            <button onClick={() => setCancelling(false)} className="underline">
              Keep it
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </article>
  );
}
