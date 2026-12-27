import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "@/components/Pressable";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useIOS } from "@/ios";
import { useState } from "react";
import { NewWholesalersSheet } from "./NewWholesalersSheet";
import type { DashboardPeriod } from "./DashboardPeriod";

export type CustomerGrowth = {
  paidCards: number; freeCards: number; newWholesale: number | null;
  wholesaleTrackingSince?: string | null; wholesaleHistoryPartial?: boolean;
};

/** Compact admin-only acquisition metrics supplied by the server. */
export function CustomerGrowthSummary({ data, period, asOf }: { data: CustomerGrowth; period: DashboardPeriod; asOf: string }) {
  // Background dashboard refreshes must not remount the open sheet or reset its expanded client.
  const [opened, setOpened] = useState<{ period: DashboardPeriod; asOf: string } | null>(null);
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const since = data.wholesaleTrackingSince ? new Date(data.wholesaleTrackingSince).toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }) : null;
  return <View testID="customer-growth-summary" style={{ marginTop: 12, marginBottom: 8 }}>
    <Text style={{ color: c.label, fontWeight: "700", fontSize: 17, marginBottom: 10 }}>Клиенты через сайт</Text>
    <View style={styles.grid}>
      <View style={[styles.tile, { backgroundColor: dark ? "#342043" : "#FFF7FC" }]}>
        <View style={styles.top}>
          <Text style={[styles.value, { color: dark ? "#FF8BC8" : "#C91A79" }]}>{data.paidCards}</Text>
          <Ionicons name="card-outline" size={19} color={dark ? "#F578B6" : "#D72787"} />
        </View>
        <Text style={[styles.label, { color: c.label }]}>Купили карту</Text>
        <Text style={[styles.note, { color: dark ? "#7CE6B3" : "#197346" }]}>Бесплатно: {data.freeCards}</Text>
      </View>
      <View style={[styles.tile, { padding: 0, backgroundColor: dark ? "#302044" : "#F6F0FF" }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Новые оптовики: ${data.newWholesale ?? "учёт не запущен"}. Открыть клиентов и заказы`}
          onPress={() => setOpened({ period, asOf })} style={{ padding: 14, flex: 1 }}>
        <View style={styles.top}>
          <Text style={[styles.value, { color: dark ? "#BC8BFF" : "#8040D9" }]}>{data.newWholesale ?? "—"}</Text>
        </View>
        <Text style={[styles.label, { color: c.label }]}>Новые оптовики</Text>
        <Text style={[styles.note, { color: c.secondary }]} numberOfLines={2}>
          {data.wholesaleHistoryPartial && since ? `Учёт с ${since}` : "Заказ выгружен в 1С"}
        </Text>
        </Pressable>
        <Pressable hitSlop={4} accessibilityRole="button" accessibilityLabel="Как считаются новые оптовики" style={{ position: "absolute", right: 6, top: 6, width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
          onPress={() => Alert.alert("Новые оптовики", `Учитываем клиентов, которым впервые назначили менеджера и у которых есть хотя бы один заказ «Опт» или «Крупный опт» в статусе «Выгружен в 1С». Каждого клиента считаем один раз.${since ? ` Точный учёт ведётся с ${since} МСК. История назначений до этой даты не сохранялась.` : " Учёт назначений ещё не запущен."}`)}>
          <Ionicons name="information-circle-outline" size={19} color={dark ? "#BA8BFF" : "#8641DD"} />
        </Pressable>
      </View>
    </View>
    {opened ? <NewWholesalersSheet period={opened.period} asOf={opened.asOf} onClose={() => setOpened(null)} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  grid: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, minWidth: 0, borderRadius: 22, padding: 14 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5 },
  value: { fontSize: 24, lineHeight: 29, fontWeight: "800" },
  label: { fontSize: 13.5, lineHeight: 18, fontWeight: "500", marginTop: 2 },
  note: { fontSize: 11.5, lineHeight: 16, marginTop: 4 },
});
