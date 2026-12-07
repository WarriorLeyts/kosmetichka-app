import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { categoryIcon } from "../CategoryDrawer";
import { useIOS } from "../../ios";
import { tap } from "../ui";
import type { Category } from "../../types";
import { useDesktop } from "../../useDesktop";
import { useCatalog } from "../../store/catalog";

/** Compact category tiles: three columns on phones, six across a wide desktop. */
export function HomeCategories({ categories, onOpen, title = "Категории товаров" }: { categories: Category[]; onOpen: (guid: string | null) => void; title?: string }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const desktop = useDesktop();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  return (
    <View testID="home-categories" style={[styles.wrap, desktop && styles.desktopWrap]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.h, { color: c.label }, narrow && { fontSize: 20 }]}>{title}</Text>
        <Pressable testID="home-all-categories" onPress={() => { tap(); useCatalog.getState().reset(); router.navigate("/catalog?categories=all"); }}
          accessibilityRole="link" accessibilityLabel="Все категории в каталоге"
          style={({ pressed }) => [styles.all, { backgroundColor: dark ? "#3C2551" : "#F3EAFB", opacity: pressed ? 0.7 : 1 }]}>
          <Text style={[styles.allText, { color: dark ? "#D7B8FF" : "#8B2BE0" }]}>Все</Text>
          <Ionicons name="arrow-up-outline" size={14} color={dark ? "#D7B8FF" : "#8B2BE0"} style={{ transform: [{ rotate: "45deg" }] }} />
        </Pressable>
      </View>
      <View testID="home-category-tiles" style={styles.grid}>
        {categories.map(cat => {
          const icon = categoryIcon(cat);
          return <View key={cat.guid} style={[styles.cell, desktop && { width: "16.666666%" }]}>
            <Pressable testID={`home-category-${cat.guid}`} onPress={() => { tap(); onOpen(cat.guid); }} accessibilityRole="button" accessibilityLabel={cat.name}
              style={({ pressed }) => [styles.card, { backgroundColor: c.cell, borderColor: dark ? "#523761" : "#EEE4F7", transform: [{ scale: pressed ? 0.98 : 1 }] }, narrow && { paddingHorizontal: 3 }]}>
              <View style={styles.pic}>
                <View style={[styles.halo, { backgroundColor: dark ? "#3C2551" : "#F3EAFB" }]} />
                {icon ? <Image source={icon} style={styles.img} contentFit="contain" /> : <Ionicons name="sparkles-outline" size={36} color={dark ? "#D7B8FF" : "#8B2BE0"} />}
              </View>
              <View style={styles.caption}>
                <Text style={[styles.name, { color: c.label }, narrow && { fontSize: 11 }]} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.9}>{cat.name}</Text>
              </View>
            </Pressable>
          </View>;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, marginTop: 8 },
  desktopWrap: { paddingHorizontal: 0, marginTop: 0 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12 },
  h: { fontSize: 22, fontWeight: "700", flexShrink: 1 },
  all: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 11, paddingVertical: 8, minHeight: 36, borderRadius: 18 },
  allText: { fontSize: 12, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  cell: { width: "33.333333%", padding: 4 },
  card: { borderRadius: 20, height: 154, paddingHorizontal: 7, paddingTop: 10, paddingBottom: 9, borderWidth: 1, alignItems: "center" },
  pic: { height: 78, width: "100%", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  halo: { position: "absolute", height: 68, width: 68, borderRadius: 34 },
  img: { height: 87, width: 87 },
  caption: { minHeight: 48, width: "100%", alignItems: "center", justifyContent: "center" },
  name: { fontSize: 12, lineHeight: 16, fontWeight: "600", textAlign: "center" },
});
