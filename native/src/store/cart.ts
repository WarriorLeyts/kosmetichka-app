import { unpackSnowCart } from "../snowCart";
import { snowEnded } from "../campaign";
import { autoPerfumeBundles } from "../autoPerfumeBundles";
import { PERFUME_BUNDLE_PRODUCTS } from "../perfumeBundle";
import { addPerfumeBundle, removeBundleLine } from "../perfumeBundleCart";
import { getPricingCampaign, subscribeCampaign } from "../campaignRuntime";
import { cartVariantIssue, replaceCartVariants } from "../cartAssortment";
import { cartProductSnapshot as slim, mergeCartProductPrices as withPrices } from "../cartProductSnapshot";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { persistStorage } from "./storage";
import type { CartItem, OrderItem, Product, Variant } from "../types";
import { cardProductPrice, CARD_PRICE } from "../cardPurchase";

/** > 0 while the app empties the cart for an account change (sign-out, another account): such a change
 * stays on this device and is never sent as the account's saved cart (src/cartSync.ts) */
export const cartQuiet = { n: 0 };

type CartState = {
  snowNotice: boolean;
  items: CartItem[];
  /** «Комментарий к заказу» — kept while the cart changes, cleared after checkout */
  comment: string;
  freeCardDeclinedFor: string | null;
  setFreeCardDeclined: (campaignKey: string | null) => void;
  setCardRegistration: (cartKey: string, registration: NonNullable<Product["cardRegistration"]>) => void;
  setComment: (comment: string) => void;
  addPerfumeBundle: (selected: Product[], replaceGroup?: string, packs?: number) => void;
  setBundleQuantity: (group: string, packs: number) => void;
  add: (product: Product, quantity?: number) => void;
  addVariants: (product: Product, entries: { variant: Variant; quantity: number }[]) => void;
  replaceVariants: (product: Product, entries: { variant: Variant; quantity: number }[], expected: string) => void;
  setQuantity: (cartKey: string, quantity: number) => void;
  remove: (cartKey: string) => void;
  clear: () => void;
  /** Repeat an order with the products' current data (prices, stock); returns names that were skipped. */
  repeat: (items: OrderItem[], fresh: Map<number, Product>, variantIds?: Map<string, Variant>) => string[];
  count: () => number;
  quantityOf: (cartKey: string) => number;
  /** Today's prices / stock for the products in the cart (e.g. added before signing in, when the site
   * showed only retail prices) — lines keep their quantity and variant. */
  /** `checked` — ids that were asked for: the ones missing from `fresh` are marked as no longer sold */
  refreshProducts: (fresh: Map<number, Product>, checked?: Set<number>) => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (rawSet, get) => {
      const set = (partial: Partial<CartState> | ((state: CartState) => Partial<CartState>)) => rawSet(state => {
        const next = typeof partial === "function" ? partial(state) : partial;
        return next.items ? { ...next, items: normalizeBundles(next.items) } : next;
      });
      return ({
      items: [],
      snowNotice: false,
      comment: "",
      freeCardDeclinedFor: null,
      setFreeCardDeclined: (freeCardDeclinedFor) => set({ freeCardDeclinedFor }),
      setCardRegistration: (key, registration) => set({ items: get().items.map(i => i.cartKey === key && i.cardRegistration
        ? cardProductPrice({ ...i, quantity: 1, cardRegistration: registration }, registration.free ? 0 : CARD_PRICE) : i) }),
      setComment: (comment) => set({ comment }),

      setBundleQuantity: (group, packs) => {
        const current = get().items;
        const rows = current.filter(i => i.giftBundleId === group);
        if (!rows.length || !Number.isInteger(packs)) return;
        if (packs <= 0) { set({ items: current.filter(i => i.giftBundleId !== group) }); return; }
        const required = new Map<number, number>();
        for (const row of rows) required.set(row.id, (required.get(row.id) ?? 0) + 1);
        for (const row of rows) if (row.stock != null) {
          const other = current.filter(i => i.id === row.id && i.giftBundleId !== group).reduce((s, i) => s + i.quantity, 0);
          if (packs * required.get(row.id)! + other > row.stock) return;
        }
        if (packs > 9999) return;
        set({ items: current.map(i => i.giftBundleId === group ? { ...i, quantity: packs } : i) });
      },
      addPerfumeBundle: (selected, replaceGroup, packs = 1) => {
        const key = `z26-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        set({ items: addPerfumeBundle(get().items.filter(i => !replaceGroup || i.giftBundleId !== replaceGroup), selected, getPricingCampaign(), key, packs) });
      },
      add: (product, quantity) => {
        const key = String(product.id);
        const min = Math.max(1, product.minOrderQty ?? 1);
        const step = quantity ?? min;
        const items = get().items;
        const others = items.filter(i => i.id === product.id && i.cartKey !== key).reduce((s, i) => s + i.quantity, 0);
        const cap = typeof product.stock === "number" ? Math.max(0, product.stock - others) : Infinity;
        if (cap <= 0) return;
        const existing = items.find((i) => i.cartKey === key);
        if (existing) {
          // refresh prices/stock from the latest product data, never above the stock
          set({ items: items.map((i) => (i.cartKey === key ? { ...i, ...withPrices(slim(product), i), quantity: Math.min(cap, i.quantity + step) } : i)) });
        } else {
          set({ items: [...items, { ...slim(product), cartKey: key, quantity: Math.min(cap, Math.max(min, step)) }] });
        }
      },

      addVariants: (product, entries) => {
        const items = [...get().items];
        let remaining = Math.max(0, (product.stock == null ? 9999 : Math.floor(product.stock)) - items.filter(i => i.id === product.id).reduce((s, i) => s + i.quantity, 0));
        for (const { variant, quantity: requested } of entries) {
          const quantity = Math.min(remaining, Math.max(0, Math.floor(requested)));
          if (!Number.isFinite(quantity) || quantity <= 0) continue;
          remaining -= quantity;
          const key = `${product.id}_v${variant.id}`;
          const idx = items.findIndex((i) => i.cartKey === key);
          if (idx >= 0) items[idx] = { ...items[idx], quantity: items[idx].quantity + quantity };
          else
            items.push({
              ...slim(product),
              cartKey: key,
              quantity,
              variantId: variant.id,
              variantName: variant.name,
              variantImageUrl: variant.imageUrl,
            });
        }
        set({ items });
      },

      replaceVariants: (product, entries, expected) => set({ items: replaceCartVariants(get().items, slim(product), entries, expected) }),

      setQuantity: (cartKey, quantity) => {
        if (get().items.find(i => i.cartKey === cartKey)?.giftBundleId) return;
        if (!Number.isFinite(quantity)) return;
        quantity = Math.floor(quantity);
        if (quantity <= 0) {
          set({ items: get().items.filter((i) => i.cartKey !== cartKey) });
          return;
        }
        const current = get().items.find(i => i.cartKey === cartKey);
        if (current?.stock != null) {
          const others = get().items.filter(i => i.id === current.id && i.cartKey !== cartKey).reduce((s, i) => s + i.quantity, 0);
          quantity = Math.min(quantity, Math.max(0, Math.floor(current.stock) - others));
        }
        set({ items: get().items.map((i) => (i.cartKey === cartKey ? { ...i, quantity } : i)).filter(i => i.quantity > 0) });
      },

      remove: (cartKey) => set({ items: removeBundleLine(get().items, cartKey) }),
      refreshProducts: (fresh, checked) =>
        set({
          items: get().items.map((i) => {
            if (i.cardRegistration) return i;
            const p = fresh.get(i.id);
            // asked about but not found: the product was removed from the catalogue
            if (!p) return checked?.has(i.id) ? { ...i, gone: true } : i;
            // today's stock: never more in the cart than the shop has (0 = out of stock, shown on the line)
            const stock = typeof p.stock === "number" ? p.stock : null;
            const quantity = !i.giftBundleId && stock !== null && stock > 0 ? Math.min(i.quantity, stock) : i.quantity;
            const issue = cartVariantIssue(i, p);
            const variant = !issue && p.assortmentEnabled ? p.variants?.find(v => i.variantId != null ? v.id === i.variantId : v.name === i.variantName) : undefined;
            return { ...i, ...withPrices(slim(p), i), cartKey: i.cartKey, quantity, gone: false, variantIssue: issue,
              ...(variant ? { variantId: variant.id, variantName: variant.name } : {}) };
          }),
        }),
      clear: () => set({ items: [], freeCardDeclinedFor: null }),

      repeat: (orderItems, fresh, variantIds) => {
        const items = [...get().items];
        const skipped: string[] = [];
        for (const it of orderItems) {
          if (it.giftBundleId) { if (it.giftRole === "paid") skipped.push("Набор «1+2»: выберите три аромата заново по текущим условиям"); continue; }
          const p = fresh.get(it.productId);
          // product removed or out of stock — can't be ordered again
          if (!p || (typeof p.stock === "number" && p.stock <= 0)) {
            skipped.push(it.productName + (it.variantName ? ` (${it.variantName})` : ""));
            continue;
          }
          const v = it.variantName ? variantIds?.get(`${it.productId}|${it.variantName}`) : undefined;
          // same keys as when adding from the product screen, so lines merge instead of duplicating
          const key = it.variantName ? (v ? `${it.productId}_v${v.id}` : `${it.productId}_r${it.variantName}`) : String(it.productId);
          const cap = typeof p.stock === "number" && p.stock > 0 ? p.stock : Infinity;
          const min = Math.max(1, p.minOrderQty ?? 1);
          const idx = items.findIndex((i) => i.cartKey === key);
          if (idx >= 0) {
            items[idx] = { ...items[idx], ...slim(p), quantity: Math.min(cap, items[idx].quantity + it.quantity) };
          } else {
            items.push({
              ...slim(p),
              cartKey: key,
              quantity: Math.min(cap, Math.max(min, it.quantity)),
              variantId: v?.id,
              variantName: it.variantName ?? null,
              variantImageUrl: v?.imageUrl ?? it.variantImageUrl ?? null,
            });
          }
        }
        set({ items });
        return skipped;
      },

      count: () => get().items.reduce((s, i) => s + i.quantity, 0),
      quantityOf: (cartKey) => get().items.find((i) => i.cartKey === cartKey)?.quantity ?? 0,
    });
    },
    {
      name: "kosmetichka-cart",
      storage: persistStorage,
      partialize: (s) => ({ snowNotice: s.snowNotice, items: s.items, comment: s.comment, freeCardDeclinedFor: s.freeCardDeclinedFor }),
      // saved data from an older version / a broken write: keep only lines that can be ordered
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<CartState>;
        const items = Array.isArray(p.items)
          ? p.items.filter((i) => i && typeof i.id === "number" && typeof i.cartKey === "string" && Number.isInteger(i.quantity) && i.quantity > 0)
          : current.items;
        return { ...current, items, snowNotice: !!items.length && (p.snowNotice ?? true), comment: typeof p.comment === "string" ? p.comment : current.comment,
          freeCardDeclinedFor: typeof p.freeCardDeclinedFor === "string" ? p.freeCardDeclinedFor : null };
      },
    }
  )
);

// Website, several tabs open: each tab kept its own copy of the cart and the last one to change it
// overwrote the others. A change made in another tab (the browser's `storage` event) is taken here too.
if (typeof window !== "undefined" && typeof window.addEventListener === "function" && typeof document !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === "kosmetichka-cart") void useCartStore.persist.rehydrate();
  });
}

function normalizeBundles(items: CartItem[]) {
  return autoPerfumeBundles(unpackSnowCart(items), getPricingCampaign(), item => !item.assortmentEnabled && PERFUME_BUNDLE_PRODUCTS.some(p => p.id === item.id));
}
function normalizeSavedBundles() {
  const state = useCartStore.getState();
  const items = normalizeBundles(state.items);
  const snowNotice = items.length > 0 && (state.snowNotice || !snowEnded() || items !== state.items);
  if (items !== state.items || snowNotice !== state.snowNotice) useCartStore.setState({ items, snowNotice });
}
useCartStore.subscribe(normalizeSavedBundles);
useCartStore.persist.onFinishHydration(normalizeSavedBundles);
subscribeCampaign(normalizeSavedBundles);
