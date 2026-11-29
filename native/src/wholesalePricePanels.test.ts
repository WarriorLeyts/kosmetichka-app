import { describe, expect, it } from "vitest";
import { wholesalePricePanels, wholesalePriceComparison } from "./wholesalePricePanels";
import type { Product } from "./types";

const during = Date.parse("2026-11-15T12:00:00+03:00");
const product: Product = {
  id: 1, name: "Test", retailPrice: 399, discountPrice: 399, wholesalePrice: 168, bigWholesalePrice: 160,
  promoWholesalePrice: 168, promoBigWholesalePrice: 160,
  regularPrices: { retailPrice: 490, discountPrice: 440, wholesalePrice: 190, bigWholesalePrice: 180 },
};
const opt = { priceType: "wholesale" };

describe("wholesale old and promotional price pills", () => {
  it("uses ordinary 1C prices above and matching promotion prices below", () => {
    const p = wholesalePricePanels(product, opt, during)!;
    expect(p.regular.map(r => r.label)).toEqual(["Скидка", "Опт", "Кр. опт"]);
    expect(p.regular.map(r => r.value)).toEqual([440, 190, 180]);
    expect(p.promotion?.map(r => r.label)).toEqual(["Скидка", "Акция опт", "Акция крупный опт"]);
    expect(p.promotion?.map(r => r.value)).toEqual([440, 168, 160]);
  });
  it("shows the same three columns for customers assigned big wholesale", () => {
    const p = wholesalePricePanels(product, { priceType: "big_wholesale" }, during)!;
    expect(p.regular).toHaveLength(3);
    expect(p.promotion).toHaveLength(3);
    expect(p.promotion?.map(r => r.key)).toEqual(p.regular.map(r => r.key));
  });
  it("does not change retail or guest price panels", () => {
    for (const customer of [null, { priceType: "retail" }, { priceType: "retail", hasCard: true }, { priceType: "discount" }]) {
      expect(wholesalePricePanels(product, customer, during)).toBeNull();
    }
  });
  it("does not invent an action price when only one promotional tariff exists", () => {
    const p = wholesalePricePanels({ ...product, promoBigWholesalePrice: null }, opt, during)!;
    expect(p.promotion?.map(r => r.value)).toEqual([440, 168, null]);
  });
  it("keeps just the ordinary pill when promotional prices are missing, zero or invalid", () => {
    for (const value of [undefined, null, 0, -1, NaN, Infinity]) {
      expect(wholesalePricePanels({ ...product, promoWholesalePrice: value, promoBigWholesalePrice: value }, opt, during)?.promotion).toBeNull();
    }
  });
  it("does not show the promotional pill outside the promotion dates", () => {
    expect(wholesalePricePanels(product, opt, Date.parse("2026-11-12T23:59:59.999+03:00"))?.promotion).toBeNull();
    expect(wholesalePricePanels(product, opt, Date.parse("2026-12-01T00:00:00+03:00"))?.promotion).toBeNull();
  });
  it("preserves the ordinary fallback chain for products with no wholesale price", () => {
    const p = wholesalePricePanels({ id: 2, name: "Legacy", retailPrice: 490 }, opt, during)!;
    expect(p.regular.map(r => r.value)).toEqual([490, 490, 490]);
    expect(p.promotion).toBeNull();
  });
});

describe("compact promotion comparison", () => {
  it("shows exact Ollin savings and leaves the discount tariff unchanged", () => {
    const p = wholesalePriceComparison({ ...product, promoWholesalePrice: 426, promoBigWholesalePrice: 426,
      regularPrices: { discountPrice: 580, wholesalePrice: 473, bigWholesalePrice: 460 } }, opt, during)!;
    expect(p.onSale).toBe(true);
    expect(p.cells.map(c => [c.value, c.oldValue, c.saving])).toEqual([[580, null, 0], [426, 473, 47], [426, 460, 34]]);
  });
  it("uses the ordinary tariff when its promo is absent, without invented savings", () => {
    const p = wholesalePriceComparison({ ...product, promoBigWholesalePrice: null }, opt, during)!;
    expect(p.cells[2]).toMatchObject({ value: 180, oldValue: null, saving: 0 });
  });
  it("does not claim a discount for equal, increased, or missing ordinary prices", () => {
    const p = wholesalePriceComparison({ ...product, promoWholesalePrice: 190, promoBigWholesalePrice: 200 }, opt, during)!;
    expect(p.onSale).toBe(false);
    expect(p.cells.every(c => c.oldValue === null && c.saving === 0)).toBe(true);
    expect(wholesalePriceComparison({ id: 2, name: "Test", promoWholesalePrice: 99 }, opt, during)?.onSale).toBe(false);
  });
  it("hides savings outside campaign dates and from retail customers", () => {
    expect(wholesalePriceComparison(product, opt, Date.parse("2026-12-01T00:00:00+03:00"))?.onSale).toBe(false);
    expect(wholesalePriceComparison(product, { priceType: "retail" }, during)).toBeNull();
  });
});

describe("retail campaign in the wholesale card-price column", () => {
  it("compares the VT card price with its actual retail promotion", () => {
    const p=wholesalePriceComparison({...product,promoRetailPrice:1699,
      promoWholesalePrice:1168,promoBigWholesalePrice:1168,
      regularPrices:{retailPrice:2090,discountPrice:1880,wholesalePrice:1400,bigWholesalePrice:1260}},opt,during)!;
    expect(p.cells.map(c=>[c.value,c.oldValue,c.saving])).toEqual([[1699,1880,181],[1168,1400,232],[1168,1260,92]]);
  });
  it("keeps the ordinary card price if the retail promotion is absent", () => {
    expect(wholesalePriceComparison(product,opt,during)?.cells[0]).toMatchObject({value:440,oldValue:null,saving:0});
  });
  it("shows a retail-only promotion to wholesalers without inventing wholesale promotions", () => {
    const p=wholesalePriceComparison({...product,promoRetailPrice:399,promoWholesalePrice:null,promoBigWholesalePrice:null},opt,during)!;
    expect(p.onSale).toBe(true);
    expect(p.cells.map(c=>[c.value,c.oldValue,c.saving])).toEqual([[399,440,41],[190,null,0],[180,null,0]]);
  });
});

describe("retail reference in the wholesale product detail", () => {
  it("puts the actual retail tariff fourth for both wholesale account types", () => {
    for (const priceType of ["wholesale", "big_wholesale"]) {
      const p = wholesalePriceComparison(product, { priceType }, during, true)!;
      expect(p.cells.map(c => c.key)).toEqual(["discount", "wholesale", "big_wholesale", "retail"]);
      expect(p.cells[3]).toMatchObject({ label: "Розница", value: 490, oldValue: null, saving: 0 });
    }
  });
  it("compares a retail promotion with retail rather than the card or wholesale tariff", () => {
    const p = wholesalePriceComparison({ ...product, promoRetailPrice: 399 }, opt, during, true)!;
    expect(p.cells[0]).toMatchObject({ value: 399, oldValue: 440, saving: 41 });
    expect(p.cells[3]).toMatchObject({ value: 399, oldValue: 490, saving: 91 });
    const expired = wholesalePriceComparison({ ...product, promoRetailPrice: 399 }, opt, Date.parse("2026-12-01T12:00:00+03:00"), true)!;
    expect(expired.cells[3]).toMatchObject({ value: 490, oldValue: null, saving: 0 });
  });
  it("never substitutes a wholesale price for a missing or invalid retail price", () => {
    for (const retailPrice of [undefined, null, 0, -1, NaN, Infinity]) {
      const p = wholesalePriceComparison({ id: 2, name: "Test", retailPrice, wholesalePrice: 200 }, opt, during, true)!;
      expect(p.cells[3]).toMatchObject({ value: null, oldValue: null, saving: 0 });
    }
  });
  it("keeps catalogue tiles at three columns and other customer tariffs unchanged", () => {
    expect(wholesalePriceComparison(product, opt, during)?.cells).toHaveLength(3);
    for (const customer of [null, { priceType: "retail" }, { priceType: "discount" }, { priceType: "franchise" }]) {
      expect(wholesalePriceComparison(product, customer, during, true)).toBeNull();
    }
  });
});
