import { memo, useMemo, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { WebView } from "react-native-webview";
import { Pressable } from "@/components/Pressable";
import { Wordmark } from "@/components/Wordmark";
import { useTheme } from "@/theme";
import { useReduceMotion } from "@/useReduceMotion";
import { router } from "@/router";
import { waveHtml } from "./waves";

export function useAuthColors() {
  const dark = useTheme(s => s.mode === "dark");
  return { dark, title: dark ? "white" : "#281330", field: dark ? "white" : "#665376",
    link: dark ? "#f4dfff" : "#7020b1", text: dark ? "#f4dfff" : "#665370" };
}

const Waves = memo(function Waves({ dark, sky }: { dark: boolean; sky: number }) {
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const source = useMemo(() => ({ html: waveHtml(dark, reduce, sky) }), [dark, reduce, sky]);
  return focused ? <WebView source={source} originWhitelist={["*"]} scrollEnabled={false}
    style={{ backgroundColor: "transparent" }} /> : null;
});

export function AuthShell({ children, back, details = false, footer, heading, subtitle }: {
  children: ReactNode; back?: () => void; details?: boolean; footer?: ReactNode; heading?: string; subtitle?: string;
}) {
  const { dark, title, text } = useAuthColors();
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [sky, setSky] = useState(0);
  const compact = height - top - bottom <= 650;
  const content = <>
    {heading && <Text accessibilityRole="header" style={{ color: title, textAlign: "center", fontSize: 24, fontWeight: "bold", letterSpacing: -.6 }}>{heading}</Text>}
    {subtitle && <Text style={{ color: text, textAlign: "center", fontSize: 15, lineHeight: 21, marginTop: 9, marginBottom: 21, maxWidth: 310, alignSelf: "center" }}>{subtitle}</Text>}
    {children}
  </>;
  return <LinearGradient style={{ flex: 1 }} colors={dark ? ["#451384","#200d34","#4a1150"] : ["#fff","#f8f3ff","#f0e2fd"]}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, alignItems: "center", paddingBottom: bottom + (compact ? 6 : height >= 950 ? height * .12 : height * .04) }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {sky > 0 && <Waves dark={dark} sky={sky} />}
        </View>
        <View onLayout={e => setSky(Math.round(e.nativeEvent.layout.height))}
          style={{ width: "100%", minHeight: top + 62, ...(details ? { height: Math.max(120, Math.min(height * .24, 230)) } : { flex: 1 }) }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Назад" onPress={back ?? (() => router.canGoBack() ? router.back() : router.replace("/login"))}
          style={{ position: "absolute", left: 15, top: top + 18, width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: dark ? "#ffffff17" : "#ffffffdd" }}>
          <Ionicons name="chevron-back" size={21} color={title} />
        </Pressable>
        <View style={{ width: "100%", maxWidth: details ? 514 : 424, paddingHorizontal: 17 }}>
          <Wordmark size={24} light={dark} winter={false} />
          {details ? <View style={{ marginTop: 20 }}>{content}</View> :
            <LinearGradient colors={dark ? ["#ffffff25","#ffffff08"] : ["#ffffff98","#ffffff54"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={{ marginTop: compact ? 16 : 37, borderRadius: 30, paddingHorizontal: 19, paddingTop: compact ? 16 : 27, paddingBottom: heading ? 24 : 10,
                borderWidth: 1, borderColor: dark ? "#ffffff36" : "#ffffffee", boxShadow: "0 12px 32px #7334960e" }}>{content}</LinearGradient>}
          {footer && <View style={{ alignItems: "center", marginTop: compact ? 6 : 27 }}>{footer}</View>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </LinearGradient>;
}

export function AuthAction({ label, onPress, primary, disabled, prefix }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean; prefix?: string;
}) {
  const { dark, text, link } = useAuthColors();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[{ minHeight: 44, justifyContent: "center", alignItems: "center" }, primary && {
      marginTop: 19, marginBottom: 3, minHeight: 54, borderRadius: 27, backgroundColor: "white", borderWidth: 1, borderColor: "#e8d6ff", boxShadow: "0 4px 16px #8718ac18" }]}>
    <Text style={{ color: text, textAlign: "center" }}>{prefix && prefix + "  "}<Text style={{ color: primary ? "#7c1bc2" : prefix === undefined ? link : dark ? "white" : "#7925d6",
      fontWeight: primary || prefix !== undefined ? "bold" : "normal", fontSize: primary ? 17 : 14 }}>{label}</Text></Text>
  </Pressable>;
}

export function AuthField({ icon, ...props }: TextInputProps & { icon: keyof typeof Ionicons.glyphMap }) {
  const { dark, field } = useAuthColors();
  const [shown, setShown] = useState(false);
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 19, minHeight: 54, borderRadius: 27,
    borderWidth: 1, borderColor: dark ? "#ffffff26" : "#e4d7f0", backgroundColor: dark ? "#1a053849" : "#f6effcc9" }}>
    <Ionicons name={icon} color={field} size={20} />
    <TextInput autoCorrect={false} autoCapitalize="none" accessibilityLabel={props.placeholder} placeholderTextColor={field}
      {...props} secureTextEntry={props.secureTextEntry && !shown} style={{ color: field, flex: 1, fontSize: 16, minHeight: 52, padding: 0 }} />
    {props.secureTextEntry && <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Скрыть пароль" : "Показать пароль"}
      onPress={() => setShown(v => !v)} style={{ width: 44, height: 44, marginRight: -12, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={21} color={field} />
    </Pressable>}
  </View>;
}

export function AuthError({ message }: { message: string }) {
  const { dark } = useAuthColors();
  return message ? <Text accessibilityRole="alert" style={{ textAlign: "center", marginTop: 12, color: dark ? "#ffe2ed" : "#a50e42" }}>{message}</Text> : null;
}
