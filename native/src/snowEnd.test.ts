import { expect, it } from "vitest";
import { campaignActive, campaignPercent, capSnowEnd, SNOW_END } from "./campaign";
import { bigWholesaleMinOrder, priceFor, wholesaleMinOrder } from "./pricing";
import { freeCardOffer } from "./cardPurchase";
import { storedBundlePrice } from "./perfumeBundle";

const cached = {
  enabled: true, name: "Снежная акция", startsAt: "2026-12-01T00:00:00+03:00", endsAt: "2027-01-01T00:00:00+03:00",
  usePromoPrices: true, freeCardMin: 3990, wholesaleMin: 5000, bigWholesaleMin: 25000, discountSteps: [{from:300000,percent:3}]
};
it("uses the Moscow cutoff only for December snow", () => {
  expect(new Date(SNOW_END).toISOString()).toBe("2026-12-31T15:30:00.000Z");
  const next = {...cached, startsAt:"2027-12-01T00:00:00+03:00", endsAt:null};
  expect(capSnowEnd(next)).toBe(next);
  const other = {...cached, name:"Другая акция"};
  expect(capSnowEnd(other)).toBe(other);
});
it("switches tariffs and eligibility at the cutoff without changing stored prices", () => {
  const campaign = capSnowEnd(cached);
  const product = {id:123,name:"Крем",quantity:1,retailPrice:4100,promoRetailPrice:4100,regularPrices:{retailPrice:5100}};
  for (const time of [SNOW_END-1,SNOW_END,SNOW_END+1]) {
    const live = time < SNOW_END;
    expect(campaignActive(campaign,time)).toBe(live);
    expect(wholesaleMinOrder(time,campaign)).toBe(5000);
    expect(bigWholesaleMinOrder(time,campaign)).toBe(live?25000:50000);
    expect(campaignPercent(campaign,300000,time)).toBe(live?3:0);
    expect(priceFor(product,"retail",time,campaign)).toBe(live?4100:5100);
    expect(freeCardOffer([product],{priceType:"retail"},time,campaign).cardPrice).toBe(live?0:990);
    expect(storedBundlePrice({giftBundleId:"placed",giftRole:"gift"})).toBe(0);
    expect(storedBundlePrice({giftBundleId:"placed",giftRole:"paid"})).toBe(999);
  }
});
