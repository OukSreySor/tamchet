"use client";

// The checkout form, on the phone. It shows the saved order, lets the customer change
// quantities, choose dine-in or pickup (now or at a time), enter a phone number and
// choose how to pay. "Place order" sends only ids, quantities and order details.
// Once the shop has the order, the saved order is cleared and the customer goes to
// their live order status page.

import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SmallCup } from "@/components/cup";
import { MAX_QUANTITY } from "@/lib/builder";
import { parseCart, readCartText, saveCart, subscribeToCart, type CartLine } from "@/lib/cart";
import { MAX_NAME_LENGTH, type CheckoutRequest, type OrderType } from "@/lib/checkout";
import { cupLook } from "@/lib/cup";
import { shopLink } from "@/lib/links";
import { forgetRequestId, requestIdFor } from "@/lib/order-request";
import { formatPrice, type Currency } from "@/lib/money";
import type { PaymentMethod } from "@/lib/payment";
import { t, type Dictionary } from "@/i18n";
import { BottomBar, MAIN_BUTTON } from "../customer-ui";
import { placeOrder } from "./actions";
import type { MenuDrink } from "./menu-data";
import { matchLines } from "./order-lines";

type Props = {
  shop: {
    slug: string;
    name: string;
    currency: Currency;
    brandColour: string;
    logoUrl: string | null;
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
    <form onSubmit={submit} className="flex flex-col gap-7">
      {/* 1. What is in the order, with a picture of each cup to check */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{words.yourOrder}</h2>
        {dropped > 0 ? <p className="rounded-2xl bg-amber-100 p-3 text-sm text-amber-900">{words.someRemoved}</p> : null}
        {matched.length === 0 ? <p className="text-gray-600">{words.emptyOrder}</p> : null}
        {matched.map((item, index) => (
          <div key={index} className="flex gap-3 rounded-2xl bg-soft p-3">
            <div className="flex w-20 shrink-0 items-center justify-center rounded-xl p-2" style={{ backgroundColor: shop.brandColour }}>
              <SmallCup
                look={cupLook(item.groups, item.picks)}
                brandColour={shop.brandColour}
                logoUrl={shop.logoUrl}
                shopName={shop.name}
                className="h-24 w-full"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex justify-between gap-2 font-bold">
                <p>{item.drinkName}</p>
                <p>{formatPrice(item.price, shop.currency)}</p>
              </div>
              {item.optionNames.length > 0 ? <p className="text-sm text-gray-700">{item.optionNames.join(", ")}</p> : null}
              <div className="mt-auto flex items-center justify-between">
                <div role="group" aria-label={words.quantity} className="flex items-center rounded-full bg-white">
                  <button type="button" onClick={() => changeQuantity(index, -1)} aria-label={words.less} className="h-11 w-11 text-xl">
                    −
                  </button>
                  <span className="w-5 text-center font-bold">{item.line.quantity}</span>
                  <button type="button" onClick={() => changeQuantity(index, 1)} aria-label={words.more} className="h-11 w-11 text-xl">
                    +
                  </button>
                </div>
                <button type="button" onClick={() => remove(index)} className="min-h-11 px-2 text-sm font-medium text-red-700">
                  {words.remove}
                </button>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* 2. Dine-in or pickup, and when */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3 text-lg font-bold">{words.howToGet}</legend>
        {table ? (
          <Choice name="orderType" checked={orderType === "dine_in"} onPick={() => setOrderType("dine_in")}>
            {t(words.dineInOption, { table })}
          </Choice>
        ) : null}
        <Choice name="orderType" checked={orderType === "pickup"} onPick={() => setOrderType("pickup")}>
          {words.pickupOption}
        </Choice>
      </fieldset>
      {orderType === "pickup" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-3 text-lg font-bold">{words.when}</legend>
          <Choice name="when" checked={!later} onPick={() => setLater(false)}>
            {words.asap}
          </Choice>
          <Choice name="when" checked={later} onPick={() => setLater(true)}>
            {words.setTime}
          </Choice>
          {later ? (
            <>
              <input
                type="time"
                aria-label={words.setTime}
                value={pickupAt}
                onChange={(event) => setPickupAt(event.target.value)}
                required
                className={`${INPUT} w-40`}
              />
              <p className="text-sm text-gray-600">{words.pickupTimeHint}</p>
            </>
          ) : null}
        </fieldset>
      ) : null}

      {/* 3. Contact */}
      <div className="flex flex-col gap-2">
        <label htmlFor="phone" className="text-lg font-bold">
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
          className={INPUT}
        />
        <p className="text-sm text-gray-600">{words.phoneHint}</p>
        <label htmlFor="name" className="mt-3 text-lg font-bold">
          {words.yourName}
        </label>
        <input
          id="name"
          autoComplete="name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setName(event.target.value)}
          className={INPUT}
        />
      </div>

      {/* 4. How to pay */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3 text-lg font-bold">{words.payment}</legend>
        {shop.payments.map((method) => (
          <Choice key={method} name="payment" checked={payment === method} onPick={() => setPayment(method)}>
            {method === "khqr" ? words.payKhqr : words.payCounter}
          </Choice>
        ))}
        {/* No QR here: paying before the order is placed would leave the shop with money and no order. */}
        {payment === "khqr" ? <p className="text-sm text-gray-600">{words.khqrAfterOrder}</p> : null}
      </fieldset>

      {/* Problems show right above the button, so they are seen without scrolling */}
      <BottomBar>
        {!shop.isOpen ? <p className="rounded-2xl bg-red-50 p-3 text-center text-red-700">{words.closed}</p> : null}
        {message ? (
          <p role="alert" className="rounded-2xl bg-red-50 p-3 text-center text-red-700">
            {message.text}
          </p>
        ) : null}
        <button type="submit" disabled={isPending || matched.length === 0 || !shop.isOpen} className={MAIN_BUTTON}>
          <span>{isPending ? words.placing : words.placeOrder}</span>
          <span className="text-lg">{formatPrice(total, shop.currency)}</span>
        </button>
      </BottomBar>
    </form>
  );
}

const INPUT = "min-h-13 rounded-2xl border-2 border-gray-300 px-4 text-base";

type ChoiceProps = { name: string; checked: boolean; onPick: () => void; children: ReactNode };

// One big button in a pick-one list. Underneath it is still a normal radio button.
function Choice({ name, checked, onPick, children }: ChoiceProps) {
  return (
    <label className="relative flex min-h-13 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-soft px-4 py-2 font-medium has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-600">
      <input type="radio" name={name} checked={checked} onChange={onPick} className="sr-only" />
      {children}
      {checked ? <span aria-hidden="true">✓</span> : null}
    </label>
  );
}
