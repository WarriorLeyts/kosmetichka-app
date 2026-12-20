import { Pressable } from "@/components/Pressable";
import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIOS } from "@/ios";

/** Shared lilac home action, matching «Все бренды». */
export function HomePill({ title, onPress, testID, accessibilityLabel, role = "link", selected, icon = "arrow-up-outline", compact = false, style }: {
  title: string; onPress: () => void; testID?: string; accessibilityLabel?: string;
  role?: "link" | "button" | "tab"; selected?: boolean; icon?: keyof typeof Ionicons.glyphMap; compact?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const dark = useIOS().blurTint === "dark";
  const color = dark ? "#DDC2FF" : "#8732BF";
  return <Pressable testID={testID} accessibilityRole={role} accessibilityLabel={accessibilityLabel ?? title}
    aria-selected={selected} accessibilityState={selected === undefined ? undefined : { selected }} hitSlop={4} onPress={onPress}
    style={({ pressed }) => [styles.pill, { backgroundColor: dark ? selected ? "#4B2D65" : "#32203F" : selected ? "#E6D3FC" : "#F0E5FC", borderColor: dark ? "#654480" : selected ? "#C49AEE" : "#E5D6F7", opacity: pressed ? 0.7 : 1 }, compact && styles.compact, style]}>
    {role === "tab" ? <Ionicons name={icon} size={compact ? 14 : 16} color={color} /> : null}
    <Text numberOfLines={1} style={[styles.text, { color }, compact && { fontSize: 11 }]}>{title}</Text>
    {role !== "tab" ? <Ionicons name={icon} size={14} color={color} style={icon === "arrow-up-outline" ? { transform: [{ rotate: "45deg" }] } : undefined} /> : null}
  </Pressable>;
}
const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 36, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderRadius: 18, flexShrink: 0 },
  compact: { paddingHorizontal: 8, gap: 3 },
  text: { fontSize: 12, fontWeight: "600" },
});
