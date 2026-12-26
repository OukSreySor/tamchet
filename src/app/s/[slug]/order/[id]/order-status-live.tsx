"use client";

// The live part of the order status page, on the phone.
// 1. Supabase Realtime: the database sends a message to "order:{id}" the moment the
//    shop changes the status or marks it paid (see supabase/008_order_status.sql).
// 2. Backup: every 20 seconds, and when the customer comes back to the page, it asks
//    for the status again, in case the live connection dropped (weak phone signal).
// Both stop once the order is finished (collected, not collected or cancelled). A paid
// order that was cancelled keeps updating until the shop marks the money as given back.

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatPrice, type Currency } from "@/lib/money";
import {
  ORDER_STEPS,
  cambodiaTime,
  cancelReasonText,
  isFinal,
  stepIndex,
  type OrderStatusView,
  type StatusChange,
} from "@/lib/order-status";
import { t, type Dictionary } from "@/i18n";
import { myWaitLine, type WaitInfo } from "@/lib/wait";
import { KhqrPay } from "./khqr-pay";

type Props = {
  slug: string;
  initial: OrderStatusView;
  initialWait: WaitInfo | null;
  shop: { name: string; currency: Currency; brandColour: string; khqrUrl: string | null };
  words: Dictionary;
  menuLink: string;
};

const BACKUP_CHECK_MS = 20_000;

export function OrderStatusLive({ slug, initial, initialWait, shop, words, menuLink }: Props) {
  const [order, setOrder] = useState(initial);
  // Orders before this one and the rough wait. It changes when other orders move,
  // so it is asked for again with every backup check and every status change.
  const [wait, setWait] = useState(initialWait);
  const finished = isFinal(order.status);
  const refundPending = order.status === "cancelled" && order.paymentStatus === "paid";
  const stopUpdating = finished && !refundPending;

  useEffect(() => {
    if (stopUpdating) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`order:${order.orderId}`)
      .on("broadcast", { event: "status" }, ({ payload }) => {
        setOrder((current) => ({ ...current, ...(payload as StatusChange) }));
        checkWait();
      })
      .subscribe();

    async function checkWait() {
      const { data } = await supabase.rpc("get_wait", { p_slug: slug, p_order_id: order.orderId });
      setWait(data as WaitInfo | null);
    }
    async function checkAgain() {
      const { data } = await supabase.rpc("get_order_status", { p_slug: slug, p_order_id: order.orderId });
      if (data) setOrder(data as OrderStatusView);
      checkWait();
    }
    const timer = setInterval(checkAgain, BACKUP_CHECK_MS);
    function onVisible() {
      if (document.visibilityState === "visible") checkAgain();
    }
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [stopUpdating, order.orderId, slug]);

  const headline: Record<OrderStatusView["status"], string> = {
    new: words.statusNew,
    making: words.statusMaking,
    ready: words.statusReady,
    done: words.statusDone,
    not_collected: words.statusNotCollected,
    cancelled: words.statusCancelled,
  };
  const stepWords = [words.stepReceived, words.stepMaking, words.stepReady, words.stepCollected];
  const step = stepIndex(order.status);
  const stopped = order.status === "not_collected" || order.status === "cancelled";

  const howToGet =
    order.orderType === "dine_in"
      ? t(words.dineInTable, { table: order.table ?? "" })
      : order.pickupAt
        ? t(words.pickupAtTime, { time: cambodiaTime(order.pickupAt) })
        : words.pickupAsap;

  return (
    <div className="flex flex-col gap-5">
      {/* Queue number and where the order is */}
      <section className="flex flex-col items-center gap-2 rounded border p-5 text-center">
        <p className="text-sm text-gray-600">{words.yourNumber}</p>
        <p className="text-6xl font-bold" style={{ color: shop.brandColour }}>
          {order.queueNumber}
        </p>
        <p className={`text-lg font-semibold ${stopped ? "text-red-700" : order.status === "ready" ? "text-green-700" : ""}`}>
          {headline[order.status]}
        </p>
        {order.status === "cancelled" && order.cancelReason ? (
          <p className="text-sm text-red-700">{t(words.cancelReason, { reason: cancelReasonText(order.cancelReason, words.cancelUnpaid) })}</p>
        ) : null}
        {/* Paid, then cancelled: tell them about their money */}
        {refundPending ? (
          <div className="w-full rounded bg-amber-100 p-3 text-amber-900">
            <p className="text-lg font-bold">{t(words.refundTitle, { amount: formatPrice(order.total, shop.currency) })}</p>
            <p className="text-sm">{t(words.refundAsk, { number: String(order.queueNumber) })}</p>
          </div>
        ) : null}
        {order.paymentStatus === "refunded" ? (
          <p className="w-full rounded bg-green-100 p-3 text-lg font-bold text-green-800">
            ✓ {t(words.refunded, { amount: formatPrice(order.total, shop.currency) })}
          </p>
        ) : null}
        {/* Where and when only matter while the order is still going */}
        {!finished ? <p className="text-sm text-gray-600">{howToGet}</p> : null}
        {/* Rough wait, only while the order is still waiting to be made */}
        {wait && (order.status === "new" || order.status === "making") ? (
          <p className="rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold">{myWaitLine(wait, words)}</p>
        ) : null}
        {/* Past the first guess and still not ready: say sorry kindly */}
        {wait?.late && (order.status === "new" || order.status === "making") ? (
          <p className="text-sm text-amber-700">{words.waitLonger}</p>
        ) : null}
      </section>

      {/* Progress line: received > making > ready > collected */}
      {!stopped ? (
        <ol className="grid grid-cols-4 gap-1 text-center text-xs">
          {ORDER_STEPS.map((name, index) => (
            <li key={name} className="flex flex-col items-center gap-1">
              <span
                className="h-2 w-full rounded"
                style={{ backgroundColor: index <= step ? shop.brandColour : "#e5e7eb" }}
              />
              <span className={index === step ? "font-semibold" : "text-gray-500"}>{stepWords[index]}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {/* Payment */}
      {order.status !== "cancelled" ? (
        <section className="flex flex-col items-center gap-2 rounded border p-3 text-center">
          {order.paymentStatus === "paid" ? (
            <p className="flex items-center gap-2 rounded-full bg-green-600 px-4 py-2 text-lg font-bold text-white">
              <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-green-600">
                ✓
              </span>
              {words.paid}
            </p>
          ) : (
            <p className="rounded-full bg-amber-100 px-4 py-1 font-semibold text-amber-800">{words.notPaid}</p>
          )}
          {order.orderType === "pickup" && order.status === "new" && order.paymentStatus === "unpaid" ? (
            <p className="text-sm font-semibold">{words.payToStart}</p>
          ) : null}
          {order.paymentStatus === "unpaid" && order.paymentMethod === "khqr" && shop.khqrUrl ? (
            <KhqrPay khqrUrl={shop.khqrUrl} shopName={shop.name} amount={formatPrice(order.total, shop.currency)} words={words} />
          ) : null}
          {order.paymentStatus === "unpaid" && order.paymentMethod === "counter" ? (
            <p className="text-sm text-gray-600">{words.payAtCounterNow}</p>
          ) : null}
        </section>
      ) : null}

      {/* What was ordered (names and prices as they were when ordered) */}
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{words.yourOrder}</h2>
        {order.items.map((item, index) => (
          <div key={index} className="flex justify-between gap-2 border-b pb-2">
            <div>
              <p>
                {item.quantity} × {item.name}
              </p>
              {item.options.length > 0 ? <p className="text-sm text-gray-600">{item.options.join(", ")}</p> : null}
            </div>
            <p>{formatPrice(item.lineTotal, shop.currency)}</p>
          </div>
        ))}
        <p className="flex justify-between font-semibold">
          <span>{words.total}</span>
          <span>{formatPrice(order.total, shop.currency)}</span>
        </p>
      </section>

      {!finished ? <p className="text-center text-xs text-gray-500">{words.liveHint}</p> : null}
      <Link href={menuLink} className="text-center underline">
        {words.orderMore}
      </Link>
    </div>
  );
}
