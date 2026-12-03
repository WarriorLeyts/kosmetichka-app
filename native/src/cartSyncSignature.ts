import type { CartItem } from "./types";
/** Registration edits must reach the shared cart even when SKU and quantity stay unchanged. */
export const cartSyncSignature = (items: CartItem[], comment: string) => JSON.stringify([
  items.map(i => [i.cartKey, i.quantity, i.cardRegistration ?? null, i.giftBundleId ?? null, i.giftRole ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), comment,
]);
