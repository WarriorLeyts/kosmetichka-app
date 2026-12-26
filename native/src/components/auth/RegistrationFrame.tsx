import { useCallback, useState, type ReactNode } from "react";
import { BackHandler, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "@/components/Pressable";
import { router } from "@/router";
import { navigateAfterPress } from "@/pressNavigation";
import { tap } from "@/components/ui";
import { AuthAction, AuthShell, useAuthColors } from "./AuthShell";

export type FrameProps = {
  types: { value: string; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[];
  priceType: string; choose: (value: string) => void; children: ReactNode;
};
export function RegistrationFrame({ children, types, priceType, choose }: FrameProps) {
  const [details, setDetails] = useState(false);
  const { dark, title, field, link } = useAuthColors();
  useFocusEffect(useCallback(() => {
    if (!details) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { setDetails(false); return true; });
    return () => sub.remove();
  }, [details]));

  if (details) return <AuthShell key="details" details heading="Регистрация" back={() => setDetails(false)}>
    <AuthAction prefix="" label={types.find(t => t.value === priceType)?.label + " · Изменить"} onPress={() => navigateAfterPress(() => setDetails(false))} />
    {children}
  </AuthShell>;

  return <AuthShell key="choose" heading="Регистрация" subtitle="Выберите тип покупателя"
    footer={<AuthAction prefix="Уже есть аккаунт?" label="Войти" onPress={() => router.dismissTo("/login")} />}>
    <View style={{ gap: 12 }}>
      {types.map(t => <Pressable key={t.value} accessibilityRole="button" onPress={() => navigateAfterPress(() => { tap(); choose(t.value); setDetails(true); })}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16,
          minHeight: dark ? 68 : 74, borderRadius: dark ? 27 : 20, backgroundColor: dark ? "#1a053849" : "white",
          borderWidth: dark ? 1 : 0, borderColor: "#ffffff26", boxShadow: dark ? undefined : "0 6px 15px #59278d1f" }}>
        <Ionicons name={t.icon} size={22} color={link} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: title, fontWeight: "bold", fontSize: 16 }}>{t.label}</Text>
          <Text style={{ color: field, marginTop: 4, fontSize: 13 }}>{t.desc}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={link} />
      </Pressable>)}
    </View>
  </AuthShell>;
}
