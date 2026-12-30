import { brandFill } from "@/brandFill";
import { Text, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useIOS } from "@/ios";
import { tap } from "./ui";
import { Pressable } from "./Pressable";

export function FilterActions({ reset, apply, disabled = false }: {
  reset: () => void; apply: () => void; disabled?: boolean;
}) {
  const small = useWindowDimensions().width < 360;
  const dark = useIOS().blurTint === "dark";
  return (
    <>
      <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
        onPress={() => { tap(); reset(); }}
        style={{ paddingHorizontal: small ? 10 : 14, height: 46, justifyContent: "center", borderRadius: 23,
          backgroundColor: dark ? "#39244d" : "#f1ebff", opacity: disabled ? 0.6 : 1 }}>
        <Text style={{ color: dark ? "#dfcaff" : "#7020c8", fontSize: 14 }}>Сбросить</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={() => { tap(); apply(); }}>
        <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
          style={{ minHeight: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: small ? 14 : 16, fontWeight: "700", color: "white" }}>Показать товары</Text>
        </LinearGradient>
      </Pressable>
    </>
  );
}
