import { snowEnded } from "@/campaign";
import { brandFill } from "@/brandFill";
import { Skeleton } from "@/components/Skeleton";
import { perfumeBundleActive } from "@/perfumeBundle";
import { loadCartProducts } from "@/cartAssortment";
import { useAssortmentPicker } from "@/components/AssortmentPicker";
import { campaignActive } from "@/campaign";
import { useCampaign } from "@/useCampaign";
import { cardPricingCustomer, cardProductPrice, cardRegistrationError, cardPromotionKey, freeCardOffer, CARD_PRICE } from "@/cardPurchase";
import { getPricingCampaign } from "@/campaignRuntime";
import { useAutomaticGiftCard } from "@/useAutomaticGiftCard";
import { scaleStyles, useCardScale, withFonts } from "@/cardScale";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "@/router";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { api, ApiError, imageUrl } from "@/api";
import { BonusBox, PromoBox } from "@/components/PromoBox";
import type { CheckoutCalc } from "@/api";
import { money, plural } from "@/format";
import { CardHintTotal } from "@/components/CardHint";
import { useAuth, applyCardPurchaseState } from "@/store/auth";
import { useCartStore } from "@/store/cart";
import {
  hasPendingFranchisePrices, calculateCart, minOrderFor, priceFor, promotionalPrice, priceTypeLabel, rawCartTotal, resolveCustomerPriceType, type PriceType,
} from "@/pricing";
import { iosText, useIOS } from "@/ios";
import { BrandHeader } from "@/components/iosui/BrandHeader";
import { useTabBarSpace, VIOLET_ACTION } from "@/components/TabBar";
import { tap } from "@/components/ui";
import type { CartItem, Product } from "@/types";
import { BONUS_SPEND } from "@/siteMode";
import { FitText } from "@/components/FitText";
import { SHOP_ADDRESS, SHOP_MAP_URL } from "@/shop";
import { TierProgress } from "@/components/TierProgress";
import { DESKTOP_WIDE, useDesktop } from "@/useDesktop";
import { colors, themed } from "@/theme";

const PINK = "#e82c87";

/** «Скидка», «Опт» or «Кр. опт» as in the catalog cards («Опт» customer under 5 000 ₽ — «Скидочная»). */
function shortLabel(t: PriceType, wholesaleCustomer = false) {
  if (t === "discount" && wholesaleCustomer) return "Скидочная";
  return t === "big_wholesale" ? "Кр. опт" : priceTypeLabel(t);
}

// latest typed comment (the store is written with a small delay so typing doesn't save the whole cart on every key)
let draft: string | null = null;
const currentComment = () => draft ?? useCartStore.getState().comment;

/** «Комментарий к заказу» with its own state: typing re-renders only this field. */
function CommentInput({ style, placeholderColor }: { style: object; placeholderColor: string }) {
  const stored = useCartStore((s) => s.comment);
  const [value, setValue] = useState(stored);
  useEffect(() => {
    // cleared after an order / changed elsewhere
    if (draft === null) setValue(stored);
  }, [stored]);
  useEffect(() => {
    if (draft === null) return;
    const t = setTimeout(() => {
      useCartStore.getState().setComment(value);
      draft = null;
    }, 400);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <TextInput
      value={value}
      onChangeText={(v) => {
        draft = v;
        setValue(v);
      }}
      onBlur={() => {
        if (draft !== null) useCartStore.getState().setComment(draft);
        draft = null;
      }}
      placeholder="Например: позвонить перед доставкой"
      placeholderTextColor={placeholderColor}
      multiline
      style={style}
    />
  );
}

/** Cart — iOS style, same look as the catalog and profile. Pricing, thresholds and checkout are the existing logic. */
export default function Cart() {
  const pricingCampaign = useCampaign();
  const pricingPolicyKey = JSON.stringify([pricingCampaign, campaignActive(pricingCampaign)]);
  const c = useIOS();
  const k = useCardScale();
  const dark = c.blurTint === "dark";
  const bottomSpace = useTabBarSpace();
  // computer: the goods on the left, «Ваш заказ» (delivery, comment, total, «Оформить») on the right
  const desktop = useDesktop();
  const listRef = useRef<FlatList<CartItem>>(null);
  const [showJump, setShowJump] = useState(false);
  const geo = useRef({ y: 0, h: 0, content: 0 });
  const customer = useAuth((s) => s.customer);
  // «Заберу в магазине» (the address field hides) or delivery to an address — not required, the manager calls
  const [pickup, setPickup] = useState(false);
  const [address, setAddress] = useState("");
  const addressTouched = useRef(false);
  useEffect(() => {
    // the profile address as the default, until the customer types his own
    if (!addressTouched.current) setAddress(customer?.address ?? "");
  }, [customer?.address]);
  const snowNotice = useCartStore(s => s.snowNotice) && snowEnded();
  const storedItems = useCartStore((s) => s.items);
  const giftCard = useAutomaticGiftCard();
  const items = useMemo(() => storedItems.map(i => i.cardRegistration ? cardProductPrice(i, i.cardRegistration.free || giftCard.offer.eligible ? 0 : CARD_PRICE) : i), [storedItems, giftCard.offer.eligible]);

  // prices in the cart are the ones seen when the product was added; refresh them for the signed-in
  // customer (a product added before signing in has only the retail price — the order would then be
  // priced differently by the site than the cart shows)
  const priceKey = `${customer?.id ?? 0}:${customer?.priceType ?? ""}`;
  const productIdsKey = useMemo(() => [...new Set(items.map(i => i.id))].sort((a, b) => a - b).join(","), [items]);
  useFocusEffect(useCallback(() => {
    if (!productIdsKey) return;
    let alive = true;
    const ids = productIdsKey.split(",").map(Number);
    void loadCartProducts(ids, batch => api.productsByIds(batch)).then(fresh => {
      if (alive) useCartStore.getState().refreshProducts(fresh, new Set(ids));
    }).catch(() => {});
    return () => { alive = false; };
  }, [priceKey, productIdsKey, pricingPolicyKey]));
  const cardInCart = items.find((i) => i.cardRegistration);
  const cartCustomer = cardPricingCustomer(items, customer);
  const setQty = useCartStore((s) => s.setQuantity);
  const remove = useCartStore((s) => s.remove);
  const clear = useCartStore((s) => s.clear);
  const setComment = useCartStore((s) => s.setComment);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [problemProductId, setProblemProductId] = useState<number | null>(null);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const editingKinds = useRef(false);
  const editKinds = async (id: number) => {
    if (editingKinds.current) return;
    editingKinds.current = true;
    const owner = useAuth.getState().customer?.id;
    setEditingProductId(id);
    try {
      const [product, response] = await Promise.all([api.product(id), api.variants(id)]);
      if (owner !== useAuth.getState().customer?.id || !useCartStore.getState().items.some(i => i.id === id)) return;
      if (!product.assortmentEnabled || !response.variants.length) throw new Error("Сейчас нет доступных видов. Удалите этот товар из корзины или дождитесь поступления.");
      useCartStore.getState().refreshProducts(new Map([[id, product]]));
      useAssortmentPicker.getState().edit(product, response.variants);
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось загрузить виды"); }
    finally { editingKinds.current = false; setEditingProductId(null); }
  };

  // a second tap before the re-render must not send the same order twice
  const submitting = useRef(false);
  // one id per order attempt: a repeat tap after a lost answer gets the first order back, not a second one
  // (site: lib/idempotency.ts); a changed cart is a new order
  const requestId = useRef<string | null>(null);
  useEffect(() => {
    requestId.current = null;
  }, [items]);
  // promo code and bonuses — the site calculates them with MAXMA for the current cart
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoErr, setPromoErr] = useState("");
  const [spend, setSpend] = useState(false);
  const [calc, setCalc] = useState<CheckoutCalc | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);
  const calcSeq = useRef(0);
  const cartKey = useMemo(() => JSON.stringify(items.map((i) => [i.id, i.quantity, i.variantId ?? null, i.variantName ?? null, i.variantIssue ?? null, i.cardRegistration ?? null, i.giftBundleId ?? null, i.giftRole ?? null])), [items]);
  useEffect(() => { setError(""); setProblemProductId(null); }, [cartKey]);
  const firstVariantProblem = items.find(i => i.variantIssue || i.assortmentEnabled && i.variantId == null && !i.variantName);
  const fixProductId = problemProductId ?? firstVariantProblem?.id;
  const maxRef = useRef(0);
  maxRef.current = calc?.bonuses?.maxToApply ?? maxRef.current;
  // price type switched in the profile (retail ↔ wholesale): bonuses are retail-only — start over
  const priceType = customer?.priceType ?? null;
  useEffect(() => {
    setSpend(false);
    maxRef.current = 0;
  }, [priceType, customer?.id, customer?.cardLinked]);
  useEffect(() => {
    if (!customer || items.length === 0) {
      setCalc(null);
      return;
    }
    setCalc(null);
    const my = ++calcSeq.current;
    setCalcBusy(true);
    const t = setTimeout(async () => {
      try {
        const lines = useCartStore
          .getState()
          .items.filter((i) => Number.isInteger(i.quantity) && i.quantity > 0)
          .map((i) => ({ id: i.id, quantity: i.quantity, giftBundleId: i.giftBundleId, giftRole: i.giftRole, variantId: i.variantId, variantName: i.variantName ?? null, cardRegistration: i.cardRegistration }));
        // «Списать бонусы» on: ask for the last known maximum — the site re-asks MAXMA if it changed
        const want = spend ? Math.max(1, maxRef.current || calc?.bonuses?.balance || 1) : 0;
        const r = await api.checkoutCalc({ items: lines, promocode: promoCode ?? undefined, applyBonuses: want });
        if (my !== calcSeq.current) return;
        if (typeof r.cardOffer?.canPurchaseCard === "boolean" && (r.cardOffer.canPurchaseCard !== customer.canPurchaseCard || r.cardOffer.cardPurchaseOrderId !== customer.cardPurchaseOrderId)) {
          applyCardPurchaseState(customer.id, { canPurchaseCard: r.cardOffer.canPurchaseCard, cardPurchaseOrderId: r.cardOffer.cardPurchaseOrderId });
        }
        // An older saved cart may cross the gift threshold at today's prices.
        if (r.cardOffer && r.cardOffer.eligible !== giftCard.offer.eligible) {
          const ids = [...new Set(useCartStore.getState().items.map(i => i.id))];
          const fresh = await loadCartProducts(ids, batch => api.productsByIds(batch));
          if (my !== calcSeq.current || useAuth.getState().customer?.id !== customer.id) return;
          useCartStore.getState().refreshProducts(fresh, new Set(ids));
        }
        setCalc(r);
        if (promoCode && !r.promo) {
          // the code doesn't fit (any more): show why and drop it
          setPromoErr(r.promoError || "Промокод не подходит");
          setPromoCode(null);
        }
      } catch (e) {
        if (my !== calcSeq.current) return;
        if (giftCard.reject(e)) {
          setCalc(null);
          const ids = [...new Set(useCartStore.getState().items.map(i => i.id))];
          try {
            const fresh = await loadCartProducts(ids, batch => api.productsByIds(batch));
            if (useAuth.getState().customer?.id === customer.id) useCartStore.getState().refreshProducts(fresh, new Set(ids));
          } catch { /* The gift is already removed; retry or skip remains available offline. */ }
          return;
        }
        // the site without this feature yet / no network: plain cart total, no promo or bonuses
        setCalc(null);
        if (promoCode) {
          setPromoErr(e instanceof Error ? e.message : "Не удалось проверить промокод");
          setPromoCode(null);
        }
      } finally {
        if (my === calcSeq.current) setCalcBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // hasCard: on the website a linked / unlinked card changes the prices
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id, priceType, customer?.hasCard, customer?.cardLinked, customer?.canPurchaseCard, cartKey, promoCode, spend, pricingPolicyKey]);

  // «Опт»: the price by the order sum — less than 5 000 ₽ discount, from 5 000 wholesale, from 50 000 big wholesale
  const pricing = calculateCart(items, cartCustomer);
  const active = pricing.tier;
  const total = pricing.total;
  const checkoutTotal = calc?.total ?? total;
  const pendingFranchisePrices = hasPendingFranchisePrices(items, customer);
  const orderMinimum = minOrderFor(customer, items, pendingFranchisePrices);
  const minimumShortfall = Math.max(0, orderMinimum - checkoutTotal);
  const campaign = calc?.wholesalePromo ?? (pricing.percent > 0 ? { name:pricingCampaign.name, percent:pricing.percent, discount:pricing.discount } : null);
  const wholesaleCustomer = resolveCustomerPriceType(customer) === "wholesale";
  const hasShock = items.some(item => promotionalPrice(item, active) !== null);
  const allShock = items.every(item => promotionalPrice(item, active) !== null);
  const cartPriceLabel = wholesaleCustomer && active === "discount" && hasShock
    ? allShock ? "Акция розница" : "Скидочная + акция" : shortLabel(active, wholesaleCustomer);
  const count = items.reduce((s, i) => s + i.quantity, 0);

  const bg = "transparent";
  const card = [styles.card, { backgroundColor: c.cell }, !dark && styles.shadow];
  const soft = dark ? "#352044" : "#F2F2F7";
  const pinkSoft = dark ? "rgba(232,44,135,0.16)" : "#FCEFF7";

  if (items.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: 4, paddingHorizontal: 16 }}>
        <View style={styles.wrap}>
          <BrandHeader title="Корзина" />
        </View>
        <View style={[styles.empty, { paddingBottom: bottomSpace }]}>
          <View style={[styles.emptyIcon, { backgroundColor: "rgba(139,61,255,0.1)" }]}>
            <Ionicons name="bag-outline" size={38} color={colors.brand} />
          </View>
          <Text style={[iosText.title2, { color: c.label, textAlign: "center" }]}>Корзина пуста</Text>
          <Text style={[iosText.subhead, { color: c.secondary, textAlign: "center", marginTop: 6 }]}>
            Добавляйте товары из каталога — они сохранятся здесь
          </Text>
          <GradientButton title="Перейти в каталог" icon="grid-outline" onPress={() => router.navigate("/catalog")} style={{ marginTop: 22, alignSelf: "stretch" }} />
        </View>
      </View>
    );
  }

  const checkout = async (noBonuses = false) => {
    if (submitting.current || editingKinds.current || useAssortmentPicker.getState().data) return;
    if (!customer) {
      router.push("/login");
      return;
    }
    if (items.some(i => i.giftBundleId) && !perfumeBundleActive(getPricingCampaign())) { setError("Акция «1+2 в подарок» завершена. Удалите набор из корзины."); return; }
    if (giftCard.busy || giftCard.waitingForCard) { setError("Дождитесь добавления бесплатной карты или выберите оформление без неё."); return; }
    if (cardInCart && cardRegistrationError(cardInCart.cardRegistration)) { router.push("/loyalty-order"); return; }
    if (minimumShortfall > 0) { setError(`Минимальная сумма заказа — ${money(orderMinimum)}. Добавьте товары ещё на ${money(minimumShortfall)}.`); return; }
    submitting.current = true;
    setLoading(true);
    setError("");
    try {
      // the latest cart from the store (not this render's copy), whole positive quantities only
      const currentIds = [...new Set(useCartStore.getState().items.map(i => i.id))];
      const fresh = await loadCartProducts(currentIds, batch => api.productsByIds(batch));
      if (useAuth.getState().customer?.id !== customer.id) return;
      useCartStore.getState().refreshProducts(fresh, new Set(currentIds));
      const state = useCartStore.getState();
      const lines = state.items.filter((i) => Number.isInteger(i.quantity) && i.quantity > 0);
      const currentPolicy = getPricingCampaign();
      if (pricingPolicyKey !== JSON.stringify([currentPolicy, campaignActive(currentPolicy)])) {
        setError("Условия покупки изменились. Проверьте сумму и подтвердите заказ ещё раз.");
        return;
      }
      if (!lines.some(i => i.cardRegistration) && freeCardOffer(lines, customer, Date.now(), currentPolicy).eligible
        && /^(7|8)\d{10}$/.test(customer.phone?.replace(/\D/g, "") ?? "")
        && state.freeCardDeclinedFor !== cardPromotionKey(currentPolicy)) {
        giftCard.retry();
        setError("По актуальным ценам вам доступна бесплатная карта. Добавляем её перед оформлением.");
        return;
      }
      if (lines.some(i => i.cardRegistration && cardRegistrationError(i.cardRegistration))) { router.push("/loyalty-order"); return; }
      const needsKind = lines.find(i => i.variantIssue || i.assortmentEnabled && i.variantId == null && !i.variantName);
      if (needsKind) {
        setProblemProductId(needsKind.id);
        setError(`«${needsKind.name}»: ${needsKind.variantIssue === "unavailable" ? "выбранный вид больше недоступен" : "есть товар без выбранного вида"}. Выберите виды в корзине.`);
        await editKinds(needsKind.id);
        return;
      }
      if (lines.length === 0) return;
      if (customer.hasCard && lines.some((i) => i.cardRegistration)) {
        setError("Скидочная карта уже оформлена. Уберите карту из корзины — скидочные цены сохранятся."); return;
      }
      const blocked = lines.filter((i) => i.gone || i.stock === 0);
      if (blocked.length) {
        setError(`Нельзя заказать: ${blocked.map((i) => i.name).slice(0, 3).join(", ")}${blocked.length > 3 ? "…" : ""}. Удалите эти товары из корзины.`);
        return;
      }
      requestId.current ??= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      const r = await api.createOrder(
        lines.map((i) => ({ id: i.id, quantity: i.quantity, giftBundleId: i.giftBundleId, giftRole: i.giftRole, variantId: i.variantId, variantName: i.variantName ?? null, variantImageUrl: i.variantImageUrl ?? null, cardRegistration: i.cardRegistration })),
        currentComment().trim(),
        { promocode: promoCode && calc?.promo?.code === promoCode ? promoCode : undefined, applyBonuses: spend && !noBonuses ? calc?.bonuses?.applied ?? 0 : 0, pickup, address: pickup ? undefined : address.trim() || undefined, requestId: requestId.current }
      );
      requestId.current = null;
      if (lines.some(i => i.cardRegistration)) applyCardPurchaseState(customer.id, { canPurchaseCard: false, cardPurchaseOrderId: r.orderId });
      clear();
      setPromoCode(null);
      setSpend(false);
      setCalc(null);
      if (r.loyaltyWarning) Alert.alert("Бонусы", r.loyaltyWarning);
      draft = null;
      setComment("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: "/order-success", params: { id: String(r.orderId) } });
    } catch (e) {
      // MAXMA didn't confirm the bonuses: nothing was ordered — retry, or order without bonuses
      if (giftCard.reject(e)) return;
      if (e instanceof ApiError && e.code === "bonuses_unavailable") {
        Alert.alert("Не удалось списать бонусы", e.message, [
          { text: "Отмена", style: "cancel" },
          { text: "Повторить", onPress: () => setTimeout(() => checkout(), 0) },
          {
            text: "Без бонусов",
            onPress: () => {
              setSpend(false);
              setTimeout(() => checkout(true), 0);
            },
          },
        ]);
        return;
      }
      if (e instanceof ApiError && e.productId && e.code?.startsWith("assortment_")) setProblemProductId(e.productId);
      setError(e instanceof Error ? e.message : "Не удалось оформить заказ");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      // the login expired on the server: show the signed-out state instead of failing again and again
      if (e instanceof ApiError && e.status === 401) useAuth.getState().refresh();
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const kindsButton = (item: CartItem) => item.assortmentEnabled || item.variantId || item.variantIssue ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`Выбрать виды: ${item.name}`} disabled={editingProductId !== null} onPress={() => void editKinds(item.id)} style={{ marginTop: 6, paddingVertical: 6, alignSelf: "flex-start" }}>
      {editingProductId === item.id ? <View style={{width: 120}}><Skeleton kind="count" /></View> : <Text style={{ color: item.variantIssue ? "#E5484D" : colors.brand, fontWeight: "700", fontSize: 14 }}>{item.variantIssue ? "Выбрать виды" : "Изменить виды"}</Text>}
      {item.variantIssue ? <Text style={{ color: "#E5484D", fontSize: 12, marginTop: 3 }}>{item.variantIssue === "required" ? "Вид не выбран" : "Вид больше недоступен"} · {item.quantity} шт.</Text> : null}
    </Pressable>
  ) : null;
  const renderItem = ({ item }: { item: CartItem }) => {
    if (item.giftBundleId) {
      const img = imageUrl(item.images?.[0]?.path, 160);
      const gift = item.giftRole === "gift";
      return <View style={[styles.card, { backgroundColor: c.cell, padding: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 }]}>
        <Pressable onPress={() => router.push(`/product/${item.id}`)} accessibilityLabel={item.name} style={{ width: 62, height: 80, backgroundColor: "white", borderRadius: 12 }}>
          {img ? <Image source={{ uri: img }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : null}
        </Pressable>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={{ color: gift ? "#15965b" : PINK, fontWeight: "800", fontSize: 13 }}>{gift ? "ПОДАРОК · 1+2" : "ПОКУПКА · 1+2"}</Text>
          <Text style={{ color: c.label, fontWeight: "600", fontSize: 15 }} numberOfLines={2}>{item.name}</Text>
          <Text style={{ color: c.secondary, fontSize: 12 }}>{item.quantity} шт. · {item.quantity > 1 ? `Наборов: ${item.quantity} · ` : ""}3 флакона за 999 ₽</Text>
          <Text style={{ color: gift ? "#15965b" : PINK, fontWeight: "800", fontSize: 21 }}>{gift ? "0 ₽ · В подарок" : money(999 * item.quantity)}</Text>
          {item.gone || item.stock === 0 ? <Text style={{ color: "#E5484D", fontSize: 12 }}>Аромат недоступен — выберите набор заново.</Text> : null}
          {!gift || !items.some(i => i.giftBundleId === item.giftBundleId && i.giftRole === "paid") ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 4 }}>
            <Pressable onPress={() => router.push({ pathname: "/perfume-offer", params: { replaceBundle: item.giftBundleId } })} accessibilityRole="button"><Text style={{ color: colors.brand, fontWeight: "600", paddingVertical: 8 }}>Изменить ароматы</Text></Pressable>
            <Pressable onPress={() => remove(item.cartKey)} accessibilityRole="button"><Text style={{ color: PINK, paddingVertical: 8 }}>Убрать набор</Text></Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text style={{ color: c.secondary }}>Наборов:</Text>
              <Pressable onPress={() => useCartStore.getState().setBundleQuantity(item.giftBundleId!, item.quantity - 1)} accessibilityRole="button" accessibilityLabel="Уменьшить количество наборов" style={{ padding: 8 }}><Ionicons name="remove-circle-outline" size={25} color={colors.brand} /></Pressable>
              <Text style={{ color: c.label, fontWeight: "700" }}>{item.quantity}</Text>
              <Pressable onPress={() => useCartStore.getState().setBundleQuantity(item.giftBundleId!, item.quantity + 1)} accessibilityRole="button" accessibilityLabel="Увеличить количество наборов" style={{ padding: 8 }}><Ionicons name="add-circle" size={25} color={colors.brand} /></Pressable>
            </View>
          </View> : null}
        </View>
      </View>;
    }

    if (item.cardRegistration) return (
      <View style={[styles.card, { backgroundColor: c.cell, padding: 18, marginBottom: 12, gap: 8 }]}>
        <Text style={{ color: c.label, fontSize: 18, fontWeight: "700" }}>Карта «Косметичка» · {money(item.retailPrice ?? CARD_PRICE)}</Text>
        <Text style={{ color: c.secondary }}>{item.cardRegistration.free ? "Бесплатно по акции. " : ""}{item.cardRegistration.fullName || "Укажите ФИО владельца"}{item.cardRegistration.birthDate ? ` · ${item.cardRegistration.birthDate}` : ""}</Text>
        <Text style={{ color: c.secondary }}>Скидочные цены применены к товарам этого заказа.</Text>
        <Pressable onPress={() => router.push("/loyalty-order")} accessibilityRole="button" accessibilityLabel="Данные владельца карты" style={{ paddingVertical: 8 }}><Text style={{ color: colors.brand, fontWeight: "700" }}>{cardRegistrationError(item.cardRegistration) ? "Заполнить данные владельца карты" : "Изменить данные владельца карты"}</Text></Pressable>
        <Pressable onPress={() => giftCard.removeCard(item.cartKey)} accessibilityRole="button" accessibilityLabel="Убрать карту из корзины" style={{ paddingVertical: 10 }}><Text style={{ color: PINK }}>Убрать карту из корзины</Text></Pressable>
      </View>
    );
    // the line card: 0.8 on a phone (cardScale.ts)
    const li = k === 1 ? lineBase : linePhone;
    const lk = k === 1 ? 1 : CART_LINE_SCALE;
    const img = item.variantImageUrl ? imageUrl(item.variantImageUrl) : imageUrl(item.images?.[0]?.path, 160);
    const price = priceFor(item, active);
    const pricePending = active === "franchise" && price <= 0;
    const shock = promotionalPrice(item, active);
    const min = item.assortmentEnabled || item.variantId ? 1 : Math.max(1, item.minOrderQty ?? 1);
    const stock = typeof item.stock === "number" && item.stock > 0 ? item.stock : null;
    const totalForProduct = items.filter(i => i.id === item.id).reduce((s, i) => s + i.quantity, 0);
    const atMax = stock !== null && totalForProduct >= stock;
    // a guest's stock is only a label value (10 = «мало», 9999 = «больше 10»): no exact number shown
    const showStock = atMax && !!customer;
    // can't be ordered: removed from the catalogue, or none left
    const unavailable = item.gone ? "Товар больше не продаётся — удалите его из корзины" : item.stock === 0 ? "Нет в наличии — удалите или дождитесь поступления" : null;
    const minus = () => {
      tap();
      const n = item.quantity - 1;
      setQty(item.cartKey, n < min ? 0 : n);
    };
    const plus = () => {
      if (atMax) return;
      tap();
      setQty(item.cartKey, item.quantity + 1);
    };
    if (desktop) {
      // computer: one row — photo, name, price per piece, «− n +», sum, remove
      return (
        <View style={[card, styles.deskLine]}>
          <Pressable onPress={() => router.push(`/product/${item.id}`)} accessibilityLabel={item.name} style={styles.deskPhoto}>
            {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} /> : <Ionicons name="image-outline" size={24} color={c.secondary} />}
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            {item.brand?.name ? (
              <Text style={[styles.deskBrand, { color: c.secondary }]} numberOfLines={1}>
                {item.brand.name.toUpperCase()}
              </Text>
            ) : null}
            <Pressable onPress={() => router.push(`/product/${item.id}`)}>
              <Text style={[styles.deskName, { color: c.label }]} numberOfLines={2}>
                {item.name}
              </Text>
            </Pressable>
            {item.variantName ? <Text style={lineBase.variant}>{item.variantName}</Text> : null}
            {kindsButton(item)}
            <Text style={{ color: c.secondary, fontSize: 13, marginTop: 3 }}>{shock !== null ? "Акция · " : ""}{pricePending ? "Цена не установлена" : `${money(price)} за шт.`}</Text>
            {unavailable ? (
              <Text style={[styles.stockHint, { color: "#E5484D", fontWeight: "600" }]}>{unavailable}</Text>
            ) : showStock ? (
              <Text style={[styles.stockHint, { color: c.secondary }]}>В наличии {stock} шт.</Text>
            ) : null}
          </View>
          <View style={[lineBase.stepper, { backgroundColor: soft }]}>
            <Pressable onPress={minus} accessibilityLabel="Уменьшить количество" style={styles.deskStepBtn}>
              <Ionicons name="remove" size={20} color={c.label} />
            </Pressable>
            <Text style={[styles.deskQty, { color: c.label }]}>{item.quantity}</Text>
            <Pressable onPress={plus} disabled={atMax} accessibilityLabel="Увеличить количество" style={{ opacity: atMax ? 0.4 : 1 }}>
              <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.deskPlus}>
                <Ionicons name="add" size={20} color="#fff" />
              </LinearGradient>
            </Pressable>
          </View>
          <FitText style={styles.deskSum}>{pricePending ? "Уточняется" : money(price * item.quantity)}</FitText>
          <Pressable
            onPress={() => {
              tap();
              remove(item.cartKey);
            }}
            accessibilityLabel="Удалить из корзины"
            style={[styles.deskRemove, { backgroundColor: soft }]}
          >
            <Ionicons name="close" size={17} color={c.secondary} />
          </Pressable>
        </View>
      );
    }
    return (
      <View style={[card, li.item, styles.wrap]}>
        <Pressable onPress={() => router.push(`/product/${item.id}`)} accessibilityLabel={item.name} style={li.photo}>
          {img ? (
            <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
          ) : (
            <Ionicons name="image-outline" size={28 * lk} color={c.secondary} />
          )}
        </Pressable>
        <View style={{ flex: 1, paddingRight: 26 * lk }}>
          {item.brand?.name ? (
            <Text style={[li.brand, { color: c.secondary }]} numberOfLines={1}>
              {item.brand.name.toUpperCase()}
            </Text>
          ) : null}
          <Text style={[li.name, { color: c.label }]} numberOfLines={k === 1 ? undefined : 2}>{item.name}</Text>
          {item.variantName ? <Text style={li.variant}>{item.variantName}</Text> : null}
          {kindsButton(item)}
          <Text style={[li.unit, { color: c.secondary }]}>
            {shock !== null ? "Акция · " : ""}{pricePending ? "Цена не установлена" : `${money(price)} × ${item.quantity}`}
          </Text>
          <FitText style={li.sum}>
            {pricePending ? "Уточняется" : money(price * item.quantity)}
          </FitText>
          <View style={li.stepRow}>
            <View style={[li.stepper, { backgroundColor: soft }]}>
              <Pressable onPress={minus} hitSlop={6} accessibilityLabel="Уменьшить количество" style={li.stepBtn}>
                <Ionicons name="remove" size={22 * lk} color={c.label} />
              </Pressable>
              <View style={[li.qtyBox, { backgroundColor: c.cell }]}>
                <Text style={[li.qty, { color: c.label }]}>{item.quantity}</Text>
              </View>
              <Pressable onPress={plus} disabled={atMax} hitSlop={6} accessibilityLabel="Увеличить количество" style={{ opacity: atMax ? 0.4 : 1 }}>
                <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={li.plus}>
                  <Ionicons name="add" size={24 * lk} color="#fff" />
                </LinearGradient>
              </Pressable>
            </View>
          </View>
          {unavailable ? (
            <Text style={[styles.stockHint, { color: "#E5484D", fontWeight: "600" }]}>{unavailable}</Text>
          ) : showStock ? (
            <Text style={[styles.stockHint, { color: c.secondary }]}>В наличии {stock} шт.</Text>
          ) : null}
        </View>
        <Pressable
          hitSlop={10}
          onPress={() => {
            tap();
            remove(item.cartKey);
          }}
          accessibilityLabel="Удалить из корзины"
          style={[li.remove, { backgroundColor: soft }]}
        >
          <Ionicons name="close" size={17 * lk} color={c.secondary} />
        </Pressable>
      </View>
    );
  };

  // a long cart: «Оформить заказ» is far below — a small bar above the tab bar takes the customer there
  // (checked on scroll and when the list's size changes — a long cart shows the bar before any scroll)
  const checkJump = () => {
    const g = geo.current;
    const far = g.h > 0 && g.content - (g.y + g.h) > 520;
    setShowJump((was) => (was === far ? was : far));
  };
  const onListScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    geo.current = { y: contentOffset.y, h: layoutMeasurement.height, content: contentSize.height };
    checkJump();
  };

  const clearButton = (
            <Pressable
              onPress={() =>
                Alert.alert("Очистить корзину?", undefined, [
                  { text: "Отмена", style: "cancel" },
                  { text: "Очистить", style: "destructive", onPress: clear },
                ])
              }
              accessibilityRole="button"
              style={styles.clear}
            >
              <Ionicons name="trash-outline" size={20} color={c.secondary} />
              <Text style={[iosText.body, { color: c.secondary }]}>Очистить корзину</Text>
            </Pressable>
  );
  // delivery / pickup, comment, promo, total and «Оформить заказ»: under the goods on a phone,
  // a column on the right on a computer
  const checkoutPanel = (
    <>
            {/* how the order is received: «Заберу в магазине» or an address for the delivery */}
            <View style={[styles.pickup, { backgroundColor: dark ? "#2B193D" : "#EEEEF3" }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[iosText.body, { color: c.label, fontWeight: "600" }]}>Заберу в магазине</Text>
                <Pressable onPress={() => Linking.openURL(SHOP_MAP_URL).catch(() => {})} accessibilityRole="link" accessibilityLabel={`${SHOP_ADDRESS}, открыть на карте`} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }}>
                  <Ionicons name="location-outline" size={14} color={colors.brand} />
                  <FitText minimumFontScale={0.65} style={{ flex: 1, minWidth: 0, color: colors.brand, fontSize: 14, textDecorationLine: "underline" }}>{SHOP_ADDRESS}</FitText>
                </Pressable>
              </View>
              <Switch
                value={pickup}
                onValueChange={(v) => {
                  tap();
                  setPickup(v);
                }}
                trackColor={{ true: colors.brand, false: dark ? "#4A3560" : "#D1D1D6" }}
                thumbColor="#fff"
                {...({ activeThumbColor: "#fff" } as object)}
                accessibilityLabel="Заберу в магазине"
              />
            </View>
            {!pickup ? (
              <>
                <Text style={[styles.label, { color: c.label }]}>Адрес для доставки</Text>
                <TextInput
                  value={address}
                  onChangeText={(t) => {
                    addressTouched.current = true;
                    setAddress(t);
                  }}
                  placeholder="Город, улица, дом"
                  placeholderTextColor={c.secondary}
                  multiline
                  autoComplete="street-address"
                  accessibilityLabel="Адрес для доставки"
                  style={[styles.comment, { backgroundColor: dark ? "#2B193D" : "#EEEEF3", color: c.label }]}
                />
              </>
            ) : null}

            <Text style={[styles.label, { color: c.label }]}>Комментарий к заказу</Text>
            <CommentInput style={[styles.comment, { backgroundColor: dark ? "#2B193D" : "#EEEEF3", color: c.label }]} placeholderColor={c.secondary} />

            {customer ? (
              <PromoBox
                applied={promoCode}
                name={calc?.promo?.name}
                discount={calc?.promo?.discount}
                error={promoErr}
                busy={calcBusy && !!promoCode}
                onApply={(code) => {
                  setPromoErr("");
                  setPromoCode(code);
                }}
                onRemove={() => {
                  setPromoErr("");
                  setPromoCode(null);
                }}
              />
            ) : null}
            {customer && calc?.bonuses && BONUS_SPEND ? <BonusBox bonuses={calc.bonuses} on={spend} onToggle={setSpend} busy={calcBusy && spend} /> : null}

            {/* «Опт»: the price by the order sum — how much more to the next price, right above «Оформить заказ» */}
            <TierProgress items={items} customer={customer} dark={dark} />

            <View style={[styles.summary, { backgroundColor: pinkSoft }]}>
              <View style={styles.sumRow}>
                <Text style={[iosText.subhead, { color: c.secondary }]}>
                  {count} {plural(count, "товар", "товара", "товаров")}
                </Text>
                <Text style={[iosText.subhead, { color: c.secondary }]}>
                  Цена: <Text style={{ color: PINK }}>{cartPriceLabel}</Text>
                </Text>
              </View>
              {(campaign?.discount ?? 0) > 0 || (calc && (calc.promo || (spend && calc.bonuses?.applied))) ? (
                <>
                  <View style={[styles.sumRow, { marginTop: 6 }]}>
                    <Text style={[iosText.body, { color: c.label }]}>Сумма</Text>
                    <Text style={[iosText.body, { color: c.label }]}>{money(calc?.subtotal ?? pricing.subtotal)}</Text>
                  </View>
                  {campaign && campaign.discount > 0 ? (
                    <View style={[styles.sumRow, { marginTop: 2 }]}>
                      <Text style={[iosText.body, { color: "#1f8a3b" }]}>{campaign.name} · {campaign.percent}%</Text>
                      <Text style={[iosText.body, { color: "#1f8a3b" }]}>−{money(campaign.discount)}</Text>
                    </View>
                  ) : null}
                  {calc?.promo ? (
                    <View style={[styles.sumRow, { marginTop: 2 }]}>
                      <Text style={[iosText.body, { color: "#1f8a3b" }]}>Скидка по промокоду</Text>
                      <Text style={[iosText.body, { color: "#1f8a3b" }]}>−{money(calc.promo.discount)}</Text>
                    </View>
                  ) : null}
                  {spend && calc?.bonuses?.applied ? (
                    <View style={[styles.sumRow, { marginTop: 2 }]}>
                      <Text style={[iosText.body, { color: colors.brand }]}>Списано бонусов</Text>
                      <Text style={[iosText.body, { color: colors.brand }]}>−{money(calc.bonuses.applied)}</Text>
                    </View>
                  ) : null}
                </>
              ) : null}
              <View style={[styles.sumRow, { marginTop: 4 }]}>
                <Text style={[styles.totalLabel, { color: c.label }]}>{pendingFranchisePrices ? "Сумма" : "Итого сейчас"}</Text>
                {customer && calcBusy && !calc ? <View style={{ width: "34%" }}><Skeleton kind="count" /></View> : <FitText style={styles.total}>
                  {pendingFranchisePrices && checkoutTotal <= 0 ? "Уточняется" : money(checkoutTotal)}
                </FitText>}
              </View>
              {/* retail without a loyalty card: the same cart with the card */}
              {!cardInCart ? <CardHintTotal withCard={rawCartTotal(items, "discount")} now={total} cardPrice={giftCard.offer.cardPrice} onFreeCard={giftCard.offer.eligible ? giftCard.retry : undefined} /> : null}
            </View>
            {customer?.cardPurchaseOrderId && !customer.hasCard ? <View style={{ padding: 14, marginBottom: 12, borderRadius: 14, backgroundColor: pinkSoft, gap: 7 }}><Text style={{ color: c.label }}>Карта уже заказана в заказе №{customer.cardPurchaseOrderId}. Повторная карта не нужна. Скидочные цены в следующих заказах станут доступны после оформления карты на кассе.</Text><Pressable accessibilityRole="button" onPress={() => router.push(`/order/${customer.cardPurchaseOrderId}`)}><Text style={{ color: colors.brand, fontWeight: "700" }}>Посмотреть заказ с картой →</Text></Pressable></View> : null}
            {giftCard.notice && !customer?.cardPurchaseOrderId ? <View accessibilityLiveRegion="polite" style={{ padding: 14, marginBottom: 12, borderRadius: 14, backgroundColor: pinkSoft }}><Text style={{ color: c.label }}>{giftCard.notice}</Text></View> : null}
            {giftCard.waitingForCard && !giftCard.busy ? <View style={{ gap: 10, marginBottom: 14 }}><GradientButton title="Повторить добавление карты" onPress={giftCard.retry} /><Pressable onPress={giftCard.skip} accessibilityRole="button"><Text style={{ color: PINK, textAlign: "center", padding: 10 }}>Оформить без новой карты</Text></Pressable></View> : null}

            {pendingFranchisePrices ? <Text style={{ color: c.secondary, fontSize: 14, lineHeight: 20, marginBottom: 14 }}>Сумма предварительная: в заказе есть товары без установленной цены. Менеджер установит цены в 1С; окончательная сумма будет уточнена.</Text> : null}
            {fixProductId ? <Pressable accessibilityRole="button" onPress={() => void editKinds(fixProductId)} disabled={editingProductId !== null} style={{ marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: pinkSoft }}>
              <Text style={{ color: "#E5484D", fontWeight: "600" }}>В корзине есть товар без доступного вида</Text>
              {editingProductId !== null ? <View style={{width: 120}}><Skeleton kind="count" /></View> : <Text style={{ color: colors.brand, fontWeight: "700", marginTop: 6 }}>{"Выбрать виды и сохранить корзину"}</Text>}
            </Pressable> : null}
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#FF3B30" />
                <Text style={[iosText.subhead, { color: "#FF3B30", flex: 1 }]}>{error}</Text>
              </View>
            ) : null}
            {minimumShortfall > 0 ? <View style={{ borderRadius: 14, padding: 14, marginBottom: 12, backgroundColor: pinkSoft }} accessibilityRole="alert">
              <Text style={{ color: c.label, fontWeight: "700" }}>Минимальная сумма заказа — {money(orderMinimum)}</Text>
              <Text style={{ color: c.secondary, marginTop: 4 }}>Добавьте товары ещё на {money(minimumShortfall)}.</Text>
            </View> : null}
            {!customer ? (
              <Text style={[iosText.footnote, { color: c.secondary, textAlign: "center", marginBottom: 8 }]}>
                Чтобы оформить заказ, войдите в аккаунт
              </Text>
            ) : null}
            <GradientButton
              disabled={minimumShortfall > 0 || editingProductId !== null || giftCard.waitingForCard}
              title={minimumShortfall > 0 ? `Добавьте ещё на ${money(minimumShortfall)}` : cardInCart && cardRegistrationError(cardInCart.cardRegistration) ? "Заполнить данные карты" : customer ? "Оформить заказ" : "Войти и оформить"}
              icon={customer ? undefined : "log-in-outline"}
              loading={loading || giftCard.busy || (calcBusy && (!!promoCode || spend))}
              onPress={() => {
                // the promo code / bonuses are still being calculated — the order would go without them
                if (calcBusy && (promoCode || spend)) return;
                checkout();
              }}
            />
            <Text style={[iosText.footnote, { color: c.secondary, textAlign: "center", marginTop: 10 }]}>
              Заказ попадёт менеджеру на подтверждение. Оплата — после согласования.
            </Text>
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={desktop && items.length ? styles.deskRow : { flex: 1 }}>
      <FlatList
        style={{ flex: 1 }}
        ref={listRef}
        onScroll={onListScroll}
        scrollEventThrottle={100}
        onLayout={(e) => {
          geo.current.h = e.nativeEvent.layout.height;
          checkJump();
        }}
        onContentSizeChange={(_w, h) => {
          geo.current.content = h;
          checkJump();
        }}
        data={items}
        keyExtractor={(i) => i.cartKey}
        renderItem={renderItem}
        contentContainerStyle={desktop ? { paddingTop: 8, paddingBottom: 40 } : { paddingTop: 4, paddingHorizontal: 16, paddingBottom: bottomSpace }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={desktop ? undefined : styles.wrap}>
            <BrandHeader title="Корзина" />
            {snowNotice && items.length > 0 && (
              <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.cell, borderRadius: 16, padding: 16, gap: 8, marginBottom: 12 }}>
                <Text style={{ color: c.label, fontWeight: "700" }}>Снежная акция завершилась</Text>
                <Text style={{ color: c.label }}>Цены в корзине пересчитаны. В наборе «1+2» теперь оплачивается каждый флакон. Проверьте сумму перед оформлением.</Text>
                <Pressable onPress={() => useCartStore.setState({ snowNotice: false })} accessibilityRole="button" hitSlop={8}>
                  <Text style={{ color: colors.brand, fontWeight: "600", paddingVertical: 6 }}>Понятно</Text>
                </Pressable>
              </View>
            )}
          </View>
        }
        ListFooterComponent={
          desktop ? (
            <View>{clearButton}</View>
          ) : (
            <View style={styles.wrap}>
              {clearButton}
              {checkoutPanel}
            </View>
          )
        }
      />
      {desktop && items.length ? (
        <ScrollView style={styles.deskSide} contentContainerStyle={[styles.deskPanel, { backgroundColor: c.cell }, !dark && styles.shadow]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={[styles.deskPanelTitle, { color: c.label }]}>Ваш заказ</Text>
          {checkoutPanel}
        </ScrollView>
      ) : null}
      </View>
      {showJump && !desktop ? (
        <Pressable
          onPress={() => {
            tap();
            listRef.current?.scrollToEnd({ animated: true });
          }}
          accessibilityRole="button"
          accessibilityLabel={`К оформлению, итого ${pendingFranchisePrices && checkoutTotal <= 0 ? "Уточняется" : money(checkoutTotal)}`}
          style={[styles.jump, { bottom: bottomSpace + 6 }]}
        >
          <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.jumpInner}>
            <Text style={styles.jumpText}>К оформлению · {pendingFranchisePrices && checkoutTotal <= 0 ? "Уточняется" : money(checkoutTotal)}</Text>
            <Ionicons name="arrow-down" size={18} color="#fff" />
          </LinearGradient>
        </Pressable>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function GradientButton({
  title, icon, loading, disabled, onPress, style,
}: { title: string; icon?: keyof typeof Ionicons.glyphMap; loading?: boolean; disabled?: boolean; onPress: () => void; style?: object }) {
  const off = loading || disabled;
  return (
    <Pressable
      disabled={off}
      onPress={() => {
        if (off) return;
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading, disabled: !!disabled }}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed || loading ? 0.9 : 1 }, style]}
    >
      <LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.cta}>
        {loading ? <ActivityIndicator color="#fff" /> : icon ? <Ionicons name={icon} size={22} color="#fff" /> : null}
        <Text style={styles.ctaText}>{title}</Text>
      </LinearGradient>
    </Pressable>
  );
}

const styles = themed(() => ({
  deskRow: { flex: 1, flexDirection: "row", gap: 24, width: "100%", maxWidth: DESKTOP_WIDE, alignSelf: "center", paddingHorizontal: 20, alignItems: "flex-start" },
  deskSide: { width: 400, flexGrow: 0, maxHeight: "100%", paddingTop: 96 },
  deskPanel: { borderRadius: 22, padding: 20, marginBottom: 30 },
  deskPanelTitle: { fontSize: 20, fontWeight: "800", marginBottom: 4 },
  deskLine: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 10 },
  deskPhoto: { width: 76, height: 76, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  deskBrand: { fontSize: 13, letterSpacing: 0.3, marginBottom: 2 },
  deskName: { fontSize: 15, lineHeight: 19 },
  deskStepBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  deskQty: { minWidth: 34, textAlign: "center", fontSize: 17, fontWeight: "700" },
  deskPlus: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  deskSum: { width: 130, textAlign: "right", color: PINK, fontSize: 20, fontWeight: "800" },
  deskRemove: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  wrap: { width: "100%", maxWidth: 640, alignSelf: "center" },
  card: { borderRadius: 22 },
  shadow: { boxShadow: "0 4px 18px rgba(31,41,55,0.07)" },
  pickup: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 14 },
  item: { flexDirection: "row", gap: 14, padding: 14, marginBottom: 12 },
  photo: { width: 112, height: 132, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  brand: { fontSize: 13, letterSpacing: 0.3, marginBottom: 3 },
  name: { fontSize: 17, lineHeight: 22 },
  variant: { color: colors.brand, fontSize: 13, fontWeight: "600", marginTop: 3 },
  unit: { fontSize: 15, marginTop: 6 },
  sum: { color: PINK, fontSize: 22, fontWeight: "800", marginTop: 2 },
  stepRow: { flexDirection: "row", marginTop: 10 },
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: 24, padding: 3, gap: 4 },
  stepBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  qtyBox: { minWidth: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  qty: { fontSize: 17, fontWeight: "600" },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", boxShadow: "0 4px 10px rgba(139,61,255,0.35)" },
  stockHint: { fontSize: 13, marginTop: 6 },
  jump: { position: "absolute", alignSelf: "center", borderRadius: 22, overflow: "hidden", boxShadow: "0 6px 18px rgba(120,40,200,0.35)" },
  jumpInner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, height: 44 },
  jumpText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  remove: { position: "absolute", top: 12, right: 12, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  clear: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start", paddingVertical: 10, paddingHorizontal: 4 },
  label: { fontSize: 17, fontWeight: "600", marginTop: 10, marginBottom: 8 },
  comment: { minHeight: 52, maxHeight: 140, borderRadius: 16, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 17, textAlignVertical: "top" },
  summary: { borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, marginTop: 18, marginBottom: 12 },
  sumRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  totalLabel: { fontSize: 22, fontWeight: "800" },
  total: { color: PINK, fontSize: 32, fontWeight: "800", flexShrink: 1 },
  errorBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "rgba(255,59,48,0.1)", borderRadius: 14, padding: 12, marginBottom: 10 },
  cta: { height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, boxShadow: "0 8px 20px rgba(139,61,255,0.35)" },
  ctaText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, width: "100%", maxWidth: 440, alignSelf: "center" },
  emptyIcon: { width: 84, height: 84, borderRadius: 26, alignItems: "center", justifyContent: "center", marginBottom: 16 },
}));

/** a cart line; on a phone the whole line card is drawn at 0.8 (cardScale.ts) */
const lineBase = themed(() => ({
  item: { flexDirection: "row", gap: 14, padding: 14, marginBottom: 12 },
  photo: { width: 112, height: 132, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  brand: { fontSize: 13, letterSpacing: 0.3, marginBottom: 3 },
  name: { fontSize: 17, lineHeight: 22 },
  variant: { color: colors.brand, fontSize: 13, fontWeight: "600", marginTop: 3 },
  unit: { fontSize: 15, marginTop: 6 },
  sum: { color: PINK, fontSize: 22, fontWeight: "800", marginTop: 2 },
  stepRow: { flexDirection: "row", marginTop: 10 },
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: 24, padding: 3, gap: 4 },
  stepBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  qtyBox: { minWidth: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  qty: { fontSize: 17, fontWeight: "600" },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", boxShadow: "0 4px 10px rgba(139,61,255,0.35)" },
  remove: { position: "absolute", top: 12, right: 12, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
}));
/** cart lines on a phone: smaller than the catalog cards (0.7) — the owner found 0.8 still too big */
const CART_LINE_SCALE = 0.7;
const linePhone = StyleSheet.create(
  withFonts(scaleStyles(lineBase, CART_LINE_SCALE), {
    brand: { fontSize: 11 },
    name: { fontSize: 15, lineHeight: 19 },
    variant: { fontSize: 11 },
    unit: { fontSize: 13 },
    sum: { fontSize: 17 },
    qty: { fontSize: 15 },
  })
);
