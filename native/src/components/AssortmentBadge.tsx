import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { assortmentLabel } from "../assortmentLabel";
import { useIOS } from "../ios";
import type { Product } from "../types";

export function AssortmentBadge({ product, compact = false }: { product: Product; compact?: boolean }) {
  const color = useIOS().blurTint === "dark" ? "#D5ADFF" : "#7131B6";
  if (!product.assortmentEnabled) return null;
  const label = assortmentLabel(product.variants?.length ?? 0, product.name, product.category?.name);
  return (
    <View accessible accessibilityLabel={label} style={{ marginBottom: compact ? 4 : 7, flexDirection: "row", alignItems: "center", gap: 5 }}>
      <Ionicons name="layers-outline" size={compact ? 12 : 15} color={color} accessible={false} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, color, fontSize: compact ? 11 : 12, lineHeight: compact ? 14 : 16, fontWeight: "700" }}>
        {label}
      </Text>
    </View>
  );
}
