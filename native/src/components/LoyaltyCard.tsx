import { useAnimatedValue } from "@/useAnimatedValue";
import { LoyaltyActions } from "./LoyaltyActions";
import { memo, useEffect, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { code128Modules, ean13Modules, runs } from "../ean13";
import type { LoyaltyCard as Card } from "../loyalty";
import { useIOS } from "../ios";
import { tap } from "./ui";
import { colors, themed } from "@/theme";

const BANNER = require("../../assets/card-banner.png");
const LOGO = require("../../assets/card-logo.png");

// geometry of the real card (measured on the 232 × 322 original); k = width / 232
const CARD_W = 232;
const HOLDER_H = 34; // Full-width name / level row below the brand.
const CARD_H = 322 + HOLDER_H;
const COLLAPSED_H = 176; // header + picture + cashback / bonuses

const Barcode = memo(function Barcode({ code, width, height }: { code: string; width: number; height: number }) {
  // EAN-13 like the printed card; other MAXMA card numbers as Code 128 (cashiers' scanners read both)
  const mods = ean13Modules(code) ?? code128Modules(code);
  if (!mods) return <Text style={{ color: "#000" }}>{code}</Text>;
  return (
    <View style={{ flexDirection: "row", width, height }} accessible accessibilityLabel={`Штрихкод ${code}`}>
      {runs(mods).map(([bar, w], i) => (
        <View key={i} style={{ flex: w, backgroundColor: bar ? "#000" : "#fff" }} />
      ))}
    </View>
  );
});

/** No card linked yet: the same card, without data and barcode, with «Добавить карту». */
export function EmptyLoyaltyCard({ width, onAdd }: { width: number; onAdd: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const k = width / CARD_W;
  const press = () => {
    tap();
    onAdd();
  };
  return (
    <View style={[styles.panel, { backgroundColor: c.cell }, !dark && styles.shadow]}>
      <Text style={[styles.title, { color: c.label }]}>Моя карта</Text>
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel="Привязать или оформить карту лояльности">
        <View style={[styles.card, { width, height: COLLAPSED_H * k, borderRadius: 9 * k }]}>
          <LinearGradient colors={["#024697", "#004290"]} style={StyleSheet.absoluteFill} />
          <View style={{ height: 41 * k, flexDirection: "row", alignItems: "center", paddingHorizontal: 9 * k }}>
            <Image source={LOGO} style={{ width: 36 * k, height: 33 * k, marginLeft: -2 * k }} contentFit="contain" />
            <Text style={[styles.brand, { fontSize: 13.5 * k, marginLeft: 4 * k }]}>КОСМЕТИЧКА</Text>
          </View>
          <Image source={BANNER} style={{ width, height: 90 * k }} contentFit="cover" />
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 * k }}>
            <Ionicons name="add-circle" size={16 * k} color="#fff" />
            <Text style={[styles.small, { fontSize: 11 * k }]}>КАРТА ЛОЯЛЬНОСТИ</Text>
          </View>
        </View>
      </Pressable>
      <LoyaltyActions />
    </View>
  );
}

/** «Моя карта» — exact copy of the loyalty card; «Показать штрихкод» opens it with an animation. */
export function LoyaltyCardPanel({ card, width, onUnlink }: { card: Card; width: number; onUnlink?: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const [revealed, setRevealed] = useState(false);
  const [open, setOpen] = useState(false);
  const [reduce, setReduce] = useState(false);
  const p = useAnimatedValue(0);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
  }, []);

  const toggle = () => {
    tap();
    const to = open ? 0 : 1;
    setRevealed(true);
    setOpen(!open);
    if (reduce) {
      p.setValue(to);
      return;
    }
    if (to === 1) Animated.spring(p, { toValue: 1, useNativeDriver: false, damping: 16, stiffness: 120, mass: 0.9 }).start();
    else Animated.timing(p, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };

  const k = width / CARD_W;
  const height = p.interpolate({ inputRange: [0, 1], outputRange: [(COLLAPSED_H + HOLDER_H) * k, CARD_H * k] });
  const barOpacity = p.interpolate({ inputRange: [0.35, 1], outputRange: [0, 1], extrapolate: "clamp" });
  const barShift = p.interpolate({ inputRange: [0, 1], outputRange: [28 * k, 0] });
  const barScale = p.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  const chevron = p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
  const shine = p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-width, width * 0.2, width * 1.6] });

  return (
    <View style={[styles.panel, { backgroundColor: c.cell }, !dark && styles.shadow]}>
      <Text style={[styles.title, { color: c.label }]}>Моя карта</Text>

      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={open ? "Скрыть штрихкод" : "Показать штрихкод"}>
        <Animated.View style={[styles.card, { width, height, borderRadius: 9 * k }]}>
          <LinearGradient colors={["#024697", "#004290"]} style={StyleSheet.absoluteFill} />

          {/* Keep the brand on its own row; long holder names have the full card width. */}
          <View testID="loyalty-card-brand" style={{ height: 41 * k, flexDirection: "row", alignItems: "center", paddingHorizontal: 9 * k }}>
            <Image source={LOGO} style={{ width: 36 * k, height: 33 * k, marginLeft: -2 * k }} contentFit="contain" />
            <Text style={[styles.brand, { fontSize: 13.5 * k, marginLeft: 4 * k }]}>КОСМЕТИЧКА</Text>
          </View>
          <View style={{ height: HOLDER_H * k, paddingHorizontal: 10 * k, paddingBottom: 4 * k, justifyContent: "center", minWidth: 0 }}>
            {card.level ? <Text testID="loyalty-card-level" numberOfLines={1} style={[styles.small, { fontSize: 6.5 * k, lineHeight: 8 * k }]}>{card.level}</Text> : null}
            <Text testID="loyalty-card-holder" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}
              accessibilityLabel={card.name} style={[styles.value, { fontSize: 10 * k, lineHeight: 11 * k, flexShrink: 1 }]}>{card.name}</Text>
          </View>

          {/* picture */}
          <Image source={BANNER} style={{ width, height: 90 * k }} contentFit="cover" />

          {/* cashback / bonuses */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 10 * k, marginTop: 6 * k }}>
            {card.cashback ? (
              <View>
                <Text style={[styles.small, { fontSize: 7 * k }]}>КЕШБЭК</Text>
                <Text style={[styles.value, { fontSize: 12.5 * k, marginTop: 1 * k }]}>{card.cashback}</Text>
              </View>
            ) : (
              <View />
            )}
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.small, { fontSize: 7 * k }]}>БОНУСЫ</Text>
              <Text style={[styles.value, { fontSize: 12.5 * k, marginTop: 1 * k }]}>{card.balanceUnavailable ? "—" : card.bonuses.toLocaleString("ru-RU")}</Text>
            </View>
          </View>

          {/* barcode, revealed by the animation */}
          <Animated.View
            style={[
              styles.barBox,
              {
                top: (244 + HOLDER_H) * k,
                left: 34 * k,
                width: 165 * k,
                height: 58 * k,
                borderRadius: 3 * k,
                opacity: barOpacity,
                transform: [{ translateY: barShift }, { scale: barScale }],
              },
            ]}
          >
            {revealed && <Barcode code={card.barcode} width={128 * k} height={34 * k} />}
            <Text style={{ color: "#111", fontSize: 8.5 * k, marginTop: 3 * k, letterSpacing: 0.3 * k }}>{card.barcode}</Text>
          </Animated.View>

          {/* light sweep across the card while it opens */}
          {!reduce ? (
            <Animated.View style={[{ pointerEvents: "none" }, styles.shine, { width: width * 0.45, transform: [{ translateX: shine }, { rotate: "18deg" }] }]}>
              <LinearGradient
                colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.18)", "rgba(255,255,255,0)"]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ) : null}
        </Animated.View>
      </Pressable>

      <Pressable onPress={toggle} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]} accessibilityRole="button">
        <View style={[styles.rowIcon, { backgroundColor: "rgba(139,61,255,0.1)" }]}>
          <Ionicons name="barcode-outline" size={21} color={colors.brand} />
        </View>
        <Text style={styles.rowText}>{open ? "Скрыть штрихкод" : "Показать штрихкод"}</Text>
        <Animated.View style={{ transform: [{ rotate: chevron }] }}>
          <Ionicons name="chevron-forward" size={19} color={colors.brand} />
        </Animated.View>
      </Pressable>
      {card.balanceUnavailable ? <Text style={{ color: c.secondary, textAlign: "center", marginTop: 8 }}>Баланс бонусов временно недоступен</Text> : null}
      {card.pendingBonuses > 0 ? (
        <Text style={[styles.pending, { color: c.secondary }]}>Ещё {card.pendingBonuses.toLocaleString("ru-RU")} бонусов скоро станут доступны</Text>
      ) : null}
      {onUnlink ? (
        <Pressable onPress={onUnlink} hitSlop={6} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: 8 }}>
          <Text style={{ color: c.secondary, fontSize: 15 }}>Отвязать карту</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  panel: { borderRadius: 20, padding: 14, marginBottom: 16 },
  shadow: { boxShadow: "0 4px 18px rgba(31,41,55,0.07)" },
  title: { fontSize: 17, fontWeight: "600", marginBottom: 10, marginLeft: 2 },
  card: { overflow: "hidden", alignSelf: "center", boxShadow: "0 8px 22px rgba(10,70,142,0.35)" },
  brand: { color: "#fff", fontWeight: "700", letterSpacing: 0.2 },
  small: { color: "#fff", fontWeight: "700", letterSpacing: 0.2 },
  value: { color: "#fff", fontWeight: "400" },
  barBox: { position: "absolute", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  shine: { position: "absolute", top: -40, bottom: -40 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, minHeight: 44 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, color: colors.brand, fontSize: 17 },
  pending: { fontSize: 13, textAlign: "center", marginTop: 4 },
}));
