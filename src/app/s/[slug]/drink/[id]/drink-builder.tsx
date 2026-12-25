"use client";

// The part of the builder that changes as the customer taps. Everything here runs on the
// phone: picks, the cup picture and the price. Nothing is sent to the server yet.

import { useState } from "react";
import Link from "next/link";
import {
  MAX_QUANTITY,
  defaultPicks,
  groupProblem,
  linePrice,
  pickedOptionIds,
  picksAreValid,
  togglePick,
  type BuilderGroup,
} from "@/lib/builder";
import { addToCart } from "@/lib/cart";
import { formatPrice, type Currency } from "@/lib/money";
import { t, type Dictionary } from "@/i18n";
import { CupPreview } from "./cup-preview";

type Props = {
  shop: { slug: string; name: string; currency: Currency; brandColour: string; logoUrl: string | null; isOpen: boolean };
  drink: { id: string; name: string; description: string | null; basePrice: number };
  groups: BuilderGroup[];
  words: Dictionary;
  checkoutLink: string;
};

// The small line under a group's name: "Pick 1", "Pick 1 to 2", "Optional, up to 3".
function groupRule(group: BuilderGroup, words: Dictionary) {
  if (group.min_select === group.max_select) return t(words.mustPick, { n: String(group.min_select) });
  if (group.min_select === 0) return t(words.optionalUpTo, { max: String(group.max_select) });
  return t(words.pickRange, { min: String(group.min_select), max: String(group.max_select) });
}

export function DrinkBuilder({ shop, drink, groups, words, checkoutLink }: Props) {
  const [picks, setPicks] = useState(() => defaultPicks(groups));
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const total = linePrice(drink.basePrice, groups, picks, quantity);
  const valid = picksAreValid(groups, picks);

  function tap(group: BuilderGroup, optionId: string) {
    setPicks((current) => togglePick(current, group, optionId));
    setAdded(false);
  }

  function changeQuantity(by: number) {
    setQuantity((current) => Math.min(MAX_QUANTITY, Math.max(1, current + by)));
    setAdded(false);
  }

  function add() {
    if (!valid || !shop.isOpen) return;
    addToCart(shop.slug, { menuItemId: drink.id, optionIds: pickedOptionIds(groups, picks), quantity });
    setAdded(true);
  }

  return (
    <div className="flex flex-col gap-4 pb-28">
      <CupPreview groups={groups} picks={picks} brandColour={shop.brandColour} logoUrl={shop.logoUrl} shopName={shop.name} />

      <div>
        <h1 className="text-xl font-bold">{drink.name}</h1>
        {drink.description ? <p className="text-sm text-gray-600">{drink.description}</p> : null}
        <p className="font-semibold">{formatPrice(drink.basePrice, shop.currency)}</p>
      </div>

      {groups.map((group) => {
        const picked = picks[group.id] ?? [];
        const problem = groupProblem(group, picked);
        const full = group.max_select > 1 && picked.length >= group.max_select;
        return (
          <fieldset key={group.id} className="rounded border p-3">
            <legend className="px-1 font-semibold">{group.name}</legend>
            <p className={`mb-2 text-sm ${problem ? "text-red-600" : "text-gray-600"}`}>
              {problem === "tooFew" ? t(words.tooFew, { n: String(group.min_select) }) : groupRule(group, words)}
            </p>
            <div className="flex flex-col gap-2">
              {group.options.map((option) => {
                const isPicked = picked.includes(option.id);
                return (
                  <label
                    key={option.id}
                    className={`flex items-center gap-3 rounded border p-2 ${isPicked ? "border-black bg-gray-50" : ""} ${
                      full && !isPicked ? "opacity-40" : ""
                    }`}
                  >
                    <input
                      type={group.max_select === 1 ? "radio" : "checkbox"}
                      name={group.id}
                      checked={isPicked}
                      disabled={full && !isPicked}
                      onChange={() => tap(group, option.id)}
                      onClick={() => {
                        // A radio button doesn't fire onChange when tapped again, so clearing
                        // an optional one-choice group is handled here.
                        if (group.max_select === 1 && isPicked && group.min_select === 0) tap(group, option.id);
                      }}
                    />
                    <span className="flex-1">{option.name}</span>
                    {option.extra_price > 0 ? (
                      <span className="text-sm text-gray-600">+{formatPrice(option.extra_price, shop.currency)}</span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <div className="flex items-center justify-between">
        <span className="font-semibold">{words.quantity}</span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => changeQuantity(-1)} aria-label={words.less} className="h-9 w-9 rounded border text-lg">
            −
          </button>
          <span className="w-6 text-center">{quantity}</span>
          <button type="button" onClick={() => changeQuantity(1)} aria-label={words.more} className="h-9 w-9 rounded border text-lg">
            +
          </button>
        </div>
      </div>

      {!shop.isOpen ? <p className="rounded bg-red-50 p-3 text-center text-red-700">{words.closed}</p> : null}
      {added ? (
        <p className="rounded bg-green-50 p-3 text-center text-green-800">
          {words.added}{" "}
          <Link href={checkoutLink} className="underline">
            {words.viewOrderShort}
          </Link>
        </p>
      ) : null}

      {/* The total and button stay at the bottom of the screen while scrolling */}
      <div className="fixed inset-x-0 bottom-0 border-t bg-white p-3">
        <div className="mx-auto flex max-w-md flex-col gap-1">
          {!valid ? <p className="text-center text-sm text-red-600">{words.finishChoices}</p> : null}
          <button
            type="button"
            onClick={add}
            disabled={!valid || !shop.isOpen}
            className="flex justify-between rounded p-3 font-semibold text-white disabled:opacity-40"
            style={{ backgroundColor: shop.brandColour }}
          >
            <span>{words.addToOrder}</span>
            <span>
              {words.total} {formatPrice(total, shop.currency)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
