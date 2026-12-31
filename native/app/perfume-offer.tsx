import { Skeleton } from "@/components/Skeleton";
import { useEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ScrollView, Text, View } from "react-native";
import { router } from "@/router";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { api, imageUrl } from "@/api";
import { useIOS } from "@/ios";
import { useCampaign } from "@/useCampaign";
import { useCartStore } from "@/store/cart";
import { TitleBar } from "@/components/iosui/TitleBar";
import { GradientButton } from "@/components/iosui/Buttons";
import { PERFUME_BUNDLE_PRODUCTS, perfumeBundleActive } from "@/perfumeBundle";
import type { Product } from "@/types";

export default function PerfumeOffer() {
  const c = useIOS(), insets = useSafeAreaInsets(), campaign = useCampaign();
  const { replaceBundle } = useLocalSearchParams<{ replaceBundle?: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const busy = useRef(false);
  const cart = useCartStore(s => s.items);
  const packs = cart.find(i => replaceBundle && i.giftBundleId === replaceBundle)?.quantity ?? 1;
  const current = cart.filter(i => !replaceBundle || i.giftBundleId !== replaceBundle);
  const active = perfumeBundleActive(campaign);
  useEffect(() => {
    let live = true;
    setLoading(true); setError("");
    api.productsByIds(PERFUME_BUNDLE_PRODUCTS.map(p => p.id)).then(r => {
      if (!live) return;
      setProducts(r.products);
      const existing = useCartStore.getState().items.filter(i => replaceBundle && i.giftBundleId === replaceBundle).map(i => i.id);
      if (existing.length === 3) setSelected(existing);
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Не удалось загрузить ароматы"); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [replaceBundle, retry]);
  const remaining = (p: Product) => p.stock == null ? 9999 : Math.max(0, p.stock - current.filter(i => i.id === p.id).reduce((s, i) => s + i.quantity, 0));
  const valid = selected.length === 3 && selected.every(id => { const p = products.find(x => x.id === id); return p && selected.filter(x => x === id).length * packs <= remaining(p); });
  const add = () => {
    if (busy.current || !valid || !active) return;
    busy.current = true;
    try {
      useCartStore.getState().addPerfumeBundle(selected.map(id => products.find(p => p.id === id)!), replaceBundle, packs);
      router.replace("/(tabs)/cart");
    } catch (e) { busy.current = false; setError(e instanceof Error ? e.message : "Не удалось добавить набор"); }
  };
  if (!active) return <View style={{ paddingTop: insets.top, paddingHorizontal: 18 }}>
    <TitleBar title="Предложение завершено" />
    <Pressable onPress={() => router.replace("/catalog")} accessibilityRole="button">
      <Text style={{ color: c.label, paddingVertical: 16 }}>Перейти в каталог</Text>
    </Pressable>
  </View>;
  return <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 18, paddingBottom: 24, maxWidth: 650, width: "100%", alignSelf: "center", gap: 12 }}>
      <TitleBar title="1+2 в подарок" />
      <Text style={{ color: c.label, fontWeight: "800", fontSize: 25 }}>Любые 3 аромата за 999 ₽</Text>
      <Text style={{ color: c.secondary, fontSize: 16, lineHeight: 23 }}>Zielinski & Rozen · 30 мл. Один флакон за 999 ₽, ещё два — в подарок. Можно выбрать разные ароматы или повторить любимый.</Text>
      {packs > 1 ? <Text style={{ color: c.secondary }}>Наборов: {packs}. Выбранные ароматы сохранятся в каждом наборе.</Text> : null}
      {loading ? <Skeleton kind="bundle" /> : PERFUME_BUNDLE_PRODUCTS.map(offer => {
        const p = products.find(x => x.id === offer.id);
        const quantity = selected.filter(id => id === offer.id).length;
        const unavailable = !p || remaining(p) < (quantity + 1) * packs;
        return <View key={offer.id} style={{ flexDirection: "row", gap: 12, padding: 14, borderRadius: 20, backgroundColor: c.cell, alignItems: "center" }}>
          <View style={{ width: 68, height: 94, backgroundColor: "#fff", borderRadius: 12, overflow: "hidden" }}>
            {p?.images?.[0]?.path ? <Image source={{ uri: imageUrl(p.images[0].path, 320)! }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={30} color="#aaa" style={{ margin: 18 }} />}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ color: c.label, fontWeight: "700", fontSize: 16 }}>{offer.name}</Text>
            <Text style={{ color: c.secondary, fontSize: 13 }}>30 мл · {p && remaining(p) > 0 ? "В наличии" : "Нет в наличии"}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
              <Pressable disabled={!quantity} onPress={() => setSelected(s => { const index = s.lastIndexOf(offer.id); return s.filter((_, i) => i !== index); })} accessibilityRole="button" accessibilityLabel={`Убрать аромат ${offer.name}`} style={{ padding: 8, opacity: quantity ? 1 : .3 }}><Ionicons name="remove-circle-outline" size={30} color="#9035ef" /></Pressable>
              <Text accessibilityLabel={`${offer.name}: выбрано ${quantity}`} style={{ color: c.label, fontWeight: "700", fontSize: 20 }}>{quantity}</Text>
              <Pressable disabled={selected.length >= 3 || unavailable || !active} onPress={() => setSelected(s => [...s, offer.id])} accessibilityRole="button" accessibilityLabel={`Выбрать аромат ${offer.name}`} style={{ padding: 8, opacity: selected.length >= 3 || unavailable || !active ? .3 : 1 }}><Ionicons name="add-circle" size={32} color="#dc2189" /></Pressable>
            </View>
          </View>
        </View>;
      })}
      {error ? <View style={{ gap: 12 }}><Text style={{ color: "#DC2626" }}>{error}</Text><Pressable onPress={() => setRetry(n => n + 1)}><Text style={{ color: "#9035ef", paddingVertical: 10 }}>Обновить ароматы</Text></Pressable></View> : null}
    </ScrollView>
    <View style={{ width: "100%", maxWidth: 650, alignSelf: "center", padding: 18, paddingBottom: Math.max(insets.bottom, 18), backgroundColor: c.cell, gap: 10 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: c.label, fontSize: 17, fontWeight: "700", textAlign: "center" }}>Выбрано {selected.length} из 3 · Итого {packs * 999} ₽</Text>
      <GradientButton title={replaceBundle ? `Сохранить ${packs > 1 ? "наборы" : "набор"} · ${packs * 999} ₽` : "Добавить набор в корзину · 999 ₽"} onPress={add} disabled={!valid || !active || loading} />
      <Text style={{ color: c.secondary, textAlign: "center", fontSize: 12 }}>В корзине два флакона будут отмечены как подарки за 0 ₽.</Text>
    </View>
  </View>;
}
