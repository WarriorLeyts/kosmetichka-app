import { night, nightAmount } from "@/nightPrices";
import { PricePanel } from "@/components/PricePanel";
import { useIOS } from "../ios";
import { StyleSheet, Text, View } from "react-native";
import { useCampaign } from "@/useCampaign";
import { priceRows } from "./Price";
import { retailPricePromotion } from "@/retailPricePromotion";
import { wholesalePriceComparison } from "@/wholesalePricePanels";
import { money } from "@/format";
import type { PriceType } from "@/pricing";
import type { Customer, Product } from "@/types";
import { FitText } from "./FitText";

type Cell = { label: string; value: number | null; old?: number | null; color: string };
/** Presentation only: use the same tariff/promotion helpers as the full catalogue cards. */
export function CompactProductPrices({ product, customer, active }: { product: Product; customer: Customer | null; active: PriceType }) {
  useCampaign();
  const dark = useIOS().blurTint === "dark";
  const wholesale = wholesalePriceComparison(product, customer);
  const promotion = retailPricePromotion(product, customer);
  const rows = priceRows(product, customer, active);
  if (wholesale) return <Columns cells={wholesale.cells.map(c => ({ label: c.label, value: c.value, old: c.oldValue, color: c.color }))} />;
  if (promotion?.tariffs) return <Columns cells={[
    { label: "Розница", value: promotion.tariffs.retail, old: promotion.retailSaving > 0 ? promotion.retail : null, color: "#c71f75" },
    { label: "По карте", value: promotion.tariffs.card, old: promotion.cardSaving > 0 ? promotion.card : null, color: "#8b3dff" },
  ]} />;
  if (promotion) return <PricePanel dark={dark} testID="home-retail-promotion" style={[styles.panel, { gap: 2 }]}>
    <View style={styles.columns}>
      {[{ label: "Розница", value: promotion.retail, saving: promotion.retailSaving }, { label: "По карте", value: promotion.card, saving: promotion.cardSaving }].map((row, i) => <View key={row.label} style={[styles.cell, i > 0 && styles.divider, dark && i > 0 && { borderLeftColor: night.divider }]} accessible accessibilityLabel={`${row.label}: ${row.value === null ? "цена не указана" : money(row.value)}`}>
        <Text style={[styles.label, dark && { color: night.label }]} numberOfLines={1}>{row.label}</Text>
        <FitText style={[styles.old, dark && { color: night.old }, { textDecorationLine: row.saving > 0 ? "line-through" : "none" }]}>{row.value === null ? "—" : money(row.value)}</FitText>
      </View>)}
    </View>
    <View style={styles.promotion} accessible accessibilityLabel={`Акция розница: ${money(promotion.price)}`}>
      <Text style={[styles.promotionLabel, dark && { color: night.pink }]}>Акция</Text>
      <FitText style={[styles.promotionValue, dark && { color: night.pink }]}>{money(promotion.price)}</FitText>
    </View>
  </PricePanel>;
  if (customer?.priceType === "franchise") return <PricePanel dark={dark} testID="home-compact-prices" style={styles.panel}>
    {rows.map((r, i) => <View key={r.label} style={[styles.tariffLine, r.pending && { flexDirection: "column", alignItems: "flex-start", gap: 0 }]}>
      <Text style={[styles.label, { color: dark ? night.label : r.color }]}>{r.label}</Text>
      <FitText style={[styles.lineValue, { color: dark ? nightAmount(i) : r.color }, r.pending && { textAlign: "left", width: "100%" }]}>{r.pending ? "Цена не установлена" : money(r.value)}</FitText>
    </View>)}
  </PricePanel>;
  return <Columns cells={rows.map((r, i) => ({ label: r.label === "Скидка по карте" ? "По карте" : r.label, value: r.value, color: r.color ?? (i ? "#8b3dff" : "#c71f75") }))} />;
}
function Columns({ cells }: { cells: Cell[] }) {
  const dark = useIOS().blurTint === "dark";
  const hasOld = cells.some(c => c.old !== null && c.old !== undefined);
  return <PricePanel dark={dark} testID="home-compact-prices" style={styles.panel}><View style={styles.columns}>
    {cells.map((c, i) => <View key={c.label} accessible accessibilityLabel={`${c.label}: ${c.old == null ? "" : `было ${money(c.old)}, `}${c.value === null ? "цена не указана" : money(c.value)}`} style={[styles.cell, i > 0 && styles.divider, dark && i > 0 && { borderLeftColor: night.divider }]}>
      <Text style={[styles.label, dark && { color: night.label }, { minHeight: cells.length > 2 ? 26 : 14 }]} numberOfLines={2}>{c.label}</Text>
      {hasOld ? <FitText style={[styles.old, dark && { color: night.old }]}>{c.old == null ? " " : money(c.old)}</FitText> : null}
      <FitText minimumFontScale={0.75} style={[styles.value, { color: dark ? nightAmount(i) : c.color, fontSize: cells.length > 2 ? 15 : 18 }]}>{c.value === null ? "—" : money(c.value)}</FitText>
    </View>)}
  </View></PricePanel>;
}
const styles = StyleSheet.create({
  panel: { height: 78, flexShrink: 0, borderRadius: 14, marginTop: 7, paddingVertical: 5, paddingHorizontal: 3, backgroundColor: "#FDF2F8", justifyContent: "center" },
  columns: { flexDirection: "row", alignItems: "center" },
  cell: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: "rgba(139,61,255,0.18)" },
  label: { fontSize: 11, lineHeight: 13, textAlign: "center", color: "#6B4E8A" },
  old: { width: "100%", fontSize: 11, lineHeight: 14, textAlign: "center", color: "#85808A", textDecorationLine: "line-through" },
  value: { width: "100%", fontWeight: "800", lineHeight: 23, textAlign: "center" },
  promotion: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5, paddingHorizontal: 3 },
  promotionLabel: { fontSize: 11, fontWeight: "700", color: "#B31668" },
  promotionValue: { fontSize: 24, lineHeight: 28, fontWeight: "800", color: "#C71F75", flexShrink: 1 },
  tariffLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  lineValue: { fontSize: 12, lineHeight: 18, fontWeight: "700", flexShrink: 1, textAlign: "right" },
});
