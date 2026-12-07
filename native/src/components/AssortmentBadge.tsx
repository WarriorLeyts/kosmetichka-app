import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { plural } from "../format";
import type { Product } from "../types";

export function AssortmentBadge({ product, compact = false }: { product: Product; compact?: boolean }) {
  if (!product.assortmentEnabled) return null;
  const count = product.variants?.length ?? 0;
  return <View style={{ alignSelf: "stretch", backgroundColor: "#F2E5FF", borderRadius: 10, paddingHorizontal: 8, paddingVertical: compact ? 3 : 7, marginBottom: compact ? 2 : 7, flexDirection: "row", alignItems: "center", gap: 5 }}>
    <Ionicons name="layers-outline" size={compact ? 12 : 15} color="#7131B6" />
    <Text numberOfLines={compact ? 1 : undefined} accessibilityLabel={count ? `Ассортимент · ${count} ${plural(count, "вид", "вида", "видов")}` : "Ассортимент · выбор видов"} style={{ flex: 1, color: "#7131B6", fontSize: compact ? 11 : 12, lineHeight: compact ? 14 : undefined, fontWeight: "700" }}>
      {count ? `${compact ? "" : "Ассортимент · "}${count} ${plural(count, "вид", "вида", "видов")}` : compact ? "Выбор видов" : "Ассортимент · выбор видов"}
    </Text>
  </View>;
}
