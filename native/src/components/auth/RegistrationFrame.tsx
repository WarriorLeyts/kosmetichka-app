import { useAnimatedValue } from "@/useAnimatedValue";
import { useEffect, type ReactNode } from "react";
import { Pressable } from "@/components/Pressable";
import { Animated, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useIOS } from "@/ios";
import { tap } from "@/components/ui";
import { useReduceMotion } from "@/useReduceMotion";
import { TitleBar } from "@/components/iosui/TitleBar";
import { AuthBackdrop } from "@/components/iosui/AuthBackdrop";
const VIOLET = "#8b1ee6";
export type FrameProps = {
  types: { value: string; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[];
  priceType: string; choose: (value: string) => void; children: ReactNode;
};
/** One customer type card; the selection look changes smoothly. */
function TypeCard({ t, selected, onPress }: { t: FrameProps["types"][number]; selected: boolean; onPress: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const reduce = useReduceMotion();
  const a = useAnimatedValue(selected ? 1 : 0);
  useEffect(() => {
    Animated.timing(a, { toValue: selected ? 1 : 0, duration: reduce ? 0 : 200, useNativeDriver: false }).start();
  }, [selected, a, reduce]);
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${t.label}, ${t.desc}`}>
      <Animated.View
        style={[
          styles.type,
          !dark && styles.shadow,
          {
            backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [c.cell, dark ? "#2A1F38" : "#F7EDFC"] }),
            borderColor: a.interpolate({ inputRange: [0, 1], outputRange: [dark ? "#352044" : "#EFEAF5", VIOLET] }),
          },
        ]}
      >
        <Ionicons name={t.icon} size={34} color={VIOLET} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.typeLabel, { color: c.label }]}>{t.label}</Text>
          <Text style={[styles.typeDesc, { color: c.secondary }]}>{t.desc}</Text>
        </View>
        {selected ? (
          <View style={styles.check}>
            <Ionicons name="checkmark" size={18} color="#fff" />
          </View>
        ) : (
          <View style={[styles.radio, { borderColor: dark ? "#5A3D73" : "#C7C7CC" }]} />
        )}
      </Animated.View>
    </Pressable>
  );
}

export function RegistrationFrame({ children, types, priceType, choose }: FrameProps) {
  const c = useIOS();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior="padding">
      <AuthBackdrop />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.wrap}>
          <TitleBar title="Регистрация" />

          <Text style={[styles.h1, { color: c.label }]}>Кто вы?</Text>
          <View style={{ gap: 12 }}>
            {/* retail signs up on the website too now (SITE_RETAIL_DISCOUNT: card → discount prices) */}
            {types.map((t) => (
              <TypeCard
                key={t.value}
                t={t}
                selected={priceType === t.value}
                onPress={() => {
                  tap();
                  choose(t.value);
                }}
              />
            ))}
          </View>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: 560, alignSelf: "center" },
  h1: { fontSize: 32, fontWeight: "800", marginTop: 6, marginBottom: 14 },
  shadow: { boxShadow: "0 4px 18px rgba(80,40,140,0.06)" },
  type: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 18, paddingVertical: 16, minHeight: 84 },
  typeLabel: { fontSize: 20, fontWeight: "600" },
  typeDesc: { fontSize: 15, marginTop: 3 },
  radio: { width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  check: { width: 30, height: 30, borderRadius: 15, backgroundColor: VIOLET, alignItems: "center", justifyContent: "center" },
});
