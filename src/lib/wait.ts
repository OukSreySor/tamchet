// How busy the shop is and the rough wait (issue #17).
// The numbers come from the database function get_wait (supabase/012_busy_level.sql).

import { t, type Dictionary } from "@/i18n";

export type WaitInfo = {
  ordersAhead: number; waitMinutes: number; level: "quiet" | "busy" | "veryBusy";
  // true when the order is past the wait it was first given and still not ready
  late?: boolean;
};

export function levelWords(level: WaitInfo["level"], words: Dictionary): string {
  return level === "quiet" ? words.busyQuiet : level === "busy" ? words.busyBusy : words.busyVeryBusy;
}

// Green, amber or red dot for the busy level.
export function levelColour(level: WaitInfo["level"]): string {
  return level === "quiet" ? "bg-green-500" : level === "busy" ? "bg-amber-500" : "bg-red-500";
}

// For the menu page: "3 orders waiting · about 8 min".
export function shopWaitLine(wait: WaitInfo, words: Dictionary): string {
  return t(words.waitingOrders, { count: String(wait.ordersAhead), minutes: String(wait.waitMinutes) });
}

// For the status page: "2 orders before yours · about 6 min", or "You're next".
export function myWaitLine(wait: WaitInfo, words: Dictionary): string {
  const minutes = String(wait.waitMinutes);
  if (wait.ordersAhead === 0) return t(words.waitNext, { minutes });
  return t(words.waitAhead, { count: String(wait.ordersAhead), minutes });
}
