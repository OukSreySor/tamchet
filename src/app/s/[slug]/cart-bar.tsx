"use client";

// The "View order (2)" bar at the bottom of the menu. It reads the order saved on the
// phone, so it only shows once the customer has added a drink.

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { parseCart, readCartText, subscribeToCart } from "@/lib/cart";
import { t } from "@/i18n";

type Props = { slug: string; href: string; label: string; colour: string };

export function CartBar({ slug, href, label, colour }: Props) {
  // null on the server (it can't see the phone's storage), the saved text on the phone.
  const saved = useSyncExternalStore(subscribeToCart, () => readCartText(slug), () => null);
  const count = parseCart(saved).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  if (count === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 border-t bg-white p-3">
      <Link
        href={href}
        className="mx-auto block max-w-md rounded p-3 text-center font-semibold text-white"
        style={{ backgroundColor: colour }}
      >
        {t(label, { count: String(count) })}
      </Link>
    </div>
  );
}
