import { night, nightAmount } from "@/nightPrices";
import { PricePanel } from "@/components/PricePanel";
import { useCampaign } from "@/useCampaign";
import { StyleSheet, Text, View } from "react-native";
import { useCardScale } from "../cardScale";
import { money } from "../format";
import { wholesalePriceComparison } from "../wholesalePricePanels";
import type { Customer, Product } from "../types";
import { FitText } from "./FitText";

type Props = { product: Product; customer: Customer | null; large?: boolean; dark?: boolean; includeRetail?: boolean };

/** Each tariff's old price, current price and actual saving in one compact panel. */
export function WholesalePriceComparison({ product, customer, large = false, dark = false, includeRetail = false }: Props) {
  useCampaign();
  const cardScale = useCardScale();
  const comparison = wholesalePriceComparison(product, customer, Date.now(), includeRetail);
  if (!comparison) return null;
  const k = large ? 1 : cardScale;
  const { cells, onSale } = comparison;
  const fourColumns = cells.length === 4;
  return (
    <PricePanel dark={dark} testID={includeRetail ? "product-wholesale-prices" : undefined} style={{ marginTop: large ? 14 : 9 * k, borderRadius: 14 * k,
      paddingVertical: 7 * k, backgroundColor: dark ? "transparent" : "#fdf2f8" }}>
      {onSale ? (
        <Text style={{ alignSelf: "center", color: dark ? night.pink : "#b31668", backgroundColor: dark ? night.gradient[0] : "#fce0ef",
          borderRadius: 12 * k, paddingHorizontal: 9 * k, paddingVertical: 3 * k,
          fontSize: large ? 12 : 10, fontWeight: "800", marginBottom: 6 * k }}>
          ЦЕНЫ ПО АКЦИИ
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", minHeight: onSale ? (large ? 106 : 83 * k) : (large ? 64 : 48 * k) }}>
        {cells.map((row, i) => (
          <View key={row.key}
            accessible
            accessibilityLabel={row.oldValue !== null
              ? `${row.label}: было ${money(row.oldValue)}, по акции ${money(row.value!)}, выгода ${money(row.saving)}`
              : `${row.label}: ${row.value === null ? "цена не указана" : money(row.value)}`}
            style={{ flex: 1, minWidth: 0, paddingHorizontal: large ? (fourColumns ? 4 : 8) : 3 * k,
              justifyContent: "center", alignItems: "center",
              ...(i > 0 ? { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: dark ? night.divider : "rgba(139,61,255,0.18)" } : {}) }}>
            <Text numberOfLines={1} style={{ fontSize: large ? (fourColumns ? 12 : 13) : 10,
              lineHeight: large ? 18 : 14, textAlign: "center", color: dark ? night.label : row.color }}>
              {row.label}
            </Text>
            {onSale ? (
              <FitText minimumFontScale={0.65} style={{ width: "100%", textAlign: "center",
                fontSize: large ? 16 : 11, lineHeight: large ? 24 : 18,
                color: dark ? night.old : "#85808a", textDecorationLine: row.oldValue !== null ? "line-through" : "none" }}>
                {row.oldValue === null ? " " : money(row.oldValue)}
              </FitText>
            ) : null}
            <FitText minimumFontScale={0.6} style={{ fontSize: large ? (fourColumns ? 20 : 24) : k === 1 ? 16 : 13,
              fontWeight: "800", color: dark ? nightAmount(i) : row.color, textAlign: "center", width: "100%" }}>
              {row.value === null ? "—" : money(row.value)}
            </FitText>
            {onSale ? (
              <View style={{ alignSelf: "stretch", marginTop: 4 * k, borderRadius: 8 * k,
                paddingVertical: 2 * k, paddingHorizontal: 2 * k,
                backgroundColor: row.saving > 0 ? (dark ? night.savingBg : "#e4f6e9") : "transparent" }}>
                {fourColumns && large ? <Text style={{ textAlign: "center", color: dark ? night.saving : "#19793b", fontSize: 10, lineHeight: 13 }}>
                  {row.saving > 0 ? "Выгода" : " "}
                </Text> : null}
                <FitText minimumFontScale={0.6} style={{ textAlign: "center", color: dark ? night.saving : "#19793b",
                  fontSize: large ? 12 : 9, fontWeight: "600" }}>
                  {row.saving > 0 ? (fourColumns && large ? money(row.saving) : `Выгода ${money(row.saving)}`) : " "}
                </FitText>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </PricePanel>
  );
}
