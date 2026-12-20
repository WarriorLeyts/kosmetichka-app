import { night, nightAmount } from "@/nightPrices";
import { useIOS } from "../ios";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { money } from "../format";
import { FitText } from "./FitText";

export function CardRetailPrices({ retail, card, shared, small }: {
  retail: number; card: number; shared: boolean; small: boolean;
}) {
  const dark = useIOS().blurTint === "dark";
  const label = dark ? [styles.label, { color: night.label }] : styles.label;
  const size = small ? 17 : 20;
  return (
    <LinearGradient colors={dark ? night.gradient : ["#fff1f6", "#f5efff"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.panel, { height: small ? 54 : 57 }]}>
      {shared ? (
        <View style={styles.cell}>
          <FitText style={[styles.amount, { color: dark ? night.pink : "#cb1064", fontSize: size }]}>{money(retail)}</FitText>
          <FitText style={label}>Розница и по карте</FitText>
        </View>
      ) : [retail, card].map((value, i) => (
        <View key={i} style={[styles.cell, i === 1 && styles.divider, dark && i === 1 && { borderLeftColor: night.divider }]}>
          <Text numberOfLines={1} style={label}>{i ? "По карте" : "Розница"}</Text>
          <FitText style={[styles.amount, { color: dark ? nightAmount(i) : i ? "#7925DE" : "#cb1064", fontSize: size }]}>{money(value)}</FitText>
        </View>
      ))}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  panel: { flexDirection: "row", alignItems: "center", borderRadius: 13, marginTop: 8, flexShrink: 0 },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: 3, alignItems: "center", gap: 2 },
  divider: { borderLeftWidth: 1, borderLeftColor: "#e5d6ef" },
  label: { width: "100%", textAlign: "center", color: "#685879", fontSize: 11, lineHeight: 14 },
  amount: { width: "100%", textAlign: "center", fontWeight: "700" },
});
