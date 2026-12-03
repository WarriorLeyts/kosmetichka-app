import { LoyaltyActions } from "@/components/LoyaltyActions";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/api";
import { useAuth } from "@/store/auth";
import { useCartStore } from "@/store/cart";
import { TitleBar } from "@/components/iosui/TitleBar";
import { IOSField } from "@/components/iosui/Field";
import { GradientButton, OutlineButton } from "@/components/iosui/Buttons";
import { useIOS } from "@/ios";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cardProductPrice, cardRegistrationError, freeCardOffer, CARD_PRICE } from "@/cardPurchase";
import { useCampaign } from "@/useCampaign";

export default function LoyaltyOrder() {
  const c = useIOS();
  const insets = useSafeAreaInsets();
  const customer = useAuth((s) => s.customer);
  const items = useCartStore(s => s.items);
  const existing = items.find(i => i.cardRegistration);
  const campaign = useCampaign(), offer = freeCardOffer(items, customer, Date.now(), campaign);
  const openedFree = useRef(Boolean(existing?.cardRegistration?.free || offer.eligible));
  const free = openedFree.current || Boolean(existing?.cardRegistration?.free) || offer.eligible;
  const cardPrice = free ? 0 : CARD_PRICE;
  const [name, setName] = useState<string | null>(null);
  const fullName = name ?? existing?.cardRegistration?.fullName ?? customer?.name ?? "";
  const [date, setBirthDate] = useState<string | null>(null);
  const birthDate = date ?? existing?.cardRegistration?.birthDate ?? "";
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const add = async () => {
    if (busy.current) return;
    if (!customer) { router.push("/login"); return; }
    if (customer.canPurchaseCard === false) { setError(customer.cardPurchaseOrderId ? `Карта уже заказана в заказе №${customer.cardPurchaseOrderId}. Повторное оформление не требуется.` : "Карта уже оформлена или заказана."); return; }
    if (customer.hasCard || !["retail", "discount"].includes(customer.priceType ?? "")) { setError("Оформление доступно розничным клиентам без скидочной карты"); return; }
    if (!customer.phone) { setError("Сначала укажите телефон в профиле"); return; }
    const invalid = cardRegistrationError({ fullName, birthDate });
    if (invalid) { setError(invalid); return; }
    if (free && !offer.eligible) { setError("Условия бесплатной карты изменились. Вернитесь в корзину и проверьте сумму товаров."); return; }
    busy.current = true; setLoading(true); setError("");
    try {
      const { product } = await api.loyaltyProduct();
      const registration = { fullName: fullName.trim(), birthDate, ...(free ? { free: true as const } : {}) };
      // The server validates both the form and the actual catalogue item before adding it.
      const quote = await api.checkoutCalc({ items: [...useCartStore.getState().items.filter(i => !i.cardRegistration).map(i => ({ id: i.id, quantity: i.quantity, giftBundleId: i.giftBundleId, giftRole: i.giftRole, variantId: i.variantId, variantName: i.variantName })), { id: product.id, quantity: 1, cardRegistration: registration }] });
      if (useAuth.getState().customer?.id !== customer.id) return;
      const cart = useCartStore.getState();
      const price = quote.cardOffer?.cardPrice ?? cardPrice;
      const details = { ...registration, ...(price === 0 ? { free: true as const } : {}) };
      const current = cart.items.find(i => i.cardRegistration);
      if (current) cart.setCardRegistration(current.cartKey, details);
      else cart.add(cardProductPrice({ ...product, cardRegistration: details }, price), 1);
      cart.setFreeCardDeclined(null);
      router.replace("/(tabs)/cart");
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось добавить карту"); }
    finally { busy.current = false; setLoading(false); }
  };
  return <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 20, paddingBottom: insets.bottom + 30, width: "100%", maxWidth: 600, alignSelf: "center" }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
    <TitleBar title="Карта «Косметичка»" />
    <LoyaltyActions active="order" disabled={loading} />
    <View style={{ padding: 18, borderRadius: 20, backgroundColor: c.cell, gap: 12 }}>
      <Text style={{ color: c.label, fontSize: 23, fontWeight: "700" }}>Карта «Косметичка» — {cardPrice === 0 ? "бесплатно" : "990 ₽"}</Text>
      <Text style={{ color: c.secondary, fontSize: 16 }}>{cardPrice === 0 ? "По акции карта добавляется за 0 ₽. Укажите данные владельца перед оформлением заказа. Скидочные цены на товары уже применены." : "Скидочные цены и бонусы. Карту можно заказать отдельно или вместе с товарами. Товары в этом заказе сразу пересчитаются по скидочным ценам."}</Text>
      <IOSField label="ФИО" value={fullName} onChangeText={setName} autoCapitalize="words" autoCorrect={false} />
      <IOSField label="Дата рождения" placeholder="ДД.ММ.ГГГГ" value={birthDate} keyboardType="number-pad" onChangeText={(value) => {
        const d = value.replace(/\D/g, "").slice(0, 8);
        setBirthDate(d.length > 4 ? `${d.slice(0,2)}.${d.slice(2,4)}.${d.slice(4)}` : d.length > 2 ? `${d.slice(0,2)}.${d.slice(2)}` : d);
      }} />
      <Text style={{ color: c.label, fontSize: 16 }}>Телефон из профиля: {customer?.phone ?? "не указан"}</Text>
      <Text style={{ color: c.secondary }}>Эти данные передадим сотруднику для оформления карты на кассе. После оформления она автоматически появится в вашем профиле.</Text>
      {error ? <Text accessibilityRole="alert" style={{ color: "#d32f2f" }}>{error}</Text> : null}
      <GradientButton title={existing ? "Сохранить данные карты" : cardPrice === 0 ? "Добавить бесплатную карту" : "Добавить карту · 990 ₽"} loading={loading} onPress={add} disabled={customer?.canPurchaseCard === false || free && !offer.eligible} />
      {customer?.canPurchaseCard === false ? <Text style={{ color: c.secondary }}>Карта уже заказана{customer.cardPurchaseOrderId ? ` в заказе №${customer.cardPurchaseOrderId}` : ""}. Скидочные цены в следующих заказах станут доступны после оформления карты на кассе.</Text> : null}
      {free && !offer.eligible ? <><Text style={{ color: c.secondary }}>Бесплатная карта больше недоступна для этой корзины. Платная карта автоматически не добавляется.</Text><OutlineButton title="Вернуться в корзину" onPress={() => router.replace("/(tabs)/cart")} /></> : null}
    </View>
  </ScrollView>;
}
