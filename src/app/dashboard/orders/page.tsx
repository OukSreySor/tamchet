// The shop's live order screen: /dashboard/orders.
// The server loads today's orders, and unfinished ones and open refunds from
// before, so an order placed just before midnight doesn't disappear. OrdersBoard (in the browser) shows them and
// reloads the list by itself when an order comes in or changes.

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { CupChoice } from "@/lib/cup";
import type { Currency } from "@/lib/money";
import { boardFilter, earlierDay, type BoardOrder } from "@/lib/order-flow";
import { ShopOpenSwitch } from "../shop-open-switch";
import { OrdersBoard } from "./orders-board";
import { t } from "@/i18n";
import { getOwnerWords } from "@/i18n/owner";
import { getOwnerLang } from "@/lib/owner-lang";
import { OwnerLangToggle } from "../../lang/owner-lang-toggle";

type Row = {
  id: string;
  order_date: string;
  queue_number: number;
  status: BoardOrder["status"];
  payment_status: BoardOrder["paymentStatus"];
  payment_method: BoardOrder["paymentMethod"];
  paid_by: BoardOrder["paidBy"];
  order_type: BoardOrder["orderType"];
  pickup_at: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  cancel_reason: string | null;
  total: number;
  created_at: string;
  paid_at: string | null;
  ready_at: string | null;
  dining_tables: { label: string } | null;
  order_items: { item_name: string; quantity: number; order_item_options: OptionRow[] }[];
};

type OptionRow = {
  id: string;
  group_name: string;
  option_name: string;
  // From supabase/015_option_order.sql. Empty when the option was already gone from the menu.
  sort_order: number;
  option_place: number | null;
  option_count: number | null;
  preview_layer: string | null;
};

function toOption(row: OptionRow): CupChoice {
  return {
    id: row.id,
    name: row.option_name,
    groupName: row.group_name,
    previewLayer: row.preview_layer ?? null,
    place: row.option_place ?? 0,
    count: row.option_count ?? 1,
    picked: true,
  };
}

async function OrdersContent() {
  await connection();
  const lang = await getOwnerLang();
  const words = getOwnerWords(lang);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shop } = await supabase.from("shops").select("id, name, logo_url, brand_color, currency, hold_minutes, is_open").eq("owner_id", user.id).maybeSingle();
  if (!shop) redirect("/dashboard");

  const now = new Date();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_date, queue_number, status, payment_status, payment_method, paid_by, order_type, pickup_at, customer_name, customer_phone, cancel_reason, total, created_at, paid_at, ready_at, dining_tables(label), order_items(item_name, quantity, order_item_options(*))",
    )
    .eq("shop_id", shop.id)
    .or(boardFilter(now))
    .order("order_date")
    .order("queue_number");
  // Say so when orders can't be loaded, or staff would think there are none. The board stays
  // on the page, so it keeps trying again by itself.
  if (error) console.error(`Could not load the orders: ${error.message}`);

  const rows = (data ?? []) as unknown as Row[];

  // Repeat no-shows: how many orders each of these phone numbers never collected (any day).
  const phones = [...new Set(rows.map((row) => row.customer_phone).filter((phone): phone is string => !!phone))];
  const noShows = new Map<string, number>();
  if (phones.length > 0) {
    const { data: missed } = await supabase
      .from("orders")
      .select("customer_phone")
      .eq("shop_id", shop.id)
      .eq("status", "not_collected")
      .in("customer_phone", phones);
    for (const order of missed ?? []) noShows.set(order.customer_phone, (noShows.get(order.customer_phone) ?? 0) + 1);
  }

  const orders: BoardOrder[] = rows.map((row) => ({
    id: row.id,
    queueNumber: row.queue_number,
    earlierDay: earlierDay(row.order_date, now),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    paidBy: row.paid_by,
    orderType: row.order_type,
    table: row.dining_tables?.label ?? null,
    pickupAt: row.pickup_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    cancelReason: row.cancel_reason,
    total: row.total,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    readyAt: row.ready_at,
    // Not counting this order itself when it is the one not collected.
    noShows: (row.customer_phone ? (noShows.get(row.customer_phone) ?? 0) : 0) - (row.status === "not_collected" ? 1 : 0),
    items: row.order_items.map((item) => ({
      name: item.item_name,
      quantity: item.quantity,
      options: item.order_item_options.toSorted((a, b) => a.sort_order - b.sort_order).map(toOption),
    })),
  }));

  return (
    <div lang={lang} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard" className="text-sm underline">
          {words.common.backToDashboard}
        </Link>
        <OwnerLangToggle lang={lang} from="/dashboard/orders" />
      </div>
      <h1 className="text-2xl font-bold">{t(words.orders.title, { shop: shop.name })}</h1>
      <ShopOpenSwitch isOpen={shop.is_open} from="/dashboard/orders" words={words} />
      {error ? <p className="rounded bg-red-50 p-3 font-semibold text-red-700">{words.errors.reload}</p> : null}
      <OrdersBoard
        shop={{ id: shop.id, name: shop.name, currency: shop.currency as Currency, brandColour: shop.brand_color, logoUrl: shop.logo_url }}
        holdMinutes={shop.hold_minutes}
        orders={orders}
        words={words}
      />
    </div>
  );
}

export default function OrdersPage() {
  return (
    // Light page with dark text even in dark mode, so the screen stays easy to read at the counter.
    <div className="min-h-screen bg-white text-gray-900" style={{ colorScheme: "light" }}>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
        <Suspense fallback={<p className="text-gray-500">…</p>}>
          <OrdersContent />
        </Suspense>
      </main>
    </div>
  );
}
