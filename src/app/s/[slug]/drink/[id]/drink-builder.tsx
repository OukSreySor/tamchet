"use client";

// The part of the builder that changes as the customer taps. Everything here runs on the
// phone: picks, the cup picture and the price. Nothing is sent to the server yet.
// One question shows at a time. The tabs and the labels on the cup both switch it.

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
  type Picks,
} from "@/lib/builder";
import { addToCart } from "@/lib/cart";
import { DARK_INK, LIGHT_INK, inkOn } from "@/lib/colour";
import { formatPrice, type Currency } from "@/lib/money";
import { t, type Dictionary } from "@/i18n";
import { CupStage } from "./cup-stage";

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

function hasProblem(group: BuilderGroup, picks: Picks) {
  return groupProblem(group, picks[group.id] ?? []) !== null;
}

export function DrinkBuilder({ shop, drink, groups, words, checkoutLink }: Props) {
  const [picks, setPicks] = useState(() => defaultPicks(groups));
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [openId, setOpenId] = useState<string | undefined>(groups[0]?.id);

  const total = linePrice(drink.basePrice, groups, picks, quantity);
  const valid = picksAreValid(groups, picks);
  const open = groups.find((group) => group.id === openId);

  function tap(group: BuilderGroup, optionId: string) {
    setPicks((current) => togglePick(current, group, optionId));
    setAdded(false);
  }

  function changeQuantity(by: number) {
    setQuantity((current) => Math.min(MAX_QUANTITY, Math.max(1, current + by)));
    setAdded(false);
  }

  function add() {
    if (!shop.isOpen) return;
    if (!valid) {
      // Only one question shows at a time, so open the one that still needs an answer.
      setOpenId(groups.find((group) => hasProblem(group, picks))?.id);
      return;
    }
    addToCart(shop.slug, { menuItemId: drink.id, optionIds: pickedOptionIds(groups, picks), quantity });
    setAdded(true);
  }

  return (
    <>
      <div className="mx-auto w-full max-w-md px-4 pb-5" style={{ color: inkOn(shop.brandColour) }}>
        <h1 className="text-center text-2xl leading-normal font-bold">{drink.name}</h1>
        {drink.description ? <p className="text-center text-sm">{drink.description}</p> : null}
        <CupStage
          groups={groups}
          picks={picks}
          openId={openId}
          onOpen={setOpenId}
          shop={shop}
          ink={inkOn(shop.brandColour)}
          drinkName={drink.name}
          noneWord={words.nonePicked}
        />
      </div>

      <div className="flex-1 rounded-t-3xl bg-white">
        <div className="mx-auto flex max-w-md flex-col gap-3 px-4 pt-2 pb-36">
          {groups.length > 1 ? (
            <div className="flex overflow-x-auto">
              {groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setOpenId(group.id)}
                  aria-pressed={group.id === openId}
                  className={`min-h-12 flex-1 border-b-3 px-3 whitespace-nowrap ${
                    group.id === openId ? "border-gray-900 font-bold" : "border-transparent text-gray-600"
                  }`}
                >
                  {group.name}
                  {hasProblem(group, picks) ? <span className="text-red-600"> •</span> : null}
                </button>
              ))}
            </div>
          ) : null}

          {open ? (
            <Question key={open.id} group={open} picked={picks[open.id] ?? []} currency={shop.currency} words={words} onTap={tap} />
          ) : null}
          {!shop.isOpen ? <p className="rounded-2xl bg-red-50 p-3 text-center text-red-700">{words.closed}</p> : null}
        </div>
      </div>

      {/* Quantity and the button stay at the bottom of the screen while scrolling */}
      <div className="fixed inset-x-0 bottom-0 bg-white pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col gap-2 px-4">
          <div aria-live="polite">
            {added ? (
              <p className="rounded-2xl bg-green-50 p-2 text-center text-green-800">
                {words.added}{" "}
                <Link href={checkoutLink} className="font-semibold underline">
                  {words.viewOrderShort}
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <div role="group" aria-label={words.quantity} className="flex items-center rounded-full border-2 border-gray-200">
              <button type="button" onClick={() => changeQuantity(-1)} aria-label={words.less} className="h-12 w-11 text-xl">
                −
              </button>
              <span className="w-6 text-center font-bold">{quantity}</span>
              <button type="button" onClick={() => changeQuantity(1)} aria-label={words.more} className="h-12 w-11 text-xl">
                +
              </button>
            </div>
            <button
              type="button"
              onClick={add}
              disabled={!shop.isOpen}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full px-5 font-bold disabled:opacity-40"
              style={{ backgroundColor: DARK_INK, color: LIGHT_INK }}
            >
              <span className="text-left text-sm">{words.addToOrder}</span>
              <span className="text-lg">{formatPrice(total, shop.currency)}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

type QuestionProps = {
  group: BuilderGroup;
  picked: string[];
  currency: Currency;
  words: Dictionary;
  onTap: (group: BuilderGroup, optionId: string) => void;
};

// One group of options, shown as big buttons.
function Question({ group, picked, currency, words, onTap }: QuestionProps) {
  const problem = groupProblem(group, picked);
  const full = group.max_select > 1 && picked.length >= group.max_select;
  return (
    <fieldset>
      <legend className="sr-only">{group.name}</legend>
      <p className={`mb-2 text-sm ${problem ? "text-red-600" : "text-gray-600"}`}>
        {problem === "tooFew" ? t(words.tooFew, { n: String(group.min_select) }) : groupRule(group, words)}
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-2">
        {group.options.map((option) => {
          const isPicked = picked.includes(option.id);
          return (
            <label
              key={option.id}
              className={`relative flex min-h-18 cursor-pointer flex-col items-center justify-center rounded-2xl p-2 text-center has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-600 ${
                full && !isPicked ? "opacity-40" : ""
              }`}
              style={isPicked ? { backgroundColor: DARK_INK, color: LIGHT_INK } : { backgroundColor: "#f4f1ef" }}
            >
              <input
                type={group.max_select === 1 ? "radio" : "checkbox"}
                name={group.id}
                checked={isPicked}
                disabled={full && !isPicked}
                className="sr-only"
                onChange={() => onTap(group, option.id)}
                onClick={() => {
                  // A radio button doesn't fire onChange when tapped again, so clearing
                  // an optional one-choice group is handled here.
                  if (group.max_select === 1 && isPicked && group.min_select === 0) onTap(group, option.id);
                }}
              />
              <span className="font-semibold">{option.name}</span>
              {option.extra_price > 0 ? <span className="text-sm">+{formatPrice(option.extra_price, currency)}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
