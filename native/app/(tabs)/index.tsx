import { YourRestocks } from "@/components/home/YourRestocks";
import { Stories } from "@/components/stories/Stories";
import { HomeBrands } from "@/components/home/HomeBrands";
import { CampaignBanner } from "@/components/home/CampaignBanner";
import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useDesktop } from "@/useDesktop";
import { BRAND_PINK, BRAND_VIOLET, Wordmark } from "@/components/Wordmark";
import { FavHeart } from "@/components/FavHeart";
import { Ionicons } from "@expo/vector-icons";
import { colors, gradient, radius, themed, useTheme } from "@/theme";
import { topCategories, useCatalog, type Quick } from "@/store/catalog";
import { useAuth } from "@/store/auth";
import { tap } from "@/components/ui";
import { HomeScene } from "@/components/home/HomeScene";
import { HomeCategories } from "@/components/home/HomeCategories";
import { CardHintTile } from "@/components/CardHint";
import { useTabBarSpace } from "@/components/TabBar";
import { Sheet, SheetOptions } from "@/components/iosui/Sheet";
import { UI_SIZES, uiScale } from "@/uiScale";
import { FitText } from "@/components/FitText";
import { PendingOrderNote, useActiveOrders } from "@/components/home/PendingOrder";
import { DesktopHome } from "@/components/home/DesktopHome";
import { ArrivalsRow, HomeBlocks, PromoHero, useSiteHome } from "@/components/home/HomeBlocks";
import { saleFirst, useLivePromo } from "@/promo";
import { WinterHeader, WinterSides } from "@/components/WinterDecor";
import { useIsFocused } from "@react-navigation/native";

const QUICK_ICONS: Record<Quick, keyof typeof Ionicons.glyphMap> = { promo:"flash-outline", new: "sparkles-outline", back: "refresh-outline", sale: "pricetag-outline", gift: "gift-outline" };

export default function Home() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width: winW } = useWindowDimensions();
  const bottomSpace = useTabBarSpace();
  const desktop = useDesktop();
  const mode = useTheme((s) => s.mode);
  const toggleTheme = useTheme((s) => s.toggle);
  const customer = useAuth((s) => s.customer);
  const { categories, loadMeta, set: setFilters, quickFilters } = useCatalog();
  // the quick filters as set in the admin panel (names, order, which are shown)
  // during a promotion «Со скидкой» may go first and stand out (admin panel → Акция)
  const promo = useLivePromo();
  const QUICK = saleFirst(quickFilters.filter((q) => q.visible), promo).map((q) => ({ ...q, icon: QUICK_ICONS[q.key] }));

  const [sizeOpen, setSizeOpen] = useState(false);
  // the newest order in work: a bright card with all its stages under the search
  const activeOrders = useActiveOrders(!!customer);
  const [headerH, setHeaderH] = useState(0); // the scene fills exactly the screen below the header
  const scrollY = useRef(new Animated.Value(0)).current;
  const [sceneTop, setSceneTop] = useState<number | null>(null);
  // главная из админ-панели (admin.kosmetichka-opt.ru); null — ещё не публиковали: прежняя главная
  const siteBlocks = useSiteHome();

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const dark = mode === "dark";
  const iconColor = dark ? "#E7D9FF" : BRAND_VIOLET;
  const glass = dark ? styles.glassDark : styles.glassLight;
  // wordmark fits between the two left buttons and the right one on any phone width
  const sideSpace = uiScale.available ? 100 : 52;
  const wordSize = Math.max(14, Math.min(20, (winW - 36 - 2 * sideSpace) / 8.6));
  const tops = topCategories(categories).slice(0, 12);

  const openCatalog = (patch: Parameters<typeof setFilters>[0]) => {
    tap();
    useCatalog.getState().reset();
    setFilters(patch);
    router.navigate("/catalog");
  };

  // computer: categories on the left, banner and «Новинки» beside them (not the phone screen stretched)
  if (desktop) return <DesktopHome categories={categories} orders={activeOrders} openCatalog={openCatalog} blocks={siteBlocks} />;

  return (
    <>
    <Animated.ScrollView
      style={{ flex: 1, backgroundColor: "transparent" }}
      contentContainerStyle={{ paddingBottom: bottomSpace }}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      scrollEventThrottle={16}
    >
      <View onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)} style={[styles.hero, { paddingTop: insets.top + 8, backgroundColor: "transparent" }]}>
        {!desktop ? <WinterHeader active={focused} top={insets.top} /> : null}
        {desktop ? null : (
        <View style={styles.heroTop}>
          <View style={[styles.heroSide, { left: 0 }]}>
            <Pressable
              onPress={() => {
                tap();
                toggleTheme();
              }}
              hitSlop={6}
              style={[styles.glass, glass]}
              accessibilityLabel={mode === "dark" ? "Светлая тема" : "Тёмная тема"}
            >
              <Ionicons name={mode === "dark" ? "sunny-outline" : "moon-outline"} size={20} color={iconColor} />
            </Pressable>
            {uiScale.available ? (
              <Pressable
                onPress={() => {
                  tap();
                  setSizeOpen(true);
                }}
                hitSlop={6}
                style={[styles.glass, glass]}
                accessibilityLabel="Размер интерфейса"
              >
                <Text maxFontSizeMultiplier={1} style={[styles.sizeIcon, { color: iconColor }]}>Aa</Text>
              </Pressable>
            ) : null}
          </View>
          <Wordmark size={wordSize} anchor winter />
          <View style={[styles.heroSide, { right: 0 }]}>
            <Pressable onPress={() => router.push("/favorites")} hitSlop={6} style={[styles.glass, glass]} accessibilityLabel="Избранное">
              <FavHeart size={21} />
            </Pressable>
          </View>
        </View>
        )}
        <FitText style={[styles.subtitle, { color: dark ? "#E3D3F2" : "#7A6A9A" }, desktop && { fontSize: 22, marginTop: 18 }]}>
          Сеть магазинов косметики и парфюмерии
        </FitText>

        {desktop ? null : (
        <View style={styles.searchRow}>
          <Pressable
            style={[styles.search, dark ? styles.searchDark : styles.searchLight]}
            onPress={() => openCatalog({})}
            accessibilityRole="search"
            accessibilityLabel="Поиск: название, бренд, артикул"
          >
            <Ionicons name="search-outline" size={20} color={dark ? "#FAF7FD" : BRAND_VIOLET} />
            <Text style={[styles.searchText, { color: dark ? "#C3AECF" : "#8A7CA6" }]} numberOfLines={1}>
              Название, бренд, артикул
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              tap();
              router.push("/scanner");
            }}
            accessibilityRole="button"
            accessibilityLabel="Сканировать штрихкод"
            style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.96 : 1 }] }]}
          >
            <LinearGradient colors={[BRAND_PINK, "#A93BF2"]} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.9 }} style={styles.scan}>
              <Ionicons name="barcode-outline" size={26} color="#fff" />
            </LinearGradient>
          </Pressable>
        </View>
        )}
        <Stories openCatalog={openCatalog} />
        <YourRestocks />
        <PendingOrderNote orders={activeOrders} />
        {/* retail without a loyalty card: how to get the discount prices */}
        <CardHintTile />
      </View>

      <View style={{marginHorizontal:16,marginBottom:16}}><CampaignBanner /></View>
      {/* new home content: scroll-driven box scene + categories with images */}
      <View onLayout={(e) => setSceneTop(e.nativeEvent.layout.y)}>
        <HomeScene scrollY={scrollY} sectionTop={sceneTop} topInset={(headerH || insets.top + 200) + (desktop ? 72 : 0)} bottomSpace={bottomSpace} onCatalog={() => openCatalog({})} />
      </View>
      <View style={desktop ? { width: "100%", maxWidth: 1240, alignSelf: "center", paddingHorizontal: 12 } : undefined}>
      {/* until the admin-panel home arrives — nothing (not the built-in home flashing for a moment) */}
      {siteBlocks === undefined ? null : siteBlocks ? (
        <>
          {!customer && (
            <Pressable style={styles.loginBanner} onPress={() => router.push("/login")}>
              <Ionicons name="pricetags-outline" size={22} color={colors.violet} />
              <View style={{ flex: 1 }}>
                <Text style={styles.loginTitle}>Войдите, чтобы видеть оптовые цены</Text>
                <Text style={styles.loginText}>И оформлять заказы с подтверждением менеджера</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.violet} />
            </Pressable>
          )}

          <HomeBlocks blocks={siteBlocks} categories={categories} openCatalog={openCatalog} />
        </>
      ) : (
        <>
          <View style={{ paddingTop: 8 }}>
            <PromoHero desktop={false} openCatalog={openCatalog} />
          </View>
          {tops.length > 0 && <HomeCategories categories={tops} onOpen={(guid) => openCatalog(guid ? { categoryGuid: guid } : {})} />}

          {!customer && (
            <Pressable style={styles.loginBanner} onPress={() => router.push("/login")}>
              <Ionicons name="pricetags-outline" size={22} color={colors.violet} />
              <View style={{ flex: 1 }}>
                <Text style={styles.loginTitle}>Войдите, чтобы видеть оптовые цены</Text>
                <Text style={styles.loginText}>И оформлять заказы с подтверждением менеджера</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.violet} />
            </Pressable>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
            {QUICK.map((q) => {
              const hot = !!promo?.saleFirst && q.key === "sale";
              return (
                <Pressable key={q.key} style={[styles.quick, hot && { backgroundColor: colors.brand, borderColor: colors.brand }]} onPress={() => openCatalog({ quick: [q.key] })}>
                  <Ionicons name={q.icon} size={18} color={hot ? "#fff" : colors.pink} />
                  <Text style={[styles.quickText, hot && { color: "#fff" }]}>{q.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* «Новинки» and «Снова в наличии» (receipts / transfers from 1С) */}
          <View style={{ marginTop: 14 }}>
            <ArrivalsRow desktop={false} openCatalog={openCatalog} />
          </View>


        </>
      )}

      <HomeBrands openCatalog={openCatalog} />
      <Pressable style={styles.contacts} onPress={() => router.push("/info")}>
        <Ionicons name="call-outline" size={18} color={colors.muted} />
        <Text style={{ color: colors.muted, fontWeight: "600" }}>Контакты и документы</Text>
      </Pressable>
      </View>
    </Animated.ScrollView>
    <WinterSides top={insets.top + 82} bottom={bottomSpace - 12} />
    <Sheet open={sizeOpen} onClose={() => setSizeOpen(false)} title="Размер интерфейса">
      <SheetOptions
        options={[...UI_SIZES]}
        value={uiScale.available ? uiScale.get() : "1"}
        onSelect={(v) => {
          setSizeOpen(false);
          if (v === uiScale.get()) return;
          Alert.alert("Изменить размер?", "Приложение перезапустится, чтобы применить новый размер.", [
            { text: "Отмена", style: "cancel" },
            { text: "Применить", onPress: () => uiScale.apply(v) },
          ]);
        }}
      />
    </Sheet>
    </>
  );
}

const styles = themed(() => ({
  hero: { paddingHorizontal: 18, paddingBottom: 18, overflow: "hidden" },
  heroTop: { height: 56, alignItems: "center", justifyContent: "center" },
  heroSide: { position: "absolute", top: 8, flexDirection: "row", gap: 8 },
  glass: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  glassLight: { backgroundColor: "rgba(255,255,255,0.62)", borderColor: "rgba(121,37,214,0.16)", boxShadow: "0 6px 16px rgba(121,37,214,0.12)" },
  glassDark: { backgroundColor: "rgba(255,255,255,0.08)", borderColor: "rgba(220,190,255,0.24)", boxShadow: "0 6px 16px rgba(0,0,0,0.25)" },
  sizeIcon: { fontSize: 16, fontWeight: "600" },
  subtitle: { fontSize: 14, fontWeight: "500", textAlign: "center", marginTop: 4, marginBottom: 18 },
  searchRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  search: { flex: 1, height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, borderWidth: 1 },
  searchLight: { backgroundColor: "rgba(250,247,255,0.85)", borderColor: "rgba(121,37,214,0.22)", boxShadow: "0 8px 20px rgba(121,37,214,0.08)" },
  searchDark: { backgroundColor: "rgba(255,255,255,0.09)", borderColor: "rgba(200,160,255,0.35)" },
  searchText: { fontSize: 16, flexShrink: 1 },
  scan: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", boxShadow: "0 8px 18px rgba(169,59,242,0.32)" },
  loginBanner: {
    margin: 16, marginBottom: 0, padding: 14, borderRadius: radius.lg, backgroundColor: colors.violetSoft,
    flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: colors.violetBorder,
  },
  loginTitle: { fontWeight: "800", color: colors.text, fontSize: 14 },
  loginText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  quickRow: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  quick: {
    flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.card, borderRadius: 999,
    paddingHorizontal: 14, height: 40, borderWidth: 1, borderColor: colors.border,
  },
  quickText: { fontWeight: "700", color: colors.text, fontSize: 13 },
  section: { fontSize: 20, fontWeight: "900", color: colors.text, marginHorizontal: 16, marginTop: 24, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, gap: 8 },
  cat: {
    width: "48%", flexGrow: 1, minHeight: 56, backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1,
    borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 6,
  },
  catText: { flex: 1, fontWeight: "700", color: colors.text, fontSize: 13 },
  contacts: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 28, padding: 10 },
}));
