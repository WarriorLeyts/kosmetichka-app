import { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { api } from "@/api";
import { brandLogo } from "@/brandLogos";
import { useIOS } from "@/ios";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { useReduceMotion } from "@/useReduceMotion";

type Brand = { guid: string; name: string; count: number };
const cached = new Map<string, { at: number; brands: Brand[] }>();
const TILE_WIDTH = 116;
const TILE_GAP = 10;
const PASS_MS = 30_000;

/** Compact, personally scoped brand shortcuts immediately below the home search. */
export function HomeBrands({ openCatalog }: {
  openCatalog: (patch: { brandGuids: string[] }) => void;
}) {
  const c = useIOS();
  const customerId = useAuth(s => s.customer?.id ?? 0);
  const granted = useAuth(s => s.customer?.angiopharmAccess === true);
  const authLoading = useAuth(s => s.loading);
  const scope = `${customerId}:${granted ? "angiopharm" : "standard"}`;
  const [loaded, setLoaded] = useState<{ scope: string; brands: Brand[] } | null>(null);
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== "background");
  const [visible, setVisible] = useState(true);
  const node = useRef<View>(null);
  const focused = useIsFocused();
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (authLoading) return;
    const saved = cached.get(scope);
    if (saved && Date.now() - saved.at < 5 * 60_000) {
      setLoaded({ scope, brands: saved.brands });
      return;
    }
    const controller = new AbortController();
    api.brandFacets({}, controller.signal).then(({ brands }) => {
      if (controller.signal.aborted) return;
      const seen = new Set<string>();
      const shown = brands.filter(b => {
        const logo = brandLogo(b.name);
        if (!b.guid || b.count <= 0 || !logo || seen.has(logo)) return false;
        seen.add(logo);
        return true;
      }).slice(0, 12);
      cached.set(scope, { at: Date.now(), brands: shown });
      setLoaded({ scope, brands: shown });
    }).catch(() => { /* Optional shortcuts never block the home page. */ });
    return () => controller.abort();
  }, [scope, authLoading]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", s => setForeground(s === "active"));
    if (Platform.OS !== "web" || typeof document === "undefined") return () => sub.remove();
    const onVisibility = () => setForeground(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { sub.remove(); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  const brands = loaded?.scope === scope ? loaded.brands : [];
  useEffect(() => {
    if (Platform.OS !== "web" || typeof IntersectionObserver === "undefined" || !node.current) return;
    const observer = new IntersectionObserver(entries => setVisible(entries[0]?.isIntersecting ?? false));
    observer.observe(node.current as unknown as Element);
    return () => observer.disconnect();
  }, [brands.length]);

  if (!brands.length) return null;
  const half = Math.ceil(brands.length / 2);
  const running = focused && foreground && visible && !held && !hovered && !keyboardFocus && !reduceMotion;
  const openAll = () => {
    useCatalog.getState().reset();
    router.navigate("/catalog?brands=all");
  };
  return (
    <View ref={node} testID="home-brand-marquee" style={styles.section}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => { setHovered(false); setHeld(false); }}
      onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.secondary }]}>Любимые бренды</Text>
        <Pressable testID="home-all-brands" accessibilityRole="link" accessibilityLabel="Все бренды в каталоге" onPress={openAll}
          style={({ pressed }) => [styles.all, { backgroundColor: c.blurTint === "dark" ? "#32203F" : "#F0E5FC", borderColor: c.blurTint === "dark" ? "#654480" : "#E5D6F7", opacity: pressed ? 0.7 : 1 }]}>
          <Text style={[styles.allText, { color: c.blurTint === "dark" ? "#DDC2FF" : "#8732BF" }]}>Все бренды</Text>
          <Ionicons name="arrow-up-outline" size={14} color={c.blurTint === "dark" ? "#DDC2FF" : "#8732BF"} style={{ transform: [{ rotate: "45deg" }] }} />
        </Pressable>
      </View>
      {[brands.slice(0, half), brands.slice(half)].filter(row => row.length).map((row, index) => (
        <BrandRow key={`${scope}:${index}:${row.map(b => b.guid).join(",")}`} brands={row} index={index} width={width}
          running={running} reduced={reduceMotion} onFocus={setKeyboardFocus} onOpen={guid => openCatalog({ brandGuids: [guid] })} />
      ))}
    </View>
  );
}

function BrandRow({ brands, index, width, running, reduced, onOpen, onFocus }: {
  brands: Brand[]; index: number; width: number; running: boolean; reduced: boolean;
  onOpen: (guid: string) => void; onFocus: (focused: boolean) => void;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const distance = brands.length * (TILE_WIDTH + TILE_GAP);
  // Wide screens need enough repeated groups to fill the row even at the loop seam.
  const copies = Math.max(2, Math.ceil(width / distance) + 1);
  useEffect(() => {
    let cancelled = false;
    const next = (from: number) => {
      if (cancelled) return;
      progress.setValue(from);
      Animated.timing(progress, { toValue: 1, duration: (1 - from) * PASS_MS, easing: Easing.linear, useNativeDriver: true, isInteraction: false })
        .start(({ finished }) => { if (finished && !cancelled) next(0); });
    };
    progress.stopAnimation(value => { if (running && width > 0) next(value >= 1 ? 0 : value); });
    return () => { cancelled = true; progress.stopAnimation(); };
  }, [running, width, progress]);

  const tiles = (duplicate = false) => brands.map(brand => <BrandTile key={brand.guid} brand={brand} duplicate={duplicate} onPress={() => onOpen(brand.guid)} onFocus={onFocus} />);
  return <View testID={`home-brand-row-${index}`} style={styles.row}>
    {reduced ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.staticRow}>{tiles()}</ScrollView> : (
      <Animated.View testID={`home-brand-track-${index}`} style={{ width: distance * copies, flexDirection: "row", transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: index === 0 ? [0, -distance] : [-distance, 0] }) }] }}>
        {Array.from({ length: copies }, (_, i) => <View key={i} testID={`home-brand-group-${index}-${i}`} accessibilityElementsHidden={i > 0} importantForAccessibility={i > 0 ? "no-hide-descendants" : "auto"} style={{ width: distance, flexDirection: "row" }}>{tiles(i > 0)}</View>)}
      </Animated.View>
    )}
  </View>;
}

function BrandTile({ brand, duplicate, onPress, onFocus }: { brand: Brand; duplicate: boolean; onPress: () => void; onFocus: (focused: boolean) => void }) {
  const [failed, setFailed] = useState(false);
  return <Pressable accessibilityRole="link" accessibilityLabel={`Все товары бренда ${brand.name}`} accessible={!duplicate} tabIndex={duplicate ? -1 : 0}
    onPress={onPress} onFocus={() => onFocus(true)} onBlur={() => onFocus(false)} style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.7 : 1 }]}>
    {failed ? <Text style={styles.wordmark} numberOfLines={2}>{brand.name}</Text> : <Image source={{ uri: brandLogo(brand.name)! }} style={styles.logo} contentFit="contain" onError={() => setFailed(true)} accessibilityLabel={`Логотип ${brand.name}`} />}
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { marginTop: 14, gap: 8 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 36, marginBottom: 2 },
  title: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
  all: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderRadius: 18 },
  allText: { fontSize: 12, fontWeight: "600" },
  row: { height: 62, overflow: "hidden" },
  staticRow: { flexDirection: "row" },
  tile: { width: TILE_WIDTH, height: 62, marginRight: TILE_GAP, paddingHorizontal: 10, paddingVertical: 12, borderWidth: 1, borderColor: "#EEE5F4", borderRadius: 15, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  logo: { width: "100%", height: "100%" },
  wordmark: { color: "#21142D", fontSize: 12, fontWeight: "700", textAlign: "center" },
});
