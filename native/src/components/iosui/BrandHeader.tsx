import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FavHeart } from "../FavHeart";
import { useCartStore } from "@/store/cart";
import { calculateCart } from "@/pricing";
import { cardPricingCustomer } from "@/cardPurchase";
import { money } from "@/format";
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

export function HeaderCart() {
  useCampaign();
  const items = useCartStore(s => s.items);
  const customer = useAuth(s => s.customer);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const sum = money(calculateCart(items, cardPricingCustomer(items, customer)).total);
  const selected = usePathname() === "/cart";
  const dark = useIOS().blurTint === "dark";
  const tint = selected ? "#fff" : dark ? "#e6ceff" : "#7a20ee";
  const narrow = useWindowDimensions().width < 365;
  return <Pressable testID="header-cart" accessibilityRole="button"
    accessibilityLabel={`Корзина, товаров: ${count}, сумма: ${sum}`} accessibilityState={{ selected }}
    onPress={() => { if (!selected) { tap(); router.navigate("/cart"); } }}
    style={[styles.button, styles.cart, { paddingHorizontal: narrow ? 8 : 12, backgroundColor: selected ? "#7925d6" : dark ? "#402655" : "#fff" }]}>
    <View>
      <Ionicons name="bag-handle-outline" size={23} color={tint} />
      <Count value={count} />
    </View>
    <Text maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}
      style={{ fontSize: narrow ? 13 : 15, fontWeight: "800", color: tint, maxWidth: narrow ? 76 : 105 }}>{sum}</Text>
  </Pressable>;
}

export function ShopHeader() {
  const insets = useSafeAreaInsets();
  const dark = useIOS().blurTint === "dark";
  const [space, setSpace] = useState(118);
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
    <View testID="shop-header" style={[styles.row, { paddingTop: insets.top + 14 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? "Уведомления: есть новые сообщения" : "Уведомления"}
        onPress={() => { tap(); router.push(customer ? "/notifications" : "/login"); }} style={button}>
        <Ionicons name="notifications-outline" size={23} color={dark ? "#e7d9ff" : "#7925d6"} />
        {unread ? <View style={{ position: "absolute", right: 8, top: 8 }}><Count value={notifUnread || 1} /></View> : null}
      </Pressable>
      <Pressable onPress={() => { tap(); router.push("/favorites"); }} accessibilityRole="button" accessibilityLabel="Избранное" style={button}>
        <FavHeart size={23} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }} onLayout={e => setSpace(e.nativeEvent.layout.width)}>
        <Wordmark size={Math.max(8, Math.min(20, space / 9.2))} anchor winter={false} light={dark} />
      </View>
      <HeaderCart />
    </View>
  );
}

export function BrandHeader({ title }: { title: string }) {
  const c = useIOS();
  const desktop = useDesktop();
  return <Text style={[iosText.largeTitle, { color: c.label, marginTop: desktop ? 24 : 4, marginBottom: 14 }]} accessibilityRole="header">{title}</Text>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingBottom: 8 },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 24, boxShadow: "0 4px 14px rgba(114,44,221,0.12)" },
  cart: { width: "auto", flexDirection: "row", gap: 12 },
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
