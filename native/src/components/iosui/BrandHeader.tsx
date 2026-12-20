import { useCartStore } from "@/store/cart";
import { calculateCart } from "@/pricing";
import { cardPricingCustomer } from "@/cardPurchase";
import { LinearGradient } from "expo-linear-gradient";
import { money, plural } from "@/format";
import { useCampaign } from "@/useCampaign";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router, useFocusEffect, usePathname } from "expo-router";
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
  return Math.min(222, Math.max(Math.floor(width * 0.30), Math.floor((width - 132) / 2)));
}

export function HeaderCart() {
  useCampaign();
  const items = useCartStore(s => s.items);
  const customer = useAuth(s => s.customer);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const sum = money(calculateCart(items, cardPricingCustomer(items, customer)).total);
  const selected = usePathname() === "/cart";
  const { width } = useWindowDimensions();
  const limit = cartLimit(width);
  const title = count + " " + plural(count, "товар", "товара", "товаров");
  const full = limit >= 165;
  const dense = limit < 128;
  const priceLength = sum.replace(/\s/g, "").length;
  const stacked = !full && 52 + (priceLength + String(count).length) * 8 > limit;
  const fontSize = Math.min(full ? 15 : dense ? 13 : 14,
    (limit - (stacked ? 36 : full ? 72 : 48)) /
    ((priceLength + (stacked ? 0 : full ? title.length * 0.8 : String(count).length)) * 0.65 + 0.5));
  return <Pressable testID="header-cart" accessibilityRole="button"
    accessibilityLabel={`Корзина, товаров: ${count}, сумма: ${sum}`} accessibilityState={{ selected }}
    onPress={() => { if (!selected) { tap(); router.navigate("/cart"); } }}
    style={({ pressed }) => [styles.cart, { opacity: pressed ? 0.85 : 1 }]}>
    <LinearGradient colors={["#9B39FF", "#6500E8"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
      style={[styles.fill, { maxWidth: limit, paddingHorizontal: full ? 12 : 7, gap: full ? 9 : 5 }]}>
      <Ionicons name="bag-handle-outline" size={full ? 22 : 18} color="#fff" />
      <View style={{ flexDirection: stacked ? "column" : "row", alignItems: "center", gap: stacked ? 1 : full ? 9 : 5 }}>
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: "#fff", fontSize: stacked ? 11 : fontSize, fontWeight: "600" }}>
          {full ? title : stacked ? count + " шт." : count}
        </Text>
        {!stacked && <View style={{ height: 17, width: 1, backgroundColor: "rgba(255,255,255,0.38)" }} />}
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: "#fff", fontSize, fontWeight: "800" }}>{sum}</Text>
      </View>
    </LinearGradient>
  </Pressable>;
}

export function ShopHeader() {
  const { width } = useWindowDimensions();
  const dark = useIOS().blurTint === "dark";
  const space = width - 2 * (cartLimit(width) + 15);
  const button = [styles.button, { backgroundColor: dark ? "#402655" : "#fff" }];
  const customer = useAuth((s) => s.customer);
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
      <Wordmark size={Math.max(8, Math.min(20, space / 9.2))} anchor winter={false} light={dark} />
    </View>
  );
}

export function BrandHeader({ title }: { title: string }) {
  const c = useIOS();
  const desktop = useDesktop();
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
