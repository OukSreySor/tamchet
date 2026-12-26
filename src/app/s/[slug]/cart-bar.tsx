"use client";

// The "View order (2)" bar at the bottom of the menu. It reads the order saved on the
// phone, so it only shows once the customer has added a drink.

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { parseCart, readCartText, subscribeToCart } from "@/lib/cart";
import { t } from "@/i18n";
import { BottomBar, MAIN_BUTTON } from "./customer-ui";

type Props = { slug: string; href: string; label: string };

export function CartBar({ slug, href, label }: Props) {
  // null on the server (it can't see the phone's storage), the saved text on the phone.
  const saved = useSyncExternalStore(subscribeToCart, () => readCartText(slug), () => null);
  const count = parseCart(saved).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  if (count === 0) return null;

  return (
    <BottomBar>
      <Link href={href} className={MAIN_BUTTON}>
        <span>{t(label, { count: String(count) })}</span>
        <span aria-hidden="true">→</span>
      </Link>
    </BottomBar>
  );
}
