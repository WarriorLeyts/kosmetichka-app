import { useMemo, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { ProductImage as Image } from "@/components/ProductImage";
import { Ionicons } from "@expo/vector-icons";
import { router } from "@/router";
import { Screen } from "@/components/Screen";
import { ActionButton, Card, ErrorState, Loading, SearchField } from "@/components/kit";
import { CategoryCMegaBadge } from "@/components/CategoryCMega";
import { useIOS } from "@/ios";
import { useLoad } from "@/useLoad";
import { get, imageUrl } from "@/api";
import type { CategoryCConfig } from "@/types";
import { money } from "@/format";

type Item = { id: number; name: string; imageUrl: string | null; categoryCMega: string; stock: number; retailPrice: number | null; brand?: string | null; article?: string | null; barcodes?: string[] };
/** Internal MEGA December collection from 1C. */
export default function CategoryC() {
  const c = useIOS();
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(40);
  const { data, error, loading, reload } = useLoad(() => get<{ items: Item[]; total: number; config?: CategoryCConfig }>("/api/team/category-c"), []);
  const labels = data?.config?.selectedLabels ?? ["Декабрь"];
  const whole = data?.config?.sellEntireStock ?? true;
  const queryKey = query.trim().toLocaleLowerCase("ru");
  const index = useMemo(() => data?.items.map(p =>
    [p.name, p.brand, p.article, ...(p.barcodes ?? [])].filter(Boolean).join(" ").toLocaleLowerCase("ru")
  ) ?? [], [data]);
  const items = useMemo(() => (queryKey ? data?.items.filter((_, i) => index[i].includes(queryKey)) : data?.items) ?? [], [data, index, queryKey]);
  return <Screen title="Категория С" onRefresh={reload}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, marginBottom: 14 }}>
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.secondary }}>Магазин</Text>
      <Text style={{ fontSize: 12, fontWeight: "700", color: c.blurTint === "dark" ? "#B584FF" : "#7839B5", backgroundColor: "rgba(139,61,255,0.15)", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 }}>МЕГА</Text>
      {labels.map(label => <Text key={label} style={{ fontSize: 12, fontWeight: "700", color: c.blurTint === "dark" ? "#B584FF" : "#7839B5", backgroundColor: "rgba(139,61,255,0.15)", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 }}>{label}</Text>)}
    </View>
    <View style={{ flexDirection: "row", gap: 10, padding: 14, marginBottom: 16, borderRadius: 18,
      backgroundColor: c.blurTint === "dark" ? "#203C36" : "#E6F7EE" }}>
      <Ionicons name="checkmark-circle-outline" size={22} color={c.blurTint === "dark" ? "#83E5B0" : "#25844E"} />
      <View style={{ flex: 1 }}><Text style={{ color: c.blurTint === "dark" ? "#83E5B0" : "#25844E", fontWeight: "700", fontSize: 14 }}>{whole ? "Можно продавать весь остаток" : "Обычные правила остатка"}</Text>
        <Text style={{ fontSize: 12, lineHeight: 18, color: c.secondary, marginTop: 4 }}>Товары с отметками {labels.map(label => `«${label}»`).join(", ")} в поле «Категория С МЕГА» в 1С.</Text></View>
    </View>
    {data?.config?.visible === false ? <Text style={{ color: c.secondary, marginBottom: 12 }}>Раздел скрыт администратором.</Text> : null}
    <SearchField value={query} onChange={value => { setQuery(value); setVisibleCount(40); }} placeholder="Название, бренд или штрихкод" />
    {loading && !data ? <Loading kind="category" /> : error ? <ErrorState text={error} onRetry={reload} /> : <>
      <Text style={{ color: c.secondary, fontSize: 12, marginBottom: 12 }}>Найдено: {items.length}</Text>
      {items.slice(0, visibleCount).map(p => <Card key={p.id} onPress={() => router.push({ pathname: "/product/[id]", params: { id: String(p.id) } })}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ width: 78, height: 92, borderRadius: 13, backgroundColor: "#fff", overflow: "hidden" }}>
            <Image source={{ uri: imageUrl(p.imageUrl, 320) ?? undefined }} contentFit="contain" style={{ width: "100%", height: "100%" }} />
          </View>
          <View style={{ flex: 1 }}><Text numberOfLines={3} style={{ color: c.label, fontWeight: "600", fontSize: 14, lineHeight: 20 }}>{p.name}</Text>
            <CategoryCMegaBadge value={p.categoryCMega} />
            <Text style={{ color: c.blurTint === "dark" ? "#83E5B0" : "#25844E", fontSize: 12.5, fontWeight: "600", marginTop: 4 }}>Доступно к заказу: {p.stock} шт.</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 9 }}>
              <Text style={{ color: c.secondary, fontSize: 11 }}>Розница · <Text style={{ color: c.label, fontWeight: "700", fontSize: 13 }}>{p.retailPrice == null ? "Цена не установлена" : money(p.retailPrice)}</Text></Text>
              <Pressable onPress={() => router.push({ pathname: "/product/[id]", params: { id: String(p.id) } })} accessibilityRole="button" accessibilityLabel={`Открыть товар: ${p.name}`}><Ionicons name="chevron-forward" size={18} color="#B584FF" /></Pressable>
            </View>
          </View>
        </View>
      </Card>)}
      {items.length > visibleCount ? <ActionButton label={`Показать ещё · ${items.length - visibleCount}`} onPress={() => setVisibleCount(n => n + 40)} /> : null}
    </>}
  </Screen>;
}
