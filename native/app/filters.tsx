import { usePromoPrices } from "@/useCampaign";
import { CatalogSort } from "@/components/CatalogSort";
import { useAnimatedValue } from "@/useAnimatedValue";
import { useReduceMotion } from "@/useReduceMotion";
import { useEffect, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ScrollView, StyleSheet, Animated, Text, TextInput, View } from "react-native";
import { router } from "@/router";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, themed } from "@/theme";
import { catalogStoreByName, type Quick, type Sort } from "@/store/catalog";
import { FilterActions } from "@/components/FilterActions";
import { tap } from "@/components/ui";
import { CategoryDrawer } from "@/components/CategoryDrawer";


function FilterToggle({ label, value, change, first }: {
  label: string; value: boolean; change: (next: boolean) => void; first?: boolean;
}) {
  const progress = useAnimatedValue(value ? 1 : 0);
  const reduce = useReduceMotion();
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: value ? 1 : 0, duration: reduce ? 0 : 220, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [value, reduce, progress]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }}
      onPress={() => { tap(); change(!value); }} style={[styles.row, !first && styles.sep]}>
      <Text style={styles.rowText}>{label}</Text>
      <View style={{ width: 53, height: 28, padding: 3, borderRadius: 14, backgroundColor: colors.border }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 14, backgroundColor: "#8628fa", opacity: progress }]} />
        <Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff",
          boxShadow: "0 1px 5px rgba(52,35,79,0.2)", transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 25] }) }] }} />
      </View>
    </Pressable>
  );
}

export default function Filters() {
  const insets = useSafeAreaInsets();
  // ?store=pick: the filters of «Добавить товар», not of the «Каталог» tab
  const { store } = useLocalSearchParams<{ store?: string }>();
  const s = catalogStoreByName(store)();
  // names and order from the admin panel; a hidden one stays here while it is switched on
  const showPromo = usePromoPrices();
  const QUICK = s.quickFilters.filter(q => (showPromo || q.key !== "promo") && (q.visible || s.quick.includes(q.key)));
  const [sort, setSort] = useState<Sort>(s.sort);
  const [onlyStock, setOnlyStock] = useState(s.onlyStock);
  const [quick, setQuick] = useState<Quick[]>(s.quick);
  const [catOpen, setCatOpen] = useState(false);
  const [category, setCategory] = useState<string | null>(s.categoryGuid);
  const [from, setFrom] = useState(s.priceMin !== null ? String(s.priceMin) : "");
  const [to, setTo] = useState(s.priceMax !== null ? String(s.priceMax) : "");

  const apply = () => {
    // «от» bigger than «до» — the customer swapped them
    let min = from ? Number(from) : null;
    let max = to ? Number(to) : null;
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    // brands are chosen with «Бренд» in the catalogue, not here
    s.set({ sort, onlyStock, quick: showPromo ? quick : quick.filter(key => key !== "promo"), categoryGuid: category, priceMin: min || null, priceMax: max || null });
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.h}>Категория</Text>
        <View style={styles.box}>
          <Pressable onPress={() => { tap(); setCatOpen(true); }} style={styles.row}>
            <Text style={styles.rowText} numberOfLines={1}>
              {s.categories.find((c) => c.guid === category)?.name ?? "Все товары"}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        </View>

        <Text style={styles.h}>Цена, ₽</Text>
        <View style={styles.priceRow}>
          <TextInput
            value={from}
            onChangeText={(t) => setFrom(t.replace(/\D/g, "").slice(0, 7))}
            placeholder="от"
            placeholderTextColor={colors.faint}
            keyboardType="number-pad"
            returnKeyType="done"
            accessibilityLabel="Цена от"
            style={styles.price}
          />
          <TextInput
            value={to}
            onChangeText={(t) => setTo(t.replace(/\D/g, "").slice(0, 7))}
            placeholder="до"
            placeholderTextColor={colors.faint}
            keyboardType="number-pad"
            returnKeyType="done"
            accessibilityLabel="Цена до"
            style={styles.price}
          />
        </View>

        <Text style={styles.h}>Показывать</Text>
        <View style={styles.box}>
          <FilterToggle first label="Только в наличии" value={onlyStock} change={setOnlyStock} />
          {QUICK.map(q => (
            <FilterToggle key={q.key} label={q.label} value={quick.includes(q.key)}
              change={on => setQuick(prev => on
                ? [...prev.filter(key => !(key === "new" && q.key === "back") && !(key === "back" && q.key === "new")), q.key]
                : prev.filter(key => key !== q.key))} />
          ))}
        </View>
        <CatalogSort summary value={sort} onChange={setSort} />
      </ScrollView>

      <CategoryDrawer
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categories={s.categories}
        selected={category}
        onSelect={setCategory}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <FilterActions apply={apply} reset={() => {
          setSort("popularity");
          setOnlyStock(false);
          setQuick([]);
          setCategory(null);
          setFrom("");
          setTo("");
        }} />
      </View>
    </View>
  );
}

const styles = themed(() => ({
  h: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 18, marginBottom: 8, marginLeft: 4 },
  box: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  row: { minHeight: 52, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sep: { borderTopWidth: 1, borderTopColor: colors.soft },
  rowText: { fontSize: 15, color: colors.text, fontWeight: "400", flex: 1, marginRight: 8 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  price: {
    flex: 1, flexBasis: 0, minWidth: 0, height: 52, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, fontSize: 17, fontWeight: "600", color: colors.text,
  },
  dash: { fontSize: 17, color: colors.muted },
  search: {
    height: 46, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, fontSize: 17, marginBottom: 10, color: colors.text,
  },
  footer: {
    position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 10, padding: 16,
    backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border,
  },
}));
