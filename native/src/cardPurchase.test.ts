import { describe, expect, it } from "vitest";
import { cardPricingCustomer, cardProductPrice, cardRegistrationError, freeCardOffer } from "./cardPurchase";
import { calculateCart } from "./pricing";
import { cartProductSnapshot } from "./cartProductSnapshot";
const customer = { priceType: "retail", hasCard: false };
const goods = { id: 1, name: "Товар", retailPrice: 1200, discountPrice: 1000, quantity: 2 };
const card = { id: 2, name: "Карта Косметичка", retailPrice: 990, discountPrice: 990, quantity: 1, cardRegistration: { fullName: "Иванова Анна", birthDate: "01.01.1990" } };
describe("card purchase cart", () => {
  it("adds and removes the cart entitlement without changing the real customer", () => {
    const items = [goods, card];
    expect(calculateCart([goods], cardPricingCustomer([goods], customer)).total).toBe(2400);
    expect(calculateCart(items, cardPricingCustomer(items, customer)).total).toBe(2990);
    expect(calculateCart([goods], cardPricingCustomer([goods], customer)).total).toBe(2400);
    expect(customer.hasCard).toBe(false);
  });
  it("supports buying just the card and keeps registration through the cart snapshot", () => {
    const saved = { ...cartProductSnapshot(card), quantity: 1 };
    expect(saved.cardRegistration).toEqual(card.cardRegistration);
    expect(calculateCart([saved], cardPricingCustomer([saved], customer)).total).toBe(990);
  });
  it("removing the purchase preserves an already active discount card", () => {
    const existing = { ...customer, hasCard: true };
    expect(calculateCart([goods], cardPricingCustomer([goods], existing)).total).toBe(2000);
  });
});

const campaign = { enabled: true, name: "Декабрь", startsAt: "2026-12-01T00:00:00+03:00", endsAt: "2027-01-01T00:00:00+03:00", usePromoPrices: true, wholesaleMin: 5000, bigWholesaleMin: 25000, discountSteps: [], freeCardMin: 3990 };
const now = Date.parse("2026-12-01T12:00:00+03:00");
const offer = (price: number, who = customer) => freeCardOffer([{ ...goods, retailPrice: price, quantity: 1 }], who, now, campaign);
describe("December free card", () => {
  it("qualifies strictly above 3990 and keeps a 4200-to-3700 order free", () => {
    expect(offer(3990).eligible).toBe(false); expect(offer(3991).cardPrice).toBe(0);
    const basket = [{ ...goods, retailPrice: 4200, discountPrice: 3700, quantity: 1 }, cardProductPrice({ ...card, cardRegistration: { ...card.cardRegistration, free: true as const } }, 0)];
    expect(freeCardOffer(basket, customer, now, campaign)).toMatchObject({ eligible: true, qualifyingSubtotal: 4200 });
    expect(calculateCart(basket, cardPricingCustomer(basket, customer), now, campaign).total).toBe(3700);
    expect(customer.hasCard).toBe(false);
  });
  it("excludes card cost and respects current promotion retail prices", () => {
    expect(freeCardOffer([{ ...goods, retailPrice: 3500, quantity: 1 }, card], customer, now, campaign).eligible).toBe(false);
    expect(freeCardOffer([{ ...goods, retailPrice: 5000, regularPrices: { retailPrice: 5000 }, promoRetailPrice: 3500, quantity: 1 }], customer, now, campaign).eligible).toBe(false);
  });
  it.each([null, { priceType: "wholesale", hasCard: false }, { priceType: "franchise", hasCard: false }, { priceType: "retail", hasCard: true }])("excludes non-eligible accounts %j", who => {
    expect(freeCardOffer([{ ...goods, retailPrice: 5000, quantity: 1 }], who, now, campaign).eligible).toBe(false);
  });
  it("expires at Moscow midnight and needs an explicit gift setting", () => {
    expect(freeCardOffer([{ ...goods, retailPrice: 5000 }], customer, Date.parse(campaign.endsAt), campaign).eligible).toBe(false);
    expect(freeCardOffer([{ ...goods, retailPrice: 5000 }], customer, now, { ...campaign, freeCardMin: null }).eligible).toBe(false);
  });
  it("zeroes regular and promo snapshots and keeps the free marker when saved", () => {
    const gift = cardProductPrice({ ...card, regularPrices: { retailPrice: 990 }, promoRetailPrice: 500, cardRegistration: { ...card.cardRegistration, free: true as const } }, 0);
    const saved = cartProductSnapshot(gift);
    expect(saved.regularPrices?.retailPrice).toBe(0); expect(saved.promoRetailPrice).toBeNull();
    expect(saved.cardRegistration?.free).toBe(true);
    expect(calculateCart([{ ...saved, quantity: 1 }], customer, now, campaign).total).toBe(0);
  });
  it("requires real owner details only at checkout", () => {
    expect(cardRegistrationError({ fullName: "Анна Иванова", birthDate: "" })).toBeTruthy();
    expect(cardRegistrationError({ fullName: "Анна Иванова", birthDate: "31.02.1990" })).toBeTruthy();
    expect(cardRegistrationError({ fullName: "Анна Иванова", birthDate: "03.02.1990" })).toBeNull();
  });
});

it("an ordered card blocks another gift without activating discount prices in later orders", () => {
 const pending = { ...customer, canPurchaseCard: false, cardPurchaseOrderId: 7 };
 const basket = [{ ...goods, retailPrice: 4200, discountPrice: 3700, quantity: 1 }];
 expect(freeCardOffer(basket, pending, now, campaign).eligible).toBe(false);
 expect(calculateCart(basket, cardPricingCustomer(basket, pending), now, campaign).total).toBe(4200);
 expect(pending.hasCard).toBe(false);
});
