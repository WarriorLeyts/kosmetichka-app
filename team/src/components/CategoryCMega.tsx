import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { router } from "expo-router";
import type { CategoryCConfig } from "@/types";
import { useIOS } from "@/ios";

/** Internal 1C classification; independent of the normal product category. */
export function CategoryCMegaBadge({ value }: { value?: string | null }) {
  const c = useIOS();
  if (!value?.trim()) return null;
  return <View testID="category-c-badge" style={{ alignSelf: "flex-start", maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 9, paddingVertical: 5, marginTop: 6, marginBottom: 3, borderRadius: 9,
    backgroundColor: c.blurTint === "dark" ? "#4B2B66" : "#EEE3FB" }}>
    <Ionicons name="pricetag-outline" size={13} color={c.blurTint === "dark" ? "#DDC4FF" : "#7234A6"} />
    <Text style={{ color: c.blurTint === "dark" ? "#DDC4FF" : "#7234A6", fontSize: 11.5, fontWeight: "600", flexShrink: 1 }}>Категория С: {value}</Text>
  </View>;
}

export function CategoryCMegaHomeLink({ config }: { config?: CategoryCConfig }) {
  const c = useIOS();
  if (config?.visible === false) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Категория С" onPress={() => router.push("/category-c")}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, marginTop: 6, marginBottom: 8,
      borderRadius: 20, backgroundColor: c.blurTint === "dark" ? "#38204E" : "#F1E7FF", opacity: pressed ? 0.8 : 1 })}>
    <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: "rgba(139,61,255,0.2)", alignItems: "center", justifyContent: "center" }}>
      <Ionicons name="pricetags-outline" size={22} color={c.blurTint === "dark" ? "#C49BFF" : "#853DD9"} />
    </View>
    <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: c.label }}>Категория С</Text>
      <Text style={{ fontSize: 12, marginTop: 3, color: c.secondary }}>МЕГА · {config?.selectedLabels.join(", ") || "Декабрь"}</Text></View>
    <Ionicons name="chevron-forward" size={19} color={c.blurTint === "dark" ? "#C49BFF" : "#853DD9"} />
  </Pressable>;
}
