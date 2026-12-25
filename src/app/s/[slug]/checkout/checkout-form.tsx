"use client";

// The checkout form, on the phone. It shows the saved order, lets the customer change
// quantities, choose dine-in or pickup (now or at a time), enter a phone number and
// choose how to pay. "Place order" sends only ids, quantities and order details.
// Once the shop has the order, the saved order is cleared and the queue number shows.

import { useState, useSyncExternalStore, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { MAX_QUANTITY } from "@/lib/builder";
import { parseCart, readCartText, saveCart, subscribeToCart, type CartLine } from "@/lib/cart";
import { MAX_NAME_LENGTH, type CheckoutRequest, type OrderType } from "@/lib/checkout";
import { formatPrice, type Currency } from "@/lib/money";
import type { PaymentMethod } from "@/lib/payment";
import { t, type Dictionary } from "@/i18n";
import { placeOrder } from "./actions";
import type { MenuDrink } from "./menu-data";
import { matchLines } from "./order-lines";

type Props = {
  shop: {
    slug: string;
    name: string;
    currency: Currency;
    brandColour: string;
    isOpen: boolean;
    khqrUrl: string | null;
    payments: PaymentMethod[];
  };
  table: string | null; // the table from the QR code, if it exists
  menu: MenuDrink[];
  words: Dictionary;
  menuLink: string;
};

type Message = { kind: "error"; text: string } | null;
type Placed = { queueNumber: number; total: number; payment: PaymentMethod } | null;

export function CheckoutForm({ shop, table, menu, words, menuLink }: Props) {
  const saved = useSyncExternalStore(subscribeToCart, () => readCartText(shop.slug), () => null);
  const cart = parseCart(saved);
  const { matched, dropped } = matchLines(cart, menu);

  const [orderType, setOrderType] = useState<OrderType>(table ? "dine_in" : "pickup");
  const [later, setLater] = useState(false);
  const [pickupAt, setPickupAt] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>(shop.payments[0]);
  const [message, setMessage] = useState<Message>(null);
  const [placed, setPlaced] = useState<Placed>(null);
  const [isPending, startTransition] = useTransition();

  const total = matched.reduce((sum, item) => sum + item.price, 0);

  // Changes are saved straight to the phone. Lines that no longer match the menu are cleaned out.
  function updateLines(change: (lines: CartLine[]) => CartLine[]) {
    saveCart(shop.slug, change(matched.map((item) => item.line)));
    setMessage(null);
  }

  function changeQuantity(index: number, by: number) {
    updateLines((lines) =>
      lines.map((line, i) => (i === index ? { ...line, quantity: Math.min(MAX_QUANTITY, Math.max(1, line.quantity + by)) } : line)),
    );
  }

  function remove(index: number) {
    updateLines((lines) => lines.filter((_, i) => i !== index));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const request: CheckoutRequest = {
      slug: shop.slug,
      orderType,
      table: orderType === "dine_in" ? table : null,
      pickupAt: orderType === "pickup" && later ? pickupAt : null,
      phone,
      name,
      payment,
      lines: matched.map((item) => item.line), // ids and quantities only, no prices
    };
    startTransition(async () => {
      const result = await placeOrder(request);
      if (result.ok) {
        setPlaced({ queueNumber: result.queueNumber, total: result.total, payment });
        saveCart(shop.slug, []); // the shop has it now, so empty the order on the phone
        window.scrollTo({ top: 0 });
      } else setMessage({ kind: "error", text: result.error === "closed" ? words.closed : words[result.error] });
    });
  }

  // The order is saved: show the queue number. (#12 adds a live status page.)
  if (placed) {
    return (
      <div className="flex flex-col items-center gap-3 rounded border p-6 text-center">
        <p className="text-lg font-semibold text-green-800">{words.orderPlaced}</p>
        <p className="text-sm text-gray-600">{words.yourNumber}</p>
        <p className="text-6xl font-bold" style={{ color: shop.brandColour }}>
          {placed.queueNumber}
        </p>
        <p>
          {words.total} {formatPrice(placed.total, shop.currency)}
        </p>
        <p className="text-sm text-gray-600">{words.orderPlacedHint}</p>
        {placed.payment === "khqr" && shop.khqrUrl ? (
          <>
            <Image src={shop.khqrUrl} alt="KHQR" width={240} height={240} unoptimized className="h-60 w-60 object-contain" />
            <p className="text-sm text-gray-600">{t(words.khqrHint, { shop: shop.name })}</p>
          </>
        ) : null}
        <Link href={menuLink} className="underline">
          {words.orderMore}
        </Link>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-gray-600">{words.emptyOrder}</p>
        <Link href={menuLink} className="underline">
          {words.backToMenu}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 pb-28">
      {/* 1. What is in the order */}
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{words.yourOrder}</h2>
        {dropped > 0 ? <p className="rounded bg-yellow-50 p-3 text-sm text-yellow-800">{words.someRemoved}</p> : null}
        {matched.length === 0 ? <p className="text-gray-600">{words.emptyOrder}</p> : null}
        {matched.map((item, index) => (
          <div key={index} className="flex flex-col gap-2 rounded border p-3">
            <div className="flex justify-between gap-2">
              <p className="font-semibold">{item.drinkName}</p>
              <p className="font-semibold">{formatPrice(item.price, shop.currency)}</p>
            </div>
            {item.optionNames.length > 0 ? <p className="text-sm text-gray-600">{item.optionNames.join(", ")}</p> : null}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => changeQuantity(index, -1)} aria-label={words.less} className="h-8 w-8 rounded border">
                  −
                </button>
                <span className="w-5 text-center">{item.line.quantity}</span>
                <button type="button" onClick={() => changeQuantity(index, 1)} aria-label={words.more} className="h-8 w-8 rounded border">
                  +
                </button>
              </div>
              <button type="button" onClick={() => remove(index)} className="text-sm text-red-600 underline">
                {words.remove}
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* 2. Dine-in or pickup, and when */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{words.howToGet}</legend>
        {table ? (
          <label className="flex items-center gap-2 rounded border p-2">
            <input type="radio" name="orderType" checked={orderType === "dine_in"} onChange={() => setOrderType("dine_in")} />
            {t(words.dineInOption, { table })}
          </label>
        ) : null}
        <label className="flex items-center gap-2 rounded border p-2">
          <input type="radio" name="orderType" checked={orderType === "pickup"} onChange={() => setOrderType("pickup")} />
          {words.pickupOption}
        </label>
        {orderType === "pickup" ? (
          <div className="ml-6 flex flex-col gap-2">
            <p className="text-sm font-semibold">{words.when}</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="when" checked={!later} onChange={() => setLater(false)} />
              {words.asap}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="when" checked={later} onChange={() => setLater(true)} />
              {words.setTime}
            </label>
            {later ? (
              <>
                <input
                  type="time"
                  value={pickupAt}
                  onChange={(event) => setPickupAt(event.target.value)}
                  required
                  className="w-36 rounded border p-2"
                />
                <p className="text-xs text-gray-600">{words.pickupTimeHint}</p>
              </>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      {/* 3. Contact */}
      <div className="flex flex-col gap-1">
        <label htmlFor="phone" className="font-semibold">
          {words.phone}
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="012 345 678"
          required
          className="rounded border p-2"
        />
        <p className="text-xs text-gray-600">{words.phoneHint}</p>
        <label htmlFor="name" className="mt-2 font-semibold">
          {words.yourName}
        </label>
        <input
          id="name"
          autoComplete="name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setName(event.target.value)}
          className="rounded border p-2"
        />
      </div>

      {/* 4. How to pay */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{words.payment}</legend>
        {shop.payments.map((method) => (
          <label key={method} className="flex items-center gap-2 rounded border p-2">
            <input type="radio" name="payment" checked={payment === method} onChange={() => setPayment(method)} />
            {method === "khqr" ? words.payKhqr : words.payCounter}
          </label>
        ))}
        {payment === "khqr" && shop.khqrUrl ? (
          <div className="flex flex-col items-center gap-2 rounded border p-3">
            <Image src={shop.khqrUrl} alt="KHQR" width={240} height={240} unoptimized className="h-60 w-60 object-contain" />
            <p className="text-center text-sm text-gray-600">{t(words.khqrHint, { shop: shop.name })}</p>
          </div>
        ) : null}
      </fieldset>

      {!shop.isOpen ? <p className="rounded bg-red-50 p-3 text-center text-red-700">{words.closed}</p> : null}
      {message ? (
        <p className="rounded bg-red-50 p-3 text-center text-red-700">{message.text}</p>
      ) : null}

      {/* Total and button stay at the bottom of the screen */}
      <div className="fixed inset-x-0 bottom-0 border-t bg-white p-3">
        <button
          type="submit"
          disabled={isPending || matched.length === 0 || !shop.isOpen}
          className="mx-auto flex w-full max-w-md justify-between rounded p-3 font-semibold text-white disabled:opacity-40"
          style={{ backgroundColor: shop.brandColour }}
        >
          <span>{isPending ? words.placing : words.placeOrder}</span>
          <span>
            {words.total} {formatPrice(total, shop.currency)}
          </span>
        </button>
      </div>
    </form>
  );
}
