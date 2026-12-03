import { PERFUME_BUNDLE_PRODUCTS, perfumeBundleActive } from "./perfumeBundle";
import { cartProductSnapshot } from "./cartProductSnapshot";
import type { Campaign } from "./campaign";
import type { Product, CartItem } from "./types";
export function addPerfumeBundle(items: CartItem[], selected: Product[], campaign: Campaign, key: string, packs = 1): CartItem[] {
  if (!perfumeBundleActive(campaign)) throw new Error("Акция завершена.");
  if (!Number.isInteger(packs) || packs < 1 || packs > 9999) throw new Error("Укажите количество наборов от 1 до 9999.");
  if (selected.length !== 3 || selected.some(p => !PERFUME_BUNDLE_PRODUCTS.some(x => x.id === p.id))) throw new Error("Выберите ровно три акционных аромата.");
  const wanted = new Map<number, number>();
  for (const p of selected) wanted.set(p.id, (wanted.get(p.id) ?? 0) + packs);
  for (const p of selected) {
    const already = items.filter(i => i.id === p.id).reduce((s, i) => s + i.quantity, 0);
    if (p.stock != null && already + wanted.get(p.id)! > p.stock) throw new Error(`«${p.name}»: недостаточно в наличии. Выберите другой аромат.`);
  }
  return [...items, ...selected.map((p, slot): CartItem => ({ ...cartProductSnapshot(p), cartKey: `${key}-${slot}`, quantity: packs, giftBundleId: key, giftRole: slot === 0 ? "paid" : "gift" }))];
}
export function removeBundleLine(items: CartItem[], cartKey: string) {
  const group = items.find(i => i.cartKey === cartKey)?.giftBundleId;
  return items.filter(i => group ? i.giftBundleId !== group : i.cartKey !== cartKey);
}
