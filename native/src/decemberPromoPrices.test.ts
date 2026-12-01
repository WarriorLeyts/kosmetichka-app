import { afterEach, describe, expect, it } from "vitest";
import { setPricingCampaign } from "./campaignRuntime";
import { LEGACY_CAMPAIGN } from "./campaign";
import { priceFor, cleanPromoSnapshot } from "./pricing";
import { retailPricePromotion } from "./retailPricePromotion";
import { wholesalePriceComparison } from "./wholesalePricePanels";
import { cartProductSnapshot, mergeCartProductPrices } from "./cartProductSnapshot";
import type { Product } from "./types";

const campaign={...LEGACY_CAMPAIGN,name:"Декабрь",startsAt:"2026-12-01T00:00:00+03:00",endsAt:"2027-01-01T00:00:00+03:00"};
const now=Date.parse("2026-12-10T12:00:00+03:00");
const p:Product={id:1,name:"Товар",retailPrice:300,discountPrice:250,promoRetailPrice:300,promoDiscountPrice:250,promoWholesalePrice:200,promoBigWholesalePrice:180,regularPrices:{retailPrice:500,discountPrice:450,wholesalePrice:350,bigWholesalePrice:320,franchisePrice:150}};
afterEach(()=>setPricingCampaign(LEGACY_CAMPAIGN));
describe("December promotional card tariff",()=>{
  it("keeps all customer tariffs distinct and expires at Moscow midnight",()=>{
    setPricingCampaign(campaign);
    expect(["retail","discount","guest","wholesale","big_wholesale","franchise"].map(t=>priceFor(p,t as Parameters<typeof priceFor>[1],now))).toEqual([300,250,250,200,180,150]);
    expect(priceFor(p,"discount",Date.parse(campaign.endsAt))).toBe(450);
    expect(priceFor({...p,promoDiscountPrice:null},"discount",now)).toBe(300);
  });
  it("saves and withdraws the dedicated tariff in persisted carts",()=>{
    expect(cartProductSnapshot(p).promoDiscountPrice).toBe(250);
    expect(cleanPromoSnapshot({promoDiscountPrice:250,arbitrary:true})).toEqual({promoDiscountPrice:250});
    expect(mergeCartProductPrices({...p,promoDiscountPrice:null},p).promoDiscountPrice).toBeNull();
  });
  it("compares retail and card promotions with their own old prices",()=>{
    setPricingCampaign(campaign);
    expect(retailPricePromotion(p,{priceType:"retail"},now)).toMatchObject({price:300,retailSaving:200,cardSaving:200,tariffs:{retail:300,card:250}});
    expect(retailPricePromotion(p,{priceType:"retail",hasCard:true},now)?.price).toBe(250);
    const cells=wholesalePriceComparison(p,{priceType:"wholesale"},now,true)!.cells;
    expect(cells.map(c=>c.value)).toEqual([250,200,180,300]);
    expect(cells.map(c=>c.oldValue)).toEqual([450,350,320,500]);
  });
});
