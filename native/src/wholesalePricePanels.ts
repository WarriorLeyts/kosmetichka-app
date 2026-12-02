import { getPricingCampaign } from "./campaignRuntime";
import { pricingCampaignActive, priceFor, resolveCustomerPriceType, type PriceType } from "./pricing";
import type { Customer, Product } from "./types";

export type WholesalePriceCell = {
  key: "discount" | "wholesale" | "big_wholesale";
  label: string;
  value: number | null;
  color: string;
};
export type WholesalePricePanels = { regular: WholesalePriceCell[]; promotion: WholesalePriceCell[] | null };

const COLUMNS = [
  { key: "discount", label: "Скидка", color: "#6B4E8A" },
  { key: "wholesale", label: "Опт", color: "#c71f75" },
  { key: "big_wholesale", label: "Кр. опт", color: "#8b3dff" },
] as const;

function positive(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** Only actual 1C prices: regular snapshot above, matching promotional prices below. */
export function wholesalePricePanels(
  product: Product, customer: Pick<Customer, "priceType" | "hasCard"> | null, now = Date.now()
): WholesalePricePanels | null {
  const type = resolveCustomerPriceType(customer);
  if (type !== "wholesale" && type !== "big_wholesale") return null;
  const ordinary = product.regularPrices ?? product;
  const regular = COLUMNS.map((c) => ({ ...c, value: positive(priceFor(ordinary, c.key as PriceType, now, {...getPricingCampaign(),usePromoPrices:false})) }));
  if (!pricingCampaignActive(now) || !getPricingCampaign().usePromoPrices) return { regular, promotion: null };
  const shared = product.universalPromoRetail === true ? positive(product.promoRetailPrice) : null;
  const retail = shared ?? positive(product.promoDiscountPrice) ?? positive(product.promoRetailPrice);
  const opt = shared ?? positive(product.promoWholesalePrice);
  const big = shared ?? positive(product.promoBigWholesalePrice);
  if (retail === null && opt === null && big === null) return { regular, promotion: null };
  return { regular, promotion: [
    { ...COLUMNS[0], value: retail ?? regular[0].value },
    { ...COLUMNS[1], label: "Акция опт", value: opt },
    { ...COLUMNS[2], label: "Акция крупный опт", value: big },
  ] };
}

export type WholesaleComparisonCell = Omit<WholesalePriceCell, "key"> & {
  key: WholesalePriceCell["key"] | "retail";
  oldValue: number | null;
  saving: number;
};
/** Compare each tariff with its own ordinary price; never invent savings. */
export function wholesalePriceComparison(
  product: Product, customer: Pick<Customer, "priceType" | "hasCard"> | null, now = Date.now(), includeRetail = false
): { cells: WholesaleComparisonCell[]; onSale: boolean } | null {
  const panels = wholesalePricePanels(product, customer, now);
  if (!panels) return null;
  const cells: WholesaleComparisonCell[] = panels.regular.map((regular, i) => {
    const value = panels.promotion?.[i]?.value ?? regular.value;
    const saving = regular.value !== null && value !== null ? Math.max(0, regular.value - value) : 0;
    return { ...regular, value, saving, oldValue: saving > 0 ? regular.value : null };
  });
  // The detail card always offers retail as a reference price to every wholesaler.
  // Catalogue tiles keep three columns; this does not change the purchasing tariff.
  if (includeRetail) {
    const ordinary = positive((product.regularPrices ?? product).retailPrice);
    const value = positive(priceFor(product, "retail", now));
    const saving = ordinary !== null && value !== null ? Math.max(0, ordinary - value) : 0;
    cells.push({ key: "retail", label: "Розница", color: "#8A7A9B", value,
      oldValue: saving > 0 ? ordinary : null, saving });
  }
  return { cells, onSale: cells.some(cell => cell.saving > 0) };
}
