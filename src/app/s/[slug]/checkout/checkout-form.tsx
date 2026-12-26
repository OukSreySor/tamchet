"use client";

// The checkout form, on the phone. It shows the saved order, lets the customer change
// quantities, choose dine-in or pickup (now or at a time), enter a phone number and
// choose how to pay. "Place order" sends only ids, quantities and order details.
// Once the shop has the order, the saved order is cleared and the customer goes to
// their live order status page.

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_QUANTITY } from "@/lib/builder";
import { parseCart, readCartText, saveCart, subscribeToCart, type CartLine } from "@/lib/cart";
import { MAX_NAME_LENGTH, type CheckoutRequest, type OrderType } from "@/lib/checkout";
import { shopLink } from "@/lib/links";
import { forgetRequestId, requestIdFor } from "@/lib/order-request";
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
    payments: PaymentMethod[];
  };
  table: string | null; // the table from the QR code, if it exists
  menu: MenuDrink[];
  words: Dictionary;
  menuLink: string;
  keep: { table: string | null; lang: string | null }; // kept in links, like ?lang=en
};

type Message = { kind: "error"; text: string } | null;

export function CheckoutForm({ shop, table, menu, words, menuLink, keep }: Props) {
  const router = useRouter();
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
  const [isPending, startTransition] = useTransition();
  const [sent, setSent] = useState(false); // saved: on the way to the status page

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
    setMessage(null);
    const order: Omit<CheckoutRequest, "requestId"> = {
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
      let result: Awaited<ReturnType<typeof placeOrder>>;
      try {
        result = await placeOrder({ ...order, requestId: requestIdFor(order) });
      } catch (error) {
        // The signal dropped, so we can't know if the shop got it. Sending it again is safe.
        console.error("No answer after sending the order.", error);
        setMessage({ kind: "error", text: words.errorConnection });
        return;
      }
      if (result.ok) {
        setSent(true);
        forgetRequestId(shop.slug);
        saveCart(shop.slug, []); // the shop has it now, so empty the order on the phone
        router.push(shopLink(shop.slug, `/order/${result.orderId}`, keep));
      } else setMessage({ kind: "error", text: result.error === "closed" ? words.closed : words[result.error] });
    });
  }

  if (sent) return <p className="text-gray-600">{words.placing}</p>;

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
          {orderType === "dine_in" ? words.phoneOptional : words.phone}
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="012 345 678"
          required={orderType === "pickup"}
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
        {/* No QR here: paying before the order is placed would leave the shop with money and no order. */}
        {payment === "khqr" ? <p className="text-sm text-gray-600">{words.khqrAfterOrder}</p> : null}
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
