import { snowEnded } from "./campaign";
import { PERFUME_BUNDLE_PRODUCTS } from "./perfumeBundle";
import type { CartItem } from "./types";

/** Only mutable carts. Never change the paid/gift lines stored on an order. */
export function unpackSnowCart(items: CartItem[], now = Date.now()): CartItem[] {
  if (!snowEnded(now) || !items.some(i => i.giftBundleId)) return items;
  const lines = new Map<string, CartItem>();
  for (const item of items) {
    const bottle = item.giftBundleId && PERFUME_BUNDLE_PRODUCTS.some(p => p.id === item.id);
    const line = bottle ? { ...item, cartKey: String(item.id) } : item;
    if (bottle) {
      delete line.giftBundleId;
      delete line.giftRole;
    }
    const previous = lines.get(line.cartKey);
    lines.set(line.cartKey, previous ? { ...line, quantity: previous.quantity + line.quantity } : line);
  }
  return lines.size === items.length && items.every(i => lines.get(i.cartKey) === i) ? items : [...lines.values()];
}
