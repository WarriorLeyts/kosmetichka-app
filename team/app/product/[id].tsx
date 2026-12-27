import { samePayload } from "@/samePayload";
import { ProductLabels } from "@/components/ProductLabels";
import { CategoryCMegaBadge } from "@/components/CategoryCMega";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, Alert, AppState, StyleSheet, Text, TextInput, View, Switch } from "react-native";
import { router } from "@/router";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { ProductImage as Image } from "@/components/ProductImage";
import { Ionicons } from "@expo/vector-icons";
import * as ImageManipulator from "expo-image-manipulator";
import { Screen } from "@/components/Screen";
import { ActionButton, Card, ErrorState, Loading, SectionTitle, VIOLET } from "@/components/kit";
import { Description } from "@/components/Description";
import { TeamMark } from "@/components/TeamHeader";
import { useTabCatalog } from "@/catalog";
import { money } from "@/format";
import { StockLine } from "@/components/StockLine";
import { afterSheet, pickFile } from "@/components/chat/Attach";
import { openUrl } from "@/components/chat/MessageBody";
import { Sheet, SheetOptions } from "@/components/iosui/Sheet";
import { useLoad } from "@/useLoad";
import { del, formFile, get, put, request } from "@/api";
import { useIOS } from "@/ios";
import { onBrowserOnline } from "@/browserOnline";

type Product = {
  brand?: { name: string; guid: string; _count?: { products: number } } | null;
  promoPrices?: Record<string, number | null>;
  description?: string | null;
  shortDescription?: string | null;
  usage?: string | null;
  features?: string | null;
  composition?: string | null;
  country?: string | null;
  skinType?: string | null;
  specs?: unknown;
  categoryCMega?: string | null; id: number; name: string; barcode: string | null; article: string | null; guid: string; stock?: number | null; stockByWarehouse?: { name: string; qty: number }[]; barcodes?: { barcode: string; unitName: string | null }[]; images: { id: number; path: string }[]; prices?: { priceType: string; price: number }[] };
type Variants = { enabled: boolean; variants: { id: number; imageId: number; imageUrl: string; name: string; sortOrder: number; available: boolean }[]; images: { id: number; path: string; url: string }[] };

const TIERS = [
  ["retail", "Розница"], ["discount", "Скидка по карте"],
  ["wholesale", "Опт"], ["big_wholesale", "Крупный опт"],
] as const;

function PricePanel({ product }: { product: Product }) {
  const dark = useIOS().blurTint === "dark";
  const line = dark ? "#574364" : "#E8D6F4";
  return (
    <View style={{ backgroundColor: dark ? "#302034" : "#FEF2F9", borderRadius: 19, paddingHorizontal: 10 }}>
      {[0, 2].map(start => (
        <View key={start} style={{ flexDirection: "row", paddingVertical: 11, borderTopColor: line, borderTopWidth: start ? 1 : 0 }}>
          {TIERS.slice(start, start + 2).map(([type, label], index) => {
            const price = product.prices?.find(row => row.priceType === type)?.price;
            const promo = product.promoPrices?.[type];
            const value = promo || price;
            const color = index ? (dark ? "#C199FF" : "#8130E3") : (dark ? "#FF84BF" : "#D61672");
            return (
              <View key={type} style={{ flex: 1, alignItems: "center", justifyContent: "center", borderLeftColor: line, borderLeftWidth: index }}>
                <Text style={{ color, fontSize: 13.5, fontWeight: "500", textAlign: "center" }}>{label}</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={{ color, fontSize: 22, fontWeight: "800", marginTop: 2 }}>
                  {value && value > 0 ? money(value) : "—"}
                </Text>
                {promo && price && promo < price ? <Text style={{ color, fontSize: 12, textDecorationLine: "line-through" }}>{money(price)}</Text> : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Details({ product: p }: { product: Product }) {
  const specs = Array.isArray(p.specs) ? p.specs.filter(x => typeof x?.name === "string" && x.value != null).map(x => x.name + " · " + String(x.value)) : [];
  const sections = [
    ["О продукте", [p.shortDescription, p.description].filter(Boolean).join("\n\n")],
    ["Особенности", p.features], ["Способ применения", p.usage], ["Состав", p.composition],
    ["Характеристики", [p.skinType && "Тип кожи / волос · " + p.skinType, p.country && "Страна · " + p.country, ...specs].filter(Boolean).join("\n")],
  ].filter(([, body]) => body?.trim());
  if (!sections.length) return null;
  const text = sections.map(([title, body]) =>
    body?.trim().startsWith("**") ? body : `**${title}**\n${body}`
  ).join("\n\n");
  return <Description text={text} />;
}

/** Товар: data from 1C, photo (replace / delete — as the site), variant names per photo. */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useIOS();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [availability, setAvailability] = useState<Record<number, boolean>>({});
  const [names, setNames] = useState<Record<number, string>>({});
  const { data, error, loading, reload, setData } = useLoad(async () => {
    const [p, v] = await Promise.all([get<{ product: Product }>(`/api/admin/products/${id}`), get<Variants>(`/api/admin/products/${id}/variants`)]);
    return { product: p.product, ...v };
  }, [id], { refocus: false });
  const dataRef = useRef(data);
  dataRef.current = data;

  useFocusEffect(useCallback(() => {
    let alive = true, pending = false;
    let lastStarted = -Infinity;
    const visible = () => !["background", "inactive"].includes(AppState.currentState) &&
      (typeof document === "undefined" || !document.hidden);
    const refresh = async () => {
      if (!alive || !visible() || dataRef.current?.product.id !== Number(id) || pending || Date.now() - lastStarted < 1000) return;
      pending = true;
      lastStarted = Date.now();
      try {
        const fresh = await request<{ product: Product }>(`/api/admin/products/${id}`, { cache: "no-store" });
        if (alive) setData(current => current?.product.id === fresh.product.id && !samePayload(current.product, fresh.product) ? { ...current, product: fresh.product } : current);
      } catch { /* Keep the last successful read; retry on return, reconnect or the next interval. */ }
      finally { pending = false; }
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 30_000);
    const sub = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    const onVisible = () => { if (visible()) void refresh(); };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    const offOnline = onBrowserOnline(onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      sub.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
      offOnline();
    };
  }, [id, setData]));

  const variantImages = data?.images;
  const variants = data?.variants;
  const variantsEnabled = data?.enabled;
  useEffect(() => {
    if (!variantImages || !variants) return;
    const n: Record<number, string> = {};
    for (const img of variantImages) n[img.id] = variants.find((v) => v.imageId === img.id)?.name ?? "";
    setNames(n);
    setEnabled(!!variantsEnabled);
    setSelected(variants.map(v => v.imageId));
    setAvailability(Object.fromEntries(variants.map(v => [v.imageId, v.available])));
  }, [variantImages, variants, variantsEnabled]);

  const p = data?.product;
  const [slide, setSlide] = useState(0);
  useEffect(() => setSlide(0), [variantImages]);
  const photos = data?.images ?? [];
  const current = Math.min(slide, Math.max(0, photos.length - 1));
  const image = photos[current];
  const volume = [...(p?.name ?? "").matchAll(/(\d+(?:[.,]\d+)?)\s?(мл|ml|гр|г|g|кг|л|шт)(?![a-zа-яё])/gi)].pop();
  const codes = [...new Set([p?.barcode, ...(p?.barcodes ?? []).map(b => b.barcode)].filter(Boolean))].map(code => {
    const unit = p?.barcodes?.find(b => b.barcode === code)?.unitName;
    return unit ? `${code} (${unit})` : code;
  });
  const dark = c.blurTint === "dark";

  const upload = async (how: string) => {
    setSheet(false);
    await afterSheet();
    const f = await pickFile(how as "camera" | "library", true).catch(() => null);
    if (!f) return;
    setBusy("photo");
    try {
      // the site accepts jpeg/png/webp — convert (HEIC from iPhone) and shrink
      const jpg = await ImageManipulator.manipulateAsync(f.uri, [{ resize: { width: 1600 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
      const form = new FormData();
      form.append("image", await formFile(jpg.uri, `product-${id}.jpg`, "image/jpeg"), `product-${id}.jpg`);
      await request(`/api/admin/products/${id}/images`, { method: "POST", body: form });
      await reload();
    } catch (e) {
      Alert.alert("Фото не загружено", e instanceof Error ? e.message : "");
    } finally {
      setBusy("");
    }
  };

  const removePhotos = () =>
    Alert.alert("Удалить фото товара?", "Клиенты увидят товар без фото.", [
      { text: "Отмена", style: "cancel" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: async () => {
          setBusy("del");
          try {
            await del(`/api/admin/products/${id}/images`);
            await reload();
          } catch (e) {
            Alert.alert("Не удалено", e instanceof Error ? e.message : "");
          } finally {
            setBusy("");
          }
        },
      },
    ]);

  const saveVariants = async () => {
    if (!data) return;
    setBusy("variants");
    try {
      const variants = selected.map((imageId, i) => ({ imageId, name: names[imageId]?.trim() || `Вариант ${i + 1}`, available: availability[imageId] !== false, sortOrder: i }));
      await put(`/api/admin/products/${id}/variants`, { enabled, variants });
      await reload();
      Alert.alert("Сохранено", variants.length ? `Вариантов: ${variants.length}` : "Варианты убраны");
    } catch (e) {
      Alert.alert("Не сохранено", e instanceof Error ? e.message : "");
    } finally {
      setBusy("");
    }
  };

  return (
    <Screen onRefresh={reload}>
      <View style={{ minHeight: 52, justifyContent: "center", alignItems: "center" }}>
        <TeamMark size={17} />
        <Pressable accessibilityLabel="Назад" accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace("/products")} style={{ position: "absolute", left: -9, padding: 8 }}>
          <Ionicons name="chevron-back" size={26} color={VIOLET} />
        </Pressable>
      </View>
      {loading && !data ? <Loading kind="product" /> : !p ? <ErrorState text={error || "Товар не найден"} onRetry={reload} /> : (
        <>
          <View style={[styles.hero, !image && { aspectRatio: 2 }]}>
            {image ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Открыть фото" style={StyleSheet.absoluteFill} onPress={() => openUrl(image.url)}>
                <Image source={{ uri: image.url.replace(/(\/api\/1c\/[^?#]+)$/, "$1?w=800") }} style={styles.photo} contentFit="contain" />
              </Pressable>
            ) : <><Ionicons name="image-outline" size={42} color="#ADA5BB" /><Text style={{ color: "#736982" }}>Без фото</Text></>}
            {photos.length > 1 && <>
              {([-1, 1] as const).map(d => (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={d < 0 ? "Предыдущее фото" : "Следующее фото"}
                  style={[styles.arrow, d < 0 ? { left: 5 } : { right: 5 }]} onPress={() => setSlide((current + d + photos.length) % photos.length)}>
                  <Ionicons name={d < 0 ? "chevron-back" : "chevron-forward"} color={VIOLET} size={23} />
                </Pressable>
              ))}
              <Text style={styles.counter}>{current + 1} из {photos.length}</Text>
            </>}
          </View>
          {p.brand?.guid && p.brand.name ? (
            <Pressable style={[styles.brand, { backgroundColor: c.cell }]} accessibilityRole="button" onPress={() => {
              useTabCatalog.getState().reset();
              useTabCatalog.getState().set({ brandGuids: [p.brand!.guid] });
              router.navigate("/products");
            }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.label, fontSize: 16, fontWeight: "700" }}>{p.brand.name.toUpperCase()}</Text>
                <Text style={{ color: c.secondary, fontSize: 13, marginTop: 2 }}>Все товары бренда{p.brand._count ? " · " + p.brand._count.products : ""}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={VIOLET} />
            </Pressable>
          ) : null}
          <Text selectable accessibilityRole="header" style={{ color: c.label, fontWeight: "700", fontSize: 22, lineHeight: 28, marginTop: 13 }}>{p.name}</Text>
          <ProductLabels inline promotion={TIERS.some(([type]) => (p.promoPrices?.[type] ?? 0) > 0)} />
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginVertical: 10 }}>
            {volume ? <Text style={[styles.badge, { color: dark ? "#D5B6FF" : "#5331A9", backgroundColor: dark ? "#38294D" : "#EFEAFF" }]}>{volume[1]} {volume[2].toLowerCase()}</Text> : null}
            {p.stock != null ? <Text style={[styles.badge, { fontWeight: "600", color: p.stock > 0 ? "#08743D" : "#B32C38", backgroundColor: p.stock > 0 ? "#E3F7EA" : "#FFE8EC" }]}>
              {p.stock > 0 ? "●  " + p.stock + " шт." : "Нет в наличии"}
            </Text> : null}
            <CategoryCMegaBadge value={p.categoryCMega} />
          </View>
          <PricePanel product={p} />
          {p.stockByWarehouse?.length ? <StockLine stock={p.stock} byWarehouse={p.stockByWarehouse} pillsOnly /> : null}
          <View style={{ marginVertical: 12, gap: 4 }}>
            {p.article ? <Text selectable style={{ color: c.secondary, fontSize: 14 }}>Арт. {p.article}</Text> : null}
            {codes.length ? <Text selectable style={{ color: c.secondary, lineHeight: 19, fontSize: 14 }}>Штрихкоды: {codes.join(", ")}</Text> : null}
            <Text selectable style={{ color: c.secondary, fontSize: 13 }}>Код 1С: {p.guid}</Text>
          </View>
          <Details product={p} />
          <SectionTitle>Управление фото</SectionTitle>
          <Card>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              <ActionButton label={data.images.length ? "Заменить фото" : "Добавить фото"} icon="camera-outline" loading={busy === "photo"} onPress={() => setSheet(true)} />
              {data.images.length ? <ActionButton label="Удалить" kind="danger" loading={busy === "del"} onPress={removePhotos} /> : null}
            </View>
            <Text style={{ color: c.secondary, fontSize: 12.5, marginTop: 8 }}>Новое фото заменяет все текущие — так же, как в админке сайта</Text>
          </Card>

          <SectionTitle>Ассортимент по фото</SectionTitle>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}><Switch accessibilityLabel="Ассортимент — выбор по фото" value={enabled} onValueChange={setEnabled} /><Text style={{ flex: 1, color: c.label }}>Ассортимент — выбор по фото</Text></View>
            <Text style={{ color: c.secondary, marginBottom: 12 }}>Одна номенклатура, общая цена и остаток. Наличие выбранных видов подтверждается при сборке.</Text>
            {enabled && <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}><ActionButton label="Отметить все фото" onPress={() => setSelected(data.images.map(img => img.id))} /><ActionButton label="Снять выделение" onPress={() => setSelected([])} /></View>
              {[...data.images].sort((a, b) => { const ai = selected.indexOf(a.id), bi = selected.indexOf(b.id); return (ai < 0 ? 9999 : ai) - (bi < 0 ? 9999 : bi); }).map(img => {
                const index = selected.indexOf(img.id);
                return <View key={img.id} style={{ marginBottom: 16 }}>
                  <View style={styles.variant}>
                    <Pressable accessibilityRole="checkbox" accessibilityLabel={`Выбрать фото ${img.id}`} accessibilityState={{ checked: index >= 0 }} aria-checked={index >= 0} onPress={() => setSelected(ids => index >= 0 ? ids.filter(x => x !== img.id) : [...ids, img.id])} style={{ padding: 8 }}><Ionicons name={index >= 0 ? "checkbox" : "square-outline"} size={24} color={VIOLET} /></Pressable>
                    <Image source={{ uri: img.url }} style={styles.vImg} contentFit="contain" />
                    <TextInput value={names[img.id] ?? ""} onChangeText={t => setNames(n => ({ ...n, [img.id]: t }))} placeholder={index >= 0 ? `Вариант ${index + 1}` : "Название вида"} placeholderTextColor={c.tertiary} style={[styles.vInput, { color: c.label, backgroundColor: c.cell }]} />
                  </View>
                  {index >= 0 && <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <Switch accessibilityLabel={`Доступен ${names[img.id] || `Вариант ${index + 1}`}`} value={availability[img.id] !== false} onValueChange={value => setAvailability(a => ({ ...a, [img.id]: value }))} /><Text style={{ color: c.secondary }}>Доступен</Text>
                    {index > 0 && <ActionButton label="Выше" onPress={() => setSelected(ids => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} />}
                    {index < selected.length - 1 && <ActionButton label="Ниже" onPress={() => setSelected(ids => { const next = [...ids]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} />}
                  </View>}
                </View>;
              })}
            </>}
            <ActionButton label="Сохранить ассортимент" loading={busy === "variants"} onPress={saveVariants} />
          </Card>
          {busy === "photo" ? <ActivityIndicator color={VIOLET} /> : null}
        </>
      )}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Фото товара">
        <SheetOptions
          options={[
            { value: "camera", label: "Сфотографировать" },
            { value: "library", label: "Выбрать из галереи" },
          ]}
          value=""
          onSelect={upload}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: "88%", maxWidth: 488, aspectRatio: 1, borderRadius: 24, overflow: "hidden", backgroundColor: "#fff", alignSelf: "center", alignItems: "center", justifyContent: "center" },
  photo: { width: "96%", height: "96%", margin: "2%" },
  arrow: { position: "absolute", width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#f6f1ffed" },
  counter: { position: "absolute", bottom: 8, backgroundColor: "#f6f1ffed", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, color: "#5C398A", fontSize: 13 },
  brand: { flexDirection: "row", alignItems: "center", borderRadius: 17, paddingHorizontal: 14, paddingVertical: 10, marginTop: 5 },
  badge: { fontSize: 14, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, overflow: "hidden" },
  variant: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  vImg: { width: 56, height: 56, borderRadius: 10, backgroundColor: "#fff" },
  vInput: { flex: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
