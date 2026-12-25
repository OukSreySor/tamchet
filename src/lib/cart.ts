// The customer's order, kept on their phone (in the browser's storage) until checkout.
// It keeps only ids and the quantity, never a price: the server works out the price
// again when the order is saved, so a changed price on the phone can't cheat.

export type CartLine = {
  menuItemId: string;
  optionIds: string[];
  quantity: number;
};

// Pages listen for this so the "View order" bar updates straight away.
const CART_CHANGED = "tamchet:cart-changed";

function cartKey(slug: string) {
  return `tamchet:cart:${slug}`;
}

export function readCart(slug: string): CartLine[] {
  return parseCart(readCartText(slug));
}

// The saved text as it is. React compares this to know when the cart changed.
export function readCartText(slug: string): string | null {
  try {
    return window.localStorage.getItem(cartKey(slug));
  } catch {
    return null;
  }
}

export function parseCart(text: string | null): CartLine[] {
  try {
    const lines = text ? JSON.parse(text) : [];
    return Array.isArray(lines) ? lines : [];
  } catch {
    return [];
  }
}

export function saveCart(slug: string, lines: CartLine[]) {
  if (lines.length === 0) window.localStorage.removeItem(cartKey(slug));
  else window.localStorage.setItem(cartKey(slug), JSON.stringify(lines));
  window.dispatchEvent(new Event(CART_CHANGED));
}

export function addToCart(slug: string, line: CartLine) {
  saveCart(slug, [...readCart(slug), line]);
}

// For React's useSyncExternalStore: calls back when this tab or another tab changes the cart.
export function subscribeToCart(callback: () => void) {
  window.addEventListener(CART_CHANGED, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CART_CHANGED, callback);
    window.removeEventListener("storage", callback);
  };
}
