import { useCartTarget } from "../CartFlight";
import { useCartStore } from "@/store/cart";
import { calculateCart } from "@/pricing";
import { cardPricingCustomer } from "@/cardPurchase";
import { LinearGradient } from "expo-linear-gradient";
import { money } from "@/format";
import { useCampaign } from "@/useCampaign";
import { useCallback, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { Animated, StyleSheet, Text, type TextStyle, useWindowDimensions, View } from "react-native";
import { router } from "@/router";
import { useFocusEffect, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { orderStatus } from "../../unread";
import { useAuth } from "../../store/auth";
import { useNotifications } from "../../store/notifications";
import { iosText, useIOS } from "../../ios";
import { Wordmark } from "../Wordmark";
import { tap } from "../ui";
import { useDesktop } from "../../useDesktop";
import { colors } from "@/theme";

function Count({ value }: { value: number }) {
  return <View style={styles.badge}>
    <Text maxFontSizeMultiplier={1} style={styles.digits}>{value > 999 ? "999+" : value}</Text>
  </View>;
}

// Reserve equal clearance on both sides, independent of the number of items.
export function cartLimit(width: number) {
  return Math.min(192, Math.max(90, Math.round(width * 0.185 + 31), Math.floor((width - 264) / 2)));
}

// Keep the wordmark centered for every quantity and price, including an empty cart.
export function shopWordmarkSize(width: number) {
  return Math.max(12, Math.min(28, (width - 2 * (cartLimit(width) + 15)) / 8.55));
}

export function HeaderCart() {
  useCampaign();
  const { bag, scale } = useCartTarget();
  const items = useCartStore(s => s.items);
  const customer = useAuth(s => s.customer);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const sum = money(calculateCart(items, cardPricingCustomer(items, customer)).total);
  const selected = usePathname() === "/cart";
  const { width } = useWindowDimensions();
  const limit = cartLimit(width);
  const wide = limit >= 155;
  const length = sum.replace(/\s/g, "").length + String(count).length;
  const tight = limit < 128 || length > 10;
  const small = limit < 105 && length >= 8;
  const gap = small ? 3 : tight ? 4 : wide ? 9 : 6;
  const padding = small ? 5 : tight ? 6 : wide ? 12 : 8;
  const icon = small ? 15 : tight ? 17 : wide ? 22 : 19;
  const available = limit - 2 * padding - 3 * gap - icon - 1;
  const fontSize = Math.min(wide ? 15 : 14, available / (length * 0.68 + 0.65));
  const numberStyle = {
    color: "#fff", fontSize, fontWeight: "400", lineHeight: 20,
    includeFontPadding: false, fontVariant: ["tabular-nums"],
  } satisfies TextStyle;
  return <Animated.View style={{ transform: [{ scale }] }}>
    <Pressable testID="header-cart" accessibilityRole="button"
      accessibilityLabel={`Корзина, товаров: ${count}, сумма: ${sum}`} accessibilityState={{ selected }}
      onPress={() => { if (!selected) { tap(); router.navigate("/cart"); } }}
      style={({ pressed }) => [styles.cart, { opacity: pressed ? 0.85 : 1 }]}>
      <LinearGradient colors={["#9B39FF", "#6500E8"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
        style={[styles.fill, { maxWidth: limit, paddingHorizontal: padding, gap }]}>
        <View ref={bag} collapsable={false}><Ionicons name="bag-handle-outline" size={icon} color="#fff" /></View>
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={numberStyle}>{count}</Text>
        <View style={{ height: 17, width: 1, backgroundColor: "rgba(255,255,255,0.38)" }} />
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={numberStyle}>{sum}</Text>
      </LinearGradient>
    </Pressable>
  </Animated.View>;
}

export function ShopHeader() {
  const { width } = useWindowDimensions();
  const dark = useIOS().blurTint === "dark";
  const button = [styles.button, { backgroundColor: dark ? "#402655" : "#fff" }];
  const customer = useAuth((s) => s.customer?.id);
  const [chatUnread, setChatUnread] = useState(false);
  const notifUnread = useNotifications((s) => s.unread);
  const unread = !!customer && (chatUnread || notifUnread > 0);


  useFocusEffect(
    useCallback(() => {
      if (!customer) {
        setChatUnread(false);
        return;
      }
      useNotifications.getState().refresh();
      orderStatus().then((r) => setChatUnread(r.managerMessages.length > 0)).catch(() => {});
    }, [customer])
  );

  return (
    <View testID="shop-header" style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? "Уведомления: есть новые сообщения" : "Уведомления"}
        onPress={() => { tap(); router.push(customer ? "/notifications" : "/login"); }} style={[...button, { position: "absolute", left: 0, top: 14 }]}>
        <Ionicons name="notifications-outline" size={23} color={dark ? "#e7d9ff" : "#7925d6"} />
        {unread ? <View style={{ position: "absolute", right: 8, top: 8 }}><Count value={notifUnread || 1} /></View> : null}
      </Pressable>
      <Wordmark size={shopWordmarkSize(width)} anchor winter={false} light={dark} />
    </View>
  );
}

export function BrandHeader({ title, tab = false }: { title: string; tab?: boolean }) {
  const c = useIOS();
  const desktop = useDesktop();
  if (tab && !desktop) return <View style={{ marginBottom: 10 }}><ShopHeader /></View>;
  return <>
    {!desktop && <ShopHeader />}
    <Text style={[iosText.largeTitle, { color: c.label, marginTop: desktop ? 24 : 4, marginBottom: 14 }]} accessibilityRole="header">{title}</Text>
  </>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", justifyContent: "center", height: 66, paddingTop: 6 },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 24, boxShadow: "0 4px 14px rgba(114,44,221,0.12)" },
  cart: { borderRadius: 16, boxShadow: "0 4px 14px rgba(114,44,221,0.15)" },
  fill: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: 44, borderRadius: 16 },
  badge: { position: "absolute", right: -9, top: -7, minWidth: 18, height: 18, paddingHorizontal: 3, borderRadius: 10, backgroundColor: "#e92785", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#fff" },
  digits: { fontSize: 10, fontWeight: "800", color: "white" },
});

/** «КОСМЕТИЧКА» — brand wordmark for the top of every page (no logo). */
export function BrandWord({ color, style }: { color: string; style?: object }) {
  // white text = on the gradient hero (home)
  return <Wordmark light={color === "#fff" || color === "#ffffff"} style={style as never} />;
}

const wordStyle = StyleSheet.create({
  bar: { height: 50, alignItems: "center", justifyContent: "center" },
  back: { position: "absolute", left: -6, top: 3, width: 44, height: 44, justifyContent: "center" },
  word: { fontSize: 20, letterSpacing: 3.2, fontWeight: "400", textAlign: "center" },
});

/** Top bar for inner screens: back chevron on the left, «КОСМЕТИЧКА» centred. */
export function BackBar({ onBack, color, tint = colors.brand }: { onBack: () => void; color: string; tint?: string }) {
  return (
    <View style={wordStyle.bar}>
      <BrandWord color={color} />
      <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Назад" style={wordStyle.back}>
        <Ionicons name="chevron-back" size={28} color={tint} />
      </Pressable>
    </View>
  );
}
