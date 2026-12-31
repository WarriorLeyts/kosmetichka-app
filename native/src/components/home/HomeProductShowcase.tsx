import { Skeleton } from "@/components/Skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Text, View, useWindowDimensions } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { api } from "@/api";
import { useAuth } from "@/store/auth";
import { useCartStore } from "@/store/cart";
import { useFavorites } from "@/store/favorites";
import { effectivePriceType } from "@/pricing";
import { useCampaign } from "@/useCampaign";
import { campaignActive } from "@/campaign";
import { perfumeBundleActive, PERFUME_BUNDLE_PRODUCTS } from "@/perfumeBundle";
import { useAddToCart } from "@/useAddToCart";
import { useIOS } from "@/ios";
import type { Product } from "@/types";
import { HomePill } from "../HomePill";
import { CatalogCard } from "../CatalogCard";
import { ScrollStrip } from "./ScrollStrip";

type Tab = "promo" | "new" | "back";
const TABS = [{ key: "promo", title: "Акции", icon: "flash-outline" }, { key: "new", title: "Новинки", icon: "sparkles-outline" }, { key: "back", title: "Снова в наличии", icon: "refresh-outline" }] as const;
type Entry = { at: number; items: Product[] };
type State = { scope: string; tab: Tab; items: Product[]; loading: boolean; error: string };

/** One home product strip with local tabs; its swipe/scroll mechanics stay in ScrollStrip. */
export function HomeProductShowcase({ desktop, openCatalog }: { desktop: boolean; openCatalog?: (patch: { quick: Tab[] }) => void }) {
  const c = useIOS();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const campaign = useCampaign();
  const customer = useAuth(s => s.customer);
  const cart = useCartStore(s => s.items);
  const favorites = useFavorites(s => s.items);
  const toggleFavorite = useFavorites(s => s.toggle);
  const addToCart = useAddToCart();
  const activePrice = effectivePriceType(cart, customer);
  const scope = JSON.stringify([customer?.id ?? 0, customer?.priceType, customer?.hasCard, customer?.angiopharmAccess, campaign, campaignActive(campaign)]);
  const showPromo = campaignActive(campaign) && campaign.usePromoPrices;
  const [selected, setTab] = useState<Tab>("new");
  const tab = !showPromo && selected === "promo" ? "new" : selected;
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<State>({ scope: "", tab: "new", items: [], loading: true, error: "" });
  const cache = useRef<{ scope: string; entries: Partial<Record<Tab, Entry>> }>({ scope: "", entries: {} });
  const reload = useCallback(() => { cache.current.entries = {}; setRevision(n => n + 1); }, []);
  useEffect(() => {
    if (!focused) return;
    if (cache.current.scope !== scope) cache.current = { scope, entries: {} };
    const saved = cache.current.entries[tab];
    if (saved && Date.now() - saved.at < 60_000) { setData({ scope, tab, items: saved.items, loading: false, error: "" }); return; }
    let alive = true;
    const controller = new AbortController();
    setData({ scope, tab, items: [], loading: true, error: "" });
    const request = tab === "promo" ? api.catalog({ quick: ["promo"], page: 1 }, controller.signal) : api.arrivals(tab, controller.signal);
    request.then(r => {
      if (!alive) return;
      const items = r.products.slice(0, 24);
      cache.current.entries[tab] = { items, at: Date.now() };
      setData({ scope, tab, items, loading: false, error: "" });
    }).catch(e => { if (alive && !controller.signal.aborted) setData({ scope, tab, items: [], loading: false, error: e instanceof Error ? e.message : "Не удалось загрузить товары" }); });
    return () => { alive = false; controller.abort(); };
  }, [tab, scope, revision, focused]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => { if (state === "active") reload(); });
    if (Platform.OS !== "web" || typeof document === "undefined") return () => subscription.remove();
    const refresh = () => { if (!document.hidden) reload(); };
    document.addEventListener("visibilitychange", refresh);
    return () => { subscription.remove(); document.removeEventListener("visibilitychange", refresh); };
  }, [reload]);
  const current = data.scope === scope && data.tab === tab;
  const items = current ? data.items : [];
  const loading = !current || data.loading;
  const title = TABS.find(t => t.key === tab)!.title;
  const tall = perfumeBundleActive(campaign) && items.some(p => PERFUME_BUNDLE_PRODUCTS.some(b => b.id === p.id));
  return <View testID="home-product-showcase" style={{ gap: 12 }}>
    <View accessibilityRole="tablist" accessibilityLabel="Разделы товаров" style={{ flexDirection: "row", alignItems: "center", gap: width < 380 ? 6 : 8, paddingHorizontal: desktop ? 0 : 16 }}>
      {TABS.filter(t => showPromo || t.key !== "promo").map(t => <HomePill key={t.key} testID={`home-product-tab-${t.key}`} title={t.title} icon={t.icon} role="tab" selected={tab === t.key} compact={width < 380} onPress={() => setTab(t.key)} />)}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: desktop ? 0 : 16 }}>
      <Text testID="home-product-heading" accessibilityRole="header" style={{ fontSize: 24, fontWeight: "700", color: c.label, flexShrink: 1 }}>{title}</Text>
      {openCatalog ? <HomePill testID="home-products-all" title="Все" accessibilityLabel={`Все товары: ${title}`} onPress={() => openCatalog({ quick: [tab] })} /> : null}
    </View>
    {loading ? <Skeleton kind="strip" inset={!desktop} /> : data.error ? <View style={{ padding: 16, gap: 10, alignItems: "center" }}><Text style={{ color: c.secondary, textAlign: "center" }}>{data.error}</Text><HomePill title="Повторить" role="button" icon="refresh-outline" onPress={reload} /></View> : items.length ? (
      <ScrollStrip key={`${scope}:${tab}`} data={items} desktop={desktop} itemWidth={desktop ? 210 : 180} keyOf={p => String(p.id)} render={p => <CatalogCard strip homeCardHeight={tall ? 372 : 336} product={p} customer={customer} activePrice={activePrice}
        inCart={cart.find(x => x.cartKey === String(p.id))?.quantity ?? 0} isFavorite={favorites.some(f => f.id === p.id)} onAdd={addToCart} onFavorite={toggleFavorite} />} />
    ) : <Text testID="home-products-empty" style={{ color: c.secondary, textAlign: "center", padding: 24 }}>{tab === "promo" ? "Сейчас нет акционных товаров" : "Новых поступлений пока нет"}</Text>}
  </View>;
}
