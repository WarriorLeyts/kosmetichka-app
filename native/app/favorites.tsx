import { useAnimatedValue } from "@/useAnimatedValue";
import { cartLimit, HeaderCart } from "@/components/iosui/BrandHeader";
import { useDesktop } from "@/useDesktop";
import { useCampaign } from "@/useCampaign";
import { memo, useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable } from "@/components/Pressable";
import { Animated, FlatList, LayoutAnimation, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "@/router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/store/auth";
import { useCartStore } from "@/store/cart";
import { useFavorites } from "@/store/favorites";
import { effectivePriceType } from "@/pricing";
import { CatalogCard } from "@/components/CatalogCard";
import { TitleBar } from "@/components/iosui/TitleBar";
import { VIOLET_ACTION } from "@/components/TabBar";
import { useIOS } from "@/ios";
import { useReduceMotion } from "@/useReduceMotion";
import { useAddToCart } from "@/useAddToCart";
import type { Product } from "@/types";
import { api } from "@/api";
import { FavHeart } from "@/components/FavHeart";

/** Card wrapper that fades out before the product leaves the list. */
const Removable = memo(function Removable({ leaving, onGone, children }: { leaving: boolean; onGone: () => void; children: ReactNode }) {
  const reduce = useReduceMotion();
  const v = useAnimatedValue(1);
  useEffect(() => {
    if (!leaving) return;
    if (reduce) {
      onGone();
      return;
    }
    Animated.timing(v, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => onGone());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  return <Animated.View style={{ flex: 1, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>{children}</Animated.View>;
});

/** «Избранное» — the same CatalogCard as in the catalog, two columns. */
export default function Favorites() {
  useCampaign();
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { width } = useWindowDimensions();
  const columns = width >= 1280 ? 5 : width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const items = useFavorites((s) => s.items);
  const toggle = useFavorites((s) => s.toggle);
  const customer = useAuth((s) => s.customer);
  const cart = useCartStore((s) => s.items);
  const addToCart = useAddToCart();
  const active = effectivePriceType(cart, customer);
  const [unavailable, setUnavailable] = useState<Set<number>>(new Set());
  const [leaving, setLeaving] = useState<Set<number>>(new Set());

  // Refresh old snapshots for guests too, including assortment metadata.
  const priceKey = `${customer?.id ?? 0}:${customer?.priceType ?? ""}`;
  const favoriteIdsKey = items.map(i => i.id).join(",");
  useEffect(() => {
    if (!favoriteIdsKey) return;
    let alive = true;
    (async () => {
      const ids = [...new Set(favoriteIdsKey.split(",").map(Number))];
      const fresh = new Map<number, Product>();
      const checked = new Set<number>();
      for (let k = 0; k < ids.length; k += 120) {
        const got = await api.productsByIds(ids.slice(k, k + 120)).catch(() => null);
        if (got) { ids.slice(k, k + 120).forEach(id => checked.add(id)); got.products.forEach(p => fresh.set(p.id, p)); }
        if (!alive) return;
      }
      if (alive) {
        // Only successful reads can hide a saved card. Network failures retain the last known list.
        setUnavailable(previous => {
          const next = new Set(previous);
          checked.forEach(id => { if (fresh.has(id)) next.delete(id); else next.add(id); });
          return next;
        });
        if (fresh.size) useFavorites.getState().refreshProducts(fresh);
      }
    })();
    return () => {
      alive = false;
    };
  }, [priceKey, favoriteIdsKey]);

  const startLeaving = useCallback((p: Product) => setLeaving((s) => new Set(s).add(p.id)), []);
  const remove = (p: Product) => {
    if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(240, "easeInEaseOut", "opacity"));
    toggle(p); // removes from favourites (synced with the catalog)
    setLeaving((s) => {
      const n = new Set(s);
      n.delete(p.id);
      return n;
    });
  };

  const desktop = useDesktop();
  const bg = "transparent";

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <FlatList
        key={columns}
        data={items.filter(p => !unavailable.has(p.id))}
        numColumns={columns}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 11, paddingBottom: insets.bottom + 24, flexGrow: 1, width: "100%", maxWidth: 1240, alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ paddingLeft: 5, paddingRight: desktop ? 5 : cartLimit(width) + 6 }}>
            <TitleBar title="Избранное" compact={width < 380} />
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: c.cell }, !dark && styles.shadow]}>
            <View style={styles.emptyIcon}>
              <FavHeart size={34} />
            </View>
            <Text style={[styles.emptyTitle, { color: c.label }]}>В избранном пусто</Text>
            <Text style={[styles.emptyText, { color: c.secondary }]}>Нажимайте на сердечко у товаров, чтобы вернуться к ним позже</Text>
            <Pressable onPress={() => router.navigate("/catalog")} accessibilityRole="button" style={{ alignSelf: "stretch", marginTop: 18 }}>
              <LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.cta}>
                <Text style={styles.ctaText}>Перейти в каталог</Text>
              </LinearGradient>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ flex: 1 / columns }}>
            <Removable leaving={leaving.has(item.id)} onGone={() => remove(item)}>
              <CatalogCard
                product={item}
                customer={customer}
                activePrice={active}
                inCart={cart.find((x) => x.cartKey === String(item.id))?.quantity ?? 0}
                isFavorite
                onAdd={addToCart}
                onFavorite={startLeaving}
              />
            </Removable>
          </View>
        )}
      />
      {!desktop && <View style={{ position: "absolute", top: insets.top + 14, right: 10 }}><HeaderCart /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { boxShadow: "0 4px 18px rgba(31,41,55,0.06)" },
  empty: { margin: 5, marginTop: 10, borderRadius: 22, padding: 28, alignItems: "center" },
  emptyIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: "rgba(232,44,135,0.1)", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyText: { fontSize: 15, textAlign: "center", marginTop: 6, lineHeight: 21 },
  cta: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontSize: 17, fontWeight: "600" },
});
