import type { Product } from "./types";
import { campaignActive, type Campaign } from "./campaign";
import { getPricingCampaign } from "./campaignRuntime";
import { priceFor } from "./pricing";
export const CARD_PRICE = 990;
export const CARD_PRODUCT_NAME = "Карта Косметичка";
export const cardPromotionKey = (campaign: Campaign) => JSON.stringify([campaign.startsAt, campaign.endsAt, campaign.freeCardMin]);

export function freeCardOffer(items: (Product & { quantity?: number })[], customer: { priceType?: string | null; hasCard?: boolean; canPurchaseCard?: boolean } | null, now = Date.now(), campaign = getPricingCampaign()) {
  const threshold = Number(campaign.freeCardMin ?? 0);
  const active = Number.isFinite(threshold) && threshold > 0 && campaignActive(campaign, now);
  const qualifyingSubtotal = items.reduce((sum, item) => item.cardRegistration || typeof item.name === "string" && item.name.trim().toLowerCase() === CARD_PRODUCT_NAME.toLowerCase()
    ? sum : sum + priceFor(item, "retail", now, campaign) * Math.max(0, item.quantity ?? 1), 0);
  const eligible = active && !!customer && ["retail", "discount"].includes(customer.priceType ?? "") && customer.canPurchaseCard !== false && !customer.hasCard && qualifyingSubtotal > threshold;
  return { eligible, threshold: active ? threshold : null, qualifyingSubtotal, cardPrice: eligible ? 0 : CARD_PRICE };
}
export function cardProductPrice<T extends Product>(product: T, price: number): T {
  return { ...product, retailPrice: price, discountPrice: price, wholesalePrice: price, bigWholesalePrice: price,
    regularPrices: { retailPrice: price, discountPrice: price, wholesalePrice: price, bigWholesalePrice: price },
    promoRetailPrice: null, promoDiscountPrice: null, promoWholesalePrice: null, promoBigWholesalePrice: null };
}
export function cardRegistrationError(registration?: Product["cardRegistration"], now = new Date()): string | null {
  const name = typeof registration?.fullName === "string" ? registration.fullName.replace(/\s+/g, " ").trim() : "";
  if (name.length < 5 || name.length > 200 || name.split(" ").length < 2 || /[\r\n\x00-\x1f]/.test(registration?.fullName ?? "")) return "Укажите ФИО владельца карты";
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(registration?.birthDate ?? "");
  if (!m) return "Укажите дату рождения в формате ДД.ММ.ГГГГ";
  const [day, month, year] = m.slice(1).map(Number), date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || year < now.getUTCFullYear() - 120 || date > now ? "Проверьте дату рождения" : null;
}
/** A cart-only entitlement. Never persist it in the customer's account. */
export function cardPricingCustomer<T extends { priceType?: string | null; hasCard?: boolean; canPurchaseCard?: boolean }>(items: Product[], customer: T | null): T | null {
  return !!customer && ["retail", "discount"].includes(customer.priceType ?? "") && customer.canPurchaseCard !== false && !customer.hasCard && items.some((i) => i.cardRegistration)
    ? { ...customer, hasCard: true } : customer;
}
