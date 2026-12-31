import { campaignActive } from "@/campaign";
import { night, nightAmount } from "@/nightPrices";
import { PricePanel } from "@/components/PricePanel";
import { increaseCart, useCartFlight } from "./CartFlight";
import { PERFUME_BUNDLE_PRODUCTS, perfumeBundleActive } from "@/perfumeBundle";
import { CompactProductPrices } from "./CompactProductPrices";
import { RestockButton } from "./RestockButton";
import { useCampaign } from "@/useCampaign";
import { AssortmentPhoto } from "./AssortmentPhoto";
import { AssortmentBadge } from "./AssortmentBadge";
import { retailPricePromotion } from "../retailPricePromotion";
import { CardRetailPrices } from "./CardRetailPrices";
import { cardCaption, sharedPromoPrice } from "../cardCaption";
import { promotionalPrice, resolveCustomerPriceType } from "../pricing";
import { wholesalePriceComparison } from "../wholesalePricePanels";
import { memo, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "@/router";
import { Ionicons } from "@expo/vector-icons";
import { imageUrl } from "../api";
import { seedProduct } from "../productSeed";
import { money, stockLabel } from "../format";
import { useIOS } from "../ios";
import { priceRows } from "./Price";
import { WholesalePriceComparison } from "./WholesalePriceComparison";
import { VIOLET_ACTION } from "./TabBar";
import { tap } from "./ui";
import type { PriceType } from "../pricing";
import type { Customer, Product } from "../types";
import { FavHeart } from "./FavHeart";
import { useCartStore } from "../store/cart";
import { FitText } from "./FitText";
import { SafeImage } from "./SafeImage";
import { ProductLabels } from "./ProductLabels";
import { scaleStyles, useCardScale, withFonts, PHONE_CARD_SCALE } from "../cardScale";

type Props = {
  product: Product;
  customer: Customer | null;
  activePrice: PriceType;
  inCart: number;
  isFavorite: boolean;
  onAdd: (p: Product, fly?: () => void) => void;
  onOpen?: (p: Product) => void;
  onFavorite: (p: Product) => void;
  /** «Добавить товар» to an order: the button picks the product (onAdd) instead of the cart */
  pickMode?: boolean;
  questionMode?: boolean;
  picked?: number;
  /** variants are being checked */
  picking?: boolean;
  onPickStep?: (p: Product, dir: 1 | -1) => void;
  /** Home carousels size each card to its contents rather than stretching the prices apart. */
  strip?: boolean;
  /** Home showcase only: uniform compact cards; catalogue and order pickers keep their layouts. */
  homeCardHeight?: number;
};

// price columns: 1st pink, 2nd violet, 3rd dark (brand colors from the project)
// text on the light price panel: a deeper pink than the brand #e82c87 (3.7 : 1 → 5 : 1, audit UX-01)
const PRICE_COLORS = ["#c71f75", "#8b3dff"];

const STOCK = {
  high: { dot: "#34C759", bg: "rgba(52,199,89,0.12)", fg: "#1a7a35", fgDark: "#4ade80" },
  low: { dot: "#FF9500", bg: "rgba(255,149,0,0.13)", fg: "#b35f00", fgDark: "#fbbf24" },
  out: { dot: "#FF3B30", bg: "rgba(255,59,48,0.1)", fg: "#c4271d", fgDark: "#ff7a70" },
};

/** Product card for the iOS-style catalog grid (fixed-height blocks keep rows aligned). */
function CatalogCardBase({ product, customer, activePrice, inCart, isFavorite, onAdd, onOpen, onFavorite, pickMode, questionMode, picked = 0, picking, onPickStep, strip = false, homeCardHeight }: Props) {
  const campaign = useCampaign();
  const showPromo = campaignActive(campaign) && campaign.usePromoPrices;
  const bundleOffer = perfumeBundleActive(campaign) && PERFUME_BUNDLE_PRODUCTS.some(p => p.id === product.id);
  const inBundles = useCartStore(s => s.items.filter(i => i.id === product.id && i.giftBundleId).reduce((sum, i) => sum + i.quantity, 0));
  const k = useCardScale();
  const styles = homeCardHeight ? homeStyles : k === 1 ? baseStyles : phoneStyles;
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const img = imageUrl(product.images?.[0]?.path, 480);
  const { photo, fly } = useCartFlight(img);
  const stock = stockLabel(product.stock);
  const st0 = STOCK[stock.tone];
  const st = { ...st0, fg: dark ? st0.fgDark : st0.fg };
  const out = stock.tone === "out";
  const retailPromotion = retailPricePromotion(product, customer);
  const role = resolveCustomerPriceType(customer);
  const retail = role === "retail" || role === "discount" || role === "guest";
  const shock = retail && (promotionalPrice(product, "retail") !== null || promotionalPrice(product, "discount") !== null);
  const promoted = shock || wholesalePriceComparison(product, customer)?.onSale || !!retailPromotion;
  const rows = priceRows(product, customer, activePrice).slice(0, 3);
  const shared = retail && sharedPromoPrice(shock || showPromo && !!product.labels?.includes("promotion"), rows[0].value, rows[1].value);
  const back = !product.assortmentEnabled && product.labels?.includes("back") && !product.labels.includes("new") && !out;
  const labels = product.labels?.filter(label => (showPromo || label !== "promotion") && (label !== "back" || (!back && !out)));
  const brand = product.brand?.name ?? "";
  const caption = cardCaption(product.name, product.assortmentEnabled ? "" : brand, !back && !product.assortmentEnabled);
  const badge = promoted || labels?.some(label => ["new", "promotion", "hit", "back"].includes(label));
  // three prices side by side need ~180 px; a narrower card lists them one per line
  const [pricesW, setPricesW] = useState(0);
  const narrowPrices = k === 1 && rows.length >= 3 && pricesW > 0 && pricesW < 180;
  const onPricesLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (Math.abs(w - pricesW) > 2) setPricesW(w);
  };

  return (
    <Pressable
      testID={`catalog-product-${product.id}`}
      onPress={() => {
        if (onOpen) { onOpen(product); return; }
        seedProduct(product);
        router.push(`/product/${product.id}`);
      }}
      accessibilityRole="button"
      accessibilityLabel={product.name}
      style={[styles.card, homeCardHeight ? { height: homeCardHeight } : null, !strip && { flex: 1 }, { backgroundColor: c.cell }, dark && { boxShadow: undefined }]}
    >
      <View ref={photo} collapsable={false} style={styles.photo}>
        {product.assortmentEnabled && product.variants?.length ? <AssortmentPhoto product={product} /> : img ? (
          <SafeImage uri={img} style={[styles.image, badge && { marginTop: 21, height: homeCardHeight ? 65 : k === 1 ? 143 : 109 }]} contentFit="contain" transition={150} recyclingKey={String(product.id)} />
        ) : (
          <Ionicons name="image-outline" size={34 * k} color="#C7C7CC" />
        )}
        {/* «Новинка» / «Хит» / «Снова в наличии» */}
        <ProductLabels promotion={promoted} labels={labels} compact />
        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? "Убрать из избранного" : "В избранное"}
          onPress={() => {
            tap();
            onFavorite(product);
          }}
          style={({ pressed }) => [styles.fav, pressed && { opacity: 0.74 }]}
        >
          <FavHeart size={23 * k} active={isFavorite} color="#7925D6" /* on the white photo tile in both themes */ />
        </Pressable>
      </View>

      {product.assortmentEnabled ? <AssortmentBadge product={product} compact={!!homeCardHeight} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginBottom: 4 }}>
          <Text numberOfLines={1} style={[styles.brand, { flex: 1, color: c.secondary }]}>{brand.toUpperCase() || " "}</Text>
          {back || caption.size ? <Text numberOfLines={1} style={{ color: dark ? "#65de99" : "#087343", fontSize: k === 1 && !homeCardHeight ? 11 : 9 }}>
            {back ? "Снова в наличии" : caption.size}
          </Text> : null}
        </View>
      )}
      <Text numberOfLines={k === 1 || homeCardHeight ? 2 : 3} style={[styles.name, { color: c.label, fontWeight: "600" }]}>
        {caption.title}
      </Text>

      <View style={styles.stock}>
        <View style={[styles.stockDot, { backgroundColor: st.dot }]} />
        <Text style={[styles.stockText, { color: st.fg }]}>{stock.text}</Text>
      </View>

      {retail ? (
        <CardRetailPrices retail={rows[0].value} card={rows[1].value} shared={shared} small={k !== 1 || !!homeCardHeight} />
      ) : homeCardHeight ? <CompactProductPrices product={product} customer={customer} active={activePrice} /> : customer?.priceType === "wholesale" || customer?.priceType === "big_wholesale" ? (
        <WholesalePriceComparison product={product} customer={customer} dark={dark} />
      ) : narrowPrices || customer?.priceType === "franchise" ? (
        // a narrow card (the home carousel on a computer): three columns cut the prices to «149…» —
        // one price per line instead (audit BUG-03)
        <PricePanel dark={dark} onLayout={onPricesLayout} style={[styles.pricesList, customer?.priceType === "franchise" && { minHeight: 78, paddingHorizontal: 8 }, { backgroundColor: dark ? "transparent" : "#fdf2f8" }]}>
          {rows.map((r, i) => (
            <View key={r.label} style={[styles.priceLine, r.pending && { flexDirection: "column", alignItems: "flex-start", gap: 1 }]}>
              <Text numberOfLines={1} style={[styles.priceLabel, { color: dark ? night.label : r.color ?? PRICE_COLORS[i] ?? "#6B5A7B", textAlign: "left", flexShrink: 1 }]}>
                {r.label}
              </Text>
              <FitText minimumFontScale={0.75} style={[styles.priceValue, { color: dark ? nightAmount(i) : r.color ?? PRICE_COLORS[i] ?? "#2A1A3A", fontSize: 13, marginTop: 0 }]}>
                {r.pending ? "Цена не установлена" : money(r.value)}
              </FitText>
            </View>
          ))}
        </PricePanel>
      ) : (
      <PricePanel dark={dark} onLayout={onPricesLayout} style={[styles.prices, { backgroundColor: dark ? "transparent" : "#fdf2f8" }]}>
        {rows.map((r, i) => (
          <View key={r.label} style={[styles.priceCol, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: dark ? night.divider : "rgba(139,61,255,0.18)" }]}>
            <FitText minimumFontScale={0.55} style={[styles.priceLabel, { color: dark ? night.label : r.color ?? PRICE_COLORS[i] ?? "#6B5A7B" }]}>
              {r.label}
            </FitText>
            <FitText
              minimumFontScale={0.6}
              style={[styles.priceValue, { color: dark ? nightAmount(i) : r.color ?? PRICE_COLORS[i] ?? "#2A1A3A", fontSize: k === 1 ? (rows.length >= 3 ? 15 : 20) : rows.length >= 3 ? 11 : 15 }]}
            >
              {r.pending ? "Цена не установлена" : money(r.value)}
            </FitText>
          </View>
        ))}
      </PricePanel>
      )}

      {!pickMode && !questionMode && bundleOffer ? <View style={{ gap: 2, marginTop: 4, marginBottom: 6 }}><Text style={{ color: "#c71f75", fontSize: 11, fontWeight: "700" }}>1+2 · любые 3 за 999 ₽</Text>{inBundles > 0 ? <Text style={{ color: "#15965b", fontSize: 11 }}>В наборах: {inBundles} шт.</Text> : null}</View> : null}
      {!strip || homeCardHeight ? <View style={{ flex: 1 }} /> : null}
      {out && !pickMode ? (
        <RestockButton productId={product.id} />
      ) : pickMode && picked > 0 ? (
        <PickRow product={product} qty={picked} out={out} dark={dark} label={c.label} onStep={onPickStep} />
      ) : !pickMode && !product.assortmentEnabled && inCart > 0 && !out ? (
        <QtyRow fly={fly} product={product} qty={inCart} dark={dark} label={c.label} />
      ) : (
        <Pressable
          disabled={(!questionMode && out) || picking}
          accessibilityRole="button"
          accessibilityLabel={questionMode ? `Задать вопрос: ${product.name}` : out ? "Нет в наличии" : pickMode ? `Добавить ${product.name}` : product.assortmentEnabled ? "Выбрать виды" : "Добавить в корзину"}
          onPress={() => {
            tap();
            if (pickMode || questionMode) onAdd(product);
            else onAdd(product, fly);
          }}
          style={({ pressed }) => [{ opacity: out && !questionMode ? 0.45 : pressed ? 0.88 : 1 }]}
        >
          <LinearGradient
            colors={out && !questionMode ? ["#AEAEB2", "#AEAEB2"] : VIOLET_ACTION}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[styles.button, !out && { boxShadow: "0 4px 12px rgba(139,61,255,0.3)" }]}
          >
            {picking ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Ionicons name={questionMode ? "chatbubble-ellipses-outline" : pickMode && !out ? "add" : "bag-outline"} size={(pickMode && !out ? 20 : 18) * k} color="#fff" />
            )}
            <Text numberOfLines={1} style={styles.buttonText}>
              {questionMode ? "Задать вопрос" : out ? "Нет в наличии" : pickMode ? "Добавить" : product.assortmentEnabled ? "Выбрать виды" : "В корзину"}
            </Text>
          </LinearGradient>
        </Pressable>
      )}
    </Pressable>
  );
}

/** Give the quantity controls all remaining width next to the cart shortcut. */
function QtyRow({ product, qty, dark, label, fly }: { fly: () => void; product: Product; qty: number; dark: boolean; label: string }) {
  const key = String(product.id);
  const min = Math.max(1, product.minOrderQty ?? 1);
  const cap = typeof product.stock === "number" && product.stock > 0 ? product.stock : Infinity;
  const set = (n: number) => {
    tap();
    // below the minimum order the line is removed, like «−» at 1 on the site
    useCartStore.getState().setQuantity(key, n < min ? 0 : Math.min(n, cap));
  };
  return (
    <Stepper
      qty={qty}
      dark={dark}
      label={label}
      atCap={qty >= cap}
      minusLabel={qty <= min ? "Убрать из корзины" : "Уменьшить количество"}
      onMinus={() => set(qty - 1)}
      onPlus={() => increaseCart(product.id, () => set(qty + 1), fly)}
      side={{
        icon: "bag-outline",
        a11y: "В корзине, перейти в корзину",
        onPress: () => {
          tap();
          router.navigate("/cart");
        },
      }}
    />
  );
}

/** The same row on «Добавить товар»: changes the picked quantity, never the cart. */
function PickRow({ product, qty, out, dark, label, onStep }: { product: Product; qty: number; out: boolean; dark: boolean; label: string; onStep?: (p: Product, dir: 1 | -1) => void }) {
  const min = Math.max(1, product.minOrderQty ?? 1);
  const cap = typeof product.stock === "number" && product.stock > 0 ? product.stock : Infinity;
  return (
    <Stepper
      qty={qty}
      dark={dark}
      label={label}
      atCap={out || qty + min > cap}
      minusLabel={qty <= min ? "Убрать из выбранных" : "Уменьшить количество"}
      onMinus={() => {
        tap();
        onStep?.(product, -1);
      }}
      onPlus={() => {
        tap();
        onStep?.(product, 1);
      }}
      side={{ label: "Выбрано", icon: "checkmark", a11y: `Выбрано ${qty} шт.` }}
    />
  );
}

type Side = { label?: string; icon: keyof typeof Ionicons.glyphMap; a11y: string; onPress?: () => void };

function Stepper({ qty, dark, label, atCap, minusLabel, onMinus, onPlus, side }: { qty: number; dark: boolean; label: string; atCap: boolean; minusLabel: string; onMinus: () => void; onPlus: () => void; side: Side }) {
  const k = useCardScale();
  const styles = k === 1 ? baseStyles : phoneStyles;
  const [w, setW] = useState(0);
  const compact = !side.label || w < 174;
  const buttonSize = k === 1 ? 44 : 36;
  const pressedStyle = { backgroundColor: dark ? "#50336e" : "#f1e6ff", borderRadius: 22 };
  return (
    <View style={styles.qtyRow} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View
        style={[
          styles.stepper,
          dark ? { backgroundColor: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.16)" } : { backgroundColor: "#fff", borderColor: "rgba(31,41,55,0.14)" },
        ]}
      >
        <Pressable
          hitSlop={{ top: 5, bottom: 5, left: 1, right: 1 }}
          accessibilityRole="button"
          accessibilityLabel={minusLabel}
          onPress={onMinus}
          style={({ pressed }) => [styles.stepBtn, pressed && pressedStyle]}
        >
          <Ionicons name="remove" size={20} color={label} />
        </Pressable>
        <FitText minimumFontScale={0.7} style={[styles.qty, { color: label }]}>
          {qty}
        </FitText>
        <Pressable
          hitSlop={{ top: 5, bottom: 5, left: 1, right: 1 }}
          disabled={atCap}
          accessibilityRole="button"
          accessibilityLabel="Увеличить количество"
          onPress={onPlus}
          style={({ pressed }) => [styles.stepBtn, atCap ? { opacity: 0.3 } : pressed && pressedStyle]}
        >
          <Ionicons name="add" size={20} color={label} />
        </Pressable>
      </View>
      <Pressable
        hitSlop={{ top: 4, bottom: 4 }}
        disabled={!side.onPress}
        accessibilityRole={side.onPress ? "button" : "text"}
        accessibilityLabel={side.a11y}
        onPress={side.onPress}
        style={({ pressed }) => [{ width: compact ? buttonSize : 75, opacity: pressed ? 0.88 : 1 }]}
      >
        <LinearGradient
          colors={VIOLET_ACTION}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[styles.button, styles.inCartBtn, { boxShadow: "0 4px 12px rgba(139,61,255,0.3)" }]}
        >
          {compact ? (
            <Ionicons name={side.icon} size={k === 1 ? 23 : 20} color="#fff" />
          ) : (
            <FitText minimumFontScale={0.9} style={[styles.buttonText, { fontSize: k === 1 ? 13 : 11 }]}>
              {side.label}
            </FitText>
          )}
        </LinearGradient>
      </Pressable>
    </View>
  );
}

export const CatalogCard = memo(CatalogCardBase);

const baseStyles = StyleSheet.create({
  card: {
    margin: 5,
    padding: 10,
    borderRadius: 22,
    boxShadow: "0 4px 16px rgba(31,41,55,0.07)",
  },
  photo: { height: 168, borderRadius: 16, overflow: "hidden", backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  image: { width: "92%", height: "92%" },
  fav: { position: "absolute", top: 2, right: 2, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  brand: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  name: { fontSize: 15, lineHeight: 19, height: 38 },
  stock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    marginTop: 7,
    borderRadius: 999,
    paddingVertical: 2,
  },
  stockDot: { width: 7, height: 7, borderRadius: 4 },
  stockText: { fontSize: 13, fontWeight: "500" },
  prices: { flexDirection: "row", borderRadius: 14, paddingVertical: 7, marginTop: 9, height: 54 },
  priceCol: { flex: 1, paddingHorizontal: 6, justifyContent: "center", alignItems: "center" },
  pricesList: { borderRadius: 14, paddingVertical: 6, paddingHorizontal: 10, marginTop: 9, gap: 2 },
  priceLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  priceLabel: { fontSize: 11, textAlign: "center" },
  priceValue: { fontWeight: "700", marginTop: 1, textAlign: "center" },
  button: { height: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 10 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  stepper: { flex: 1, flexDirection: "row", alignItems: "center", height: 44, borderRadius: 22, borderWidth: 1 },
  stepBtn: { flex: 1, height: 42, alignItems: "center", justifyContent: "center" },
  qty: { minWidth: 20, textAlign: "center", fontSize: 17, fontWeight: "800" },
  inCartBtn: { marginTop: 0, paddingHorizontal: 4 },
});

/** phone: the whole card at 0.8 (cardScale.ts) */
const phoneStyles = StyleSheet.create(
  withFonts(scaleStyles(baseStyles, PHONE_CARD_SCALE), {
    brand: { fontSize: 10, letterSpacing: 0 },
    name: { fontSize: 13, lineHeight: 16, height: 48 },
    stockText: { fontSize: 11 },
    priceLabel: { fontSize: 11 },
    buttonText: { fontSize: 13 },
    qty: { fontSize: 15 },
    // «В корзину»: 36 px — the small button of the scale
    button: { height: 36, borderRadius: 18 },
    stepper: { height: 36, borderRadius: 18 },
    stepBtn: { height: 34 },
  })
);

/** Same actions and data as CatalogCard, with a fixed home-strip geometry. */
const homeStyles = StyleSheet.create({
  ...baseStyles,
  card: { ...baseStyles.card, padding: 9, borderWidth: 1, borderColor: "rgba(139,61,255,0.10)", overflow: "hidden" },
  photo: { ...baseStyles.photo, height: 90, marginBottom: 6 },
  brand: { ...baseStyles.brand, fontSize: 11, lineHeight: 14, height: 14 },
  name: { ...baseStyles.name, fontSize: 13, lineHeight: 16, height: 32 },
  stock: { ...baseStyles.stock, marginTop: 6, paddingVertical: 2, paddingHorizontal: 0, gap: 4 },
  stockDot: { width: 5, height: 5, borderRadius: 3 },
  stockText: { fontSize: 11, lineHeight: 14, fontWeight: "500" },
  button: { ...baseStyles.button, height: 36, borderRadius: 18, gap: 5, marginTop: 8 },
  buttonText: { ...baseStyles.buttonText, fontSize: 13 },
});
