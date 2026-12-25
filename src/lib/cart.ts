// The customer's order, kept on their phone (in the browser's storage) until checkout.
// It keeps only ids and the quantity, never a price: the server works out the price
// again when the order is saved, so a changed price on the phone can't cheat.

export type CartLine = {
  menuItemId: string;
  optionIds: string[];
  quantity: number;
};

function cartKey(slug: string) {
  return `tamchet:cart:${slug}`;
}

export function readCart(slug: string): CartLine[] {
  try {
    const saved = window.localStorage.getItem(cartKey(slug));
    const lines = saved ? JSON.parse(saved) : [];
    return Array.isArray(lines) ? lines : [];
  } catch {
    return [];
  }
}

export function addToCart(slug: string, line: CartLine) {
  const lines = readCart(slug);
  lines.push(line);
  window.localStorage.setItem(cartKey(slug), JSON.stringify(lines));
}
