import { Skeleton } from "@/components/Skeleton";
import { useEffect, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { FlatList, Modal, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "@/router";
import { get } from "@/api";
import { useIOS } from "@/ios";
import { money, plural } from "@/format";
import { StatusPill } from "./kit";
import type { DashboardPeriod } from "./DashboardPeriod";

type Client = { id: number; name: string | null; companyName: string | null; phone: string | null; manager: string | null;
  managerAcquiredAt: string; qualifiedAt: string; ordersCount: number; ordersTotal: number };
type Cohort = { periodFrom: string | null; periodTo: string; trackingSince: string | null; totalCustomers: number | null;
  totalOrders: number; totalAmount: number; page: number; hasMore: boolean; customers: Client[] };
type Orders = { page: number; hasMore: boolean; orders: { id: number; total: number; status: string; statusLabel: string; createdAt: string; itemsCount: number }[] };
const stamp = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow", day: "numeric", month: "long" });
const name = (c: Client) => c.companyName || c.name || c.phone || `Клиент №${c.id}`;
const message = (e: unknown) => e instanceof Error ? e.message : "Не удалось загрузить данные";

/** The admin metric opens a sheet; one customer's orders expand in place. */
export function NewWholesalersSheet({ period, asOf, onClose }: { period: DashboardPeriod; asOf: string; onClose: () => void }) {
  const c = useIOS(), dark = c.blurTint === "dark", insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [data, setData] = useState<Cohort | null>(null);
  const [page, setPage] = useState(1), [revision, retry] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const query = `period=${period}&asOf=${encodeURIComponent(asOf)}`;
  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    get<Cohort>(`/api/team/dashboard/new-wholesalers?${query}&page=${page}`).then(result => {
      if (!alive) return;
      setData(previous => ({ ...result, customers: page === 1 ? result.customers : [...(previous?.customers ?? []).filter(x => !result.customers.some(y => x.id === y.id)), ...result.customers] }));
      if (page === 1) setExpanded(result.customers[0]?.id ?? null);
    }).catch(e => { if (alive) setError(message(e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [query, page, revision]);
  const navigate = (kind: "customer" | "order", id: number) => {
    onClose();
    router.push({ pathname: kind === "customer" ? "/customer/[id]" : "/order/[id]", params: { id: String(id) } });
  };
  const accent = dark ? "#CEACFF" : "#8840DF", soft = dark ? "#38234D" : "#F5EEFF";
  const border = dark ? "#533969" : "#EDE5F5";
  return <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={[styles.overlay, width >= 700 && { justifyContent: "center", padding: 24 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Закрыть список клиентов" />
      <View accessibilityViewIsModal testID="new-wholesalers-sheet" style={[styles.sheet, { height: Math.max(240, height - Math.max(insets.top, 24) - 24), maxHeight: width >= 700 ? 820 : height * 0.9, backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 14) }, width >= 700 && { maxWidth: 640, borderRadius: 26 }]}>
        <View style={[styles.grabber, { backgroundColor: border }]} />
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, { color: c.label }]}>Новые оптовики</Text>
          {data?.totalCustomers != null ? <View style={[styles.count, { backgroundColor: soft }]}><Text style={{ color: accent, fontSize: 15, fontWeight: "700" }}>{data.totalCustomers}</Text></View> : null}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Закрыть" style={[styles.close, { backgroundColor: soft }]}><Ionicons name="close" size={21} color={accent} /></Pressable>
        </View>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
          <View style={[styles.period, { backgroundColor: soft }]}>
            <Ionicons name="calendar-outline" size={15} color={accent} />
            <Text style={{ color: accent, fontSize: 12, flexShrink: 1 }}>{data ? data.periodFrom ? day(data.periodFrom) === day(data.periodTo) ? day(data.periodTo) : `${day(data.periodFrom)} – ${day(data.periodTo)}` : `Всё время · по ${day(data.periodTo)}` : ({ today: "Сегодня", "7d": "7 дней", "30d": "30 дней", all: "Всё время" }[period])}</Text>
          </View>
          {data ? <View style={styles.summary}>
            <Text style={{ color: c.secondary, fontSize: 12, flexShrink: 1 }}>{data.totalCustomers ?? "—"} {plural(data.totalCustomers ?? 0, "клиент", "клиента", "клиентов")} · {data.totalOrders} {plural(data.totalOrders, "заказ", "заказа", "заказов")}</Text>
            <Text style={{ color: c.label, fontSize: 13, fontWeight: "700" }}>{money(data.totalAmount)}</Text>
          </View> : null}
        </View>
        <FlatList windowSize={7} maxToRenderPerBatch={6} data={data?.customers ?? []} keyExtractor={item => String(item.id)} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 10 }}
          style={{ flex: 1 }} keyboardShouldPersistTaps="handled" initialNumToRender={10}
          ListEmptyComponent={loading ? <Skeleton kind="customers" columns={1} /> : error ? null : <Text style={[styles.state, { color: c.secondary }]}>{data?.totalCustomers === null ? "Учёт назначений ещё не запущен" : "Новых оптовиков за этот период пока нет"}</Text>}
          ListFooterComponent={<View style={{ gap: 8, paddingVertical: 8 }}>
            {error ? <View accessibilityRole="alert"><Text style={{ color: c.secondary, textAlign: "center" }}>{error}</Text><SmallButton label="Повторить" onPress={() => retry(n => n + 1)} /></View> : loading && data ? <Skeleton kind="customers" columns={1} more /> : data?.hasMore ? <SmallButton label="Ещё клиенты" onPress={() => setPage(n => n + 1)} /> : null}
          </View>}
          renderItem={({ item }) => {
            const open = expanded === item.id;
            return <View style={[styles.client, { backgroundColor: open ? soft : c.cell, borderColor: border }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Заказы клиента: ${name(item)}`} onPress={() => setExpanded(open ? null : item.id)} style={{ gap: 10 }}>
                <View style={styles.row}>
                  <View style={[styles.avatar, { backgroundColor: open ? c.cell : soft }]}><Text style={{ color: accent, fontSize: 16, fontWeight: "700" }}>{name(item).slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text style={{ color: c.label, fontWeight: "700", fontSize: 15 }}>{name(item)}</Text>
                    {item.companyName && item.name ? <Text style={{ color: c.secondary, fontSize: 12 }}>{item.name}</Text> : item.phone ? <Text style={{ color: c.secondary, fontSize: 12 }}>{item.phone}</Text> : null}</View>
                  <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={accent} />
                </View>
                <View style={{ gap: 4 }}>
                  <View style={[styles.row, { alignItems: "flex-start", gap: 5 }]}><Ionicons name="person-outline" size={13} color={c.secondary} /><Text style={{ color: c.secondary, fontSize: 12, flex: 1 }}>{item.manager || "Менеджер не назначен"}</Text></View>
                  <Text style={{ color: c.secondary, fontSize: 11 }}>Назначен {stamp(item.managerAcquiredAt)} МСК</Text>
                </View>
                <View style={[styles.summary, { paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                  <Text style={{ color: c.secondary, fontSize: 12 }}>{item.ordersCount} {plural(item.ordersCount, "заказ", "заказа", "заказов")}</Text>
                  <Text style={{ color: c.label, fontSize: 15, fontWeight: "700" }}>{money(item.ordersTotal)}</Text>
                </View>
              </Pressable>
              {open ? <><CustomerOrders customerId={item.id} query={query} onOrder={id => navigate("order", id)} />
                <View style={{ alignItems: "flex-end" }}><SmallButton label="Карточка клиента" onPress={() => navigate("customer", item.id)} /></View></> : null}
            </View>;
          }} />
      </View>
    </View>
  </Modal>;
}

function CustomerOrders({ customerId, query, onOrder }: { customerId: number; query: string; onOrder: (id: number) => void }) {
  const c = useIOS();
  const [data, setData] = useState<Orders | null>(null), [page, setPage] = useState(1), [revision, retry] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    get<Orders>(`/api/team/dashboard/new-wholesalers?${query}&customerId=${customerId}&page=${page}`).then(result => {
      if (alive) setData(previous => ({ ...result, orders: page === 1 ? result.orders : [...(previous?.orders ?? []).filter(x => !result.orders.some(y => x.id === y.id)), ...result.orders] }));
    }).catch(e => { if (alive) setError(message(e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [customerId, query, page, revision]);
  return <View style={{ gap: 8, marginTop: 12 }}>
    {data?.orders.map(o => <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`Открыть заказ №${o.id}`} onPress={() => onOrder(o.id)} style={[styles.order, { backgroundColor: c.cell, borderColor: c.separator }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}><Text style={{ color: c.label, fontSize: 13, fontWeight: "700" }}>Заказ №{o.id}</Text><Text style={{ color: c.secondary, fontSize: 11 }}>{stamp(o.createdAt)} МСК</Text></View>
      <View style={{ alignItems: "flex-end", gap: 6 }}><Text style={{ color: c.label, fontSize: 15, fontWeight: "700" }}>{money(o.total)}</Text><StatusPill status={o.status} label={o.statusLabel} /></View>
    </Pressable>)}
    {error ? <View accessibilityRole="alert"><Text style={{ color: c.secondary, textAlign: "center" }}>{error}</Text><SmallButton label="Повторить загрузку заказов" onPress={() => retry(n => n + 1)} /></View> : loading ? <Skeleton kind="orders" columns={1} /> : data?.hasMore ? <SmallButton label="Ещё заказы" onPress={() => setPage(n => n + 1)} /> : !data?.orders.length ? <Text style={{ color: c.secondary, fontSize: 12 }}>Нет заказов за выбранный период</Text> : null}
  </View>;
}
function SmallButton({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useIOS(), dark = c.blurTint === "dark";
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.small, { backgroundColor: dark ? "#38234D" : "#F5EEFF" }]}><Text style={{ color: dark ? "#CEACFF" : "#8840DF", fontSize: 12, fontWeight: "600", textAlign: "center" }}>{label}</Text></Pressable>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end", backgroundColor: "rgba(20,8,36,0.42)" },
  sheet: { width: "100%", borderTopLeftRadius: 27, borderTopRightRadius: 27, overflow: "hidden", paddingTop: 10 },
  grabber: { width: 36, height: 4, borderRadius: 3, alignSelf: "center", marginBottom: 9 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 9 },
  title: { fontSize: 23, fontWeight: "800", flexShrink: 1 },
  count: { minWidth: 28, padding: 5, borderRadius: 12, alignItems: "center" },
  close: { marginLeft: "auto", width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  period: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 14 },
  summary: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  client: { borderWidth: 1, borderRadius: 20, padding: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 35, height: 35, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  order: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14 },
  small: { minHeight: 44, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  state: { paddingVertical: 30, paddingHorizontal: 20, textAlign: "center", fontSize: 14 },
});
