import { Pressable } from "@/components/Pressable";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useIOS } from "@/ios";

export type DashboardPeriod = "all" | "today" | "7d" | "30d";
const PERIODS: { value: DashboardPeriod; label: string }[] = [
  { value: "today", label: "Сегодня" }, { value: "7d", label: "7 дней" },
  { value: "30d", label: "30 дней" }, { value: "all", label: "Всё время" },
];

/** One interval for the whole summary, including the order status cards. */
export function DashboardPeriodControl({ value, onChange }: { value: DashboardPeriod; onChange: (value: DashboardPeriod) => void }) {
  const c = useIOS();
  return <View testID="dashboard-period" style={[styles.row, { backgroundColor: c.blurTint === "dark" ? "#281B3B" : "#F1EAFB" }]}>
    {PERIODS.map(p => <Pressable key={p.value} accessibilityRole="button" accessibilityState={{ selected: value === p.value }}
      onPress={() => onChange(p.value)} style={styles.option}>
      {value === p.value ? <LinearGradient colors={["#963BFF", "#7933F6"]} style={StyleSheet.absoluteFill} /> : null}
      <Text style={{ fontSize: 12, fontWeight: "600", color: value === p.value ? "#fff" : c.secondary }}>{p.label}</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 3, padding: 4, borderRadius: 16, marginBottom: 16 },
  option: { flex: 1, minHeight: 36, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
