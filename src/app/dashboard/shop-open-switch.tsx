// The open/closed switch, on the dashboard and the order screen. A closed shop still
// shows its menu, but the database refuses new orders (supabase/007_place_order.sql).

import type { OwnerWords } from "@/i18n/owner";
import { setShopOpen } from "./actions";

type Props = { isOpen: boolean; from: "/dashboard" | "/dashboard/orders"; words: OwnerWords };

export function ShopOpenSwitch({ isOpen, from, words }: Props) {
  return (
    <form
      action={setShopOpen}
      className={`flex items-center justify-between gap-3 rounded-lg border-2 p-3 text-gray-900 ${
        isOpen ? "border-green-600 bg-green-50" : "border-red-600 bg-red-50"
      }`}
    >
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="open" value={String(!isOpen)} />
      <div>
        <p className="font-bold">{isOpen ? words.shopOpen.open : words.shopOpen.closed}</p>
        <p className="text-sm text-gray-700">{isOpen ? words.shopOpen.openHelp : words.shopOpen.closedHelp}</p>
      </div>
      <button className={`shrink-0 rounded px-4 py-3 font-semibold text-white ${isOpen ? "bg-red-600" : "bg-green-700"}`}>
        {isOpen ? words.shopOpen.closeButton : words.shopOpen.openButton}
      </button>
    </form>
  );
}
