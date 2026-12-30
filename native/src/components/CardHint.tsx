import { brandFill } from "@/brandFill";
import { FitText } from "./FitText";
import { Pressable } from "@/components/Pressable";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { router } from "@/router";
import { useAuth } from "../store/auth";
import { useIOS } from "../ios";
import { tap } from "./ui";
import { SITE_RETAIL_DISCOUNT } from "../siteMode";
import { money } from "../format";
import { colors } from "@/theme";
import { useCartStore } from "@/store/cart";
import { freeCardOffer } from "@/cardPurchase";
import { useCampaign } from "@/useCampaign";

const PINK = "#e82c87";
function useFreeCard() {
  const customer = useAuth(s => s.customer), items = useCartStore(s => s.items), campaign = useCampaign();
  return freeCardOffer(items, customer, Date.now(), campaign).eligible;
}

/**
 * A retail customer («Розница») without a linked loyalty card pays the retail price; with the card —
 * «Скидка по карте». The hint is shown only to them: it goes away once the card is linked and comes back
 * if it is unlinked (customer.hasCard, reloaded after linking / unlinking).
 */
export function useCardHint(): boolean {
  const customer = useAuth((s) => s.customer);
  // cardLinked: any card is linked (hasCard — the card gives the discount price: «900…» / «Максма Скидка»)
  return SITE_RETAIL_DISCOUNT && !!customer && ["retail", "discount"].includes(customer.priceType ?? "") && customer.canPurchaseCard !== false && !(customer.cardLinked ?? customer.hasCard);
}

const openLink = () => {
  tap();
  router.push("/loyalty-add");
};

/** Home: a calm white tile under the search (as the profile's rows) */
export function CardHintTile() {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const free = useFreeCard();
  if (!useCardHint()) return null;
  return (
    <Pressable
      onPress={free ? () => router.push("/cart") : openLink}
      accessibilityRole="button"
      accessibilityLabel={free ? "Карта Косметичка бесплатно по акции" : "Карта Косметичка — привязать свою или оформить за 990 рублей"}
      style={({ pressed }) => [styles.tile, { backgroundColor: c.cell, opacity: pressed ? 0.85 : 1 }, !dark && styles.shadow]}
    >
      <View style={[styles.icon, { backgroundColor: dark ? "rgba(139,61,255,0.22)" : "#F3ECFA" }]}>
        <Ionicons name="card-outline" size={22} color={colors.brand} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.title, { color: c.label }]}>Карта «Косметичка»</Text>
        <Text style={[styles.sub, { color: c.secondary }]}>
          {free ? <Text style={{ color: PINK, fontWeight: "700" }}>Бесплатно по акции — в вашей корзине</Text> : <>Привяжите свою или <Text style={{ color: PINK, fontWeight: "700" }}>оформите за 990 ₽</Text></>}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.chevron} />
    </Pressable>
  );
}

/** Catalog: one gradient line above the goods, explaining the second price */
export function CardHintStrip() {
  const free = useFreeCard();
  if (!useCardHint()) return null;
  return (
    <Pressable onPress={free ? () => router.push("/cart") : openLink} accessibilityRole="button" accessibilityLabel="Карта Косметичка — привязать или оформить" style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
      <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.strip}>
        <Ionicons name="card-outline" size={19} color="#fff" />
        <Text style={styles.stripText} numberOfLines={2}>
          <Text style={{ fontWeight: "800" }}>Карта «Косметичка»</Text>{free ? " — бесплатно по акции, перейти в корзину" : " — привязать или оформить за 990 ₽"}
        </Text>
        <Ionicons name="chevron-forward" size={17} color="#fff" />
      </LinearGradient>
    </Pressable>
  );
}

/** Cart: under «Итого» — the same order with the card, and the link to add it */
export function CardHintTotal({ withCard, now, cardPrice = 990, onFreeCard }: { withCard: number; now: number; cardPrice?: number; onFreeCard?: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const customer = useAuth((s) => s.customer);
  if (!["retail", "discount"].includes(customer?.priceType ?? "") || customer?.hasCard || customer?.canPurchaseCard === false) return null;
  const tint = dark ? "#C9A8FF" : "#6B2BD9";
  return (
    <View style={{ marginTop: 6 }}>
      <View style={styles.totalRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <Ionicons name="card-outline" size={17} color={tint} />
          <FitText minimumFontScale={0.6} style={[styles.totalText, { color: tint, flex: 1, minWidth: 0 }]}>Оформите карту «Косметичка»</FitText>
        </View>
        <FitText minimumFontScale={0.75} style={[styles.totalText, { color: tint, fontWeight: "800", flexShrink: 0, maxWidth: "38%", textAlign: "right" }]}>{money(withCard + cardPrice).replace(/ /g, "\u00a0")}</FitText>
      </View>
      <Text style={{ color: c.secondary, marginTop: 6 }}>Товары по карте: {money(withCard)}. Карта: {cardPrice === 0 ? "бесплатно по акции" : money(cardPrice)}.{withCard + cardPrice < now ? ` Экономия с учётом карты: ${money(now - withCard - cardPrice)}.` : ""}</Text>
      <Pressable onPress={onFreeCard ?? (() => router.push("/loyalty-order"))} accessibilityRole="button" hitSlop={6} style={{ alignSelf: "flex-start", marginTop: 4 }}>
        <Text style={[styles.link, { color: dark ? "#D8B4FE" : colors.brand }]}>{cardPrice === 0 ? "Получить бесплатно" : "Оформить за 990 ₽"} ›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 14, marginTop: 12 },
  shadow: { boxShadow: "0 4px 16px rgba(31,41,55,0.06)" },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15, fontWeight: "700" },
  sub: { fontSize: 13, lineHeight: 17, marginTop: 2 },
  strip: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10 },
  stripText: { flex: 1, color: "#fff", fontSize: 13, lineHeight: 17 },
  totalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  totalText: { fontSize: 15, fontWeight: "600" },
  link: { fontSize: 15, fontWeight: "700" },
});
