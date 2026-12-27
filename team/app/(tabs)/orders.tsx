import { samePayload } from "@/samePayload";
import { useEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { Alert, StyleSheet, Text, View } from "react-native";
import { router } from "@/router";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ListScreen } from "@/components/ListScreen";
import { ActionButton, Card, Empty, ErrorState, Loading, SearchField, StatusPill, VIOLET } from "@/components/kit";
import { Sheet, SheetOptions } from "@/components/iosui/Sheet";
import { useTabBarSpace } from "@/components/TabBar";
import { useDesktop } from "@/useDesktop";
import { usePaged } from "@/usePaged";
import { get, post } from "@/api";
import { date, money, time } from "@/format";
import { useIOS } from "@/ios";
import { ManagerLine } from "@/components/ManagerLine";
import { StatusTiles } from "@/components/OrdersSummary";
import { STATUS_LABELS } from "@/orderStatus";
import { clientName, managerLine, type OrderListItem, type OrdersPage } from "@/types";
import { useChatSeen } from "@/store/chatSeen";
import { OrderCustomerPreview } from "@/components/OrderCustomerPreview";
import { useAuth } from "@/store/auth";
import { OrderDateFilter } from "@/components/OrderDateFilter";
import type { Period } from "@/components/PeriodFilter";
import { OrderTypeFilter, type OrderCustomerType } from "@/components/OrderTypeFilter";

/** «Изменить статус» for several orders at once (as the site's orders list); the site skips orders the change doesn't fit */
/** «Выгружен в 1С» is not here: it is set only by the real export (Ещё → Выгрузка в 1С), otherwise the
 * orders would leave the export queue without ever reaching 1C. */
const BULK_STATUSES = ["assembly", "consultation", "payment", "cancelled"] as const;

/** Заказы: working day (19:00 → 18:59 like the site) or all dates, status chips, customer search. */
export default function Orders() {
  const c = useIOS();
  const params = useLocalSearchParams<{ status?: string; all?: string; customer?: string; summaryPeriod?: string }>();
  const [status, setStatus] = useState(params.status ?? "");
  // "YYYY-MM-DD" — that working day, "" — all dates, null — the current working day
  const [day, setDay] = useState<string | null>(params.all === "1" ? "" : null);
  const [period, setPeriod] = useState<Period | null>(null);
  const [summaryPeriod, setSummaryPeriod] = useState(params.summaryPeriod ?? "");
  const [q, setQ] = useState("");
  const isAdmin = useAuth((s) => s.user?.role === "admin");
  const [chosenType, setChosenType] = useState<OrderCustomerType>("");
  const customerType = isAdmin ? chosenType : "";
  const [metaSnapshot, setMeta] = useState<{ key: string; data: OrdersPage } | null>(null);
  // several orders at once: «Выбрать» → tick orders → «Изменить статус»
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [bulkSheet, setBulkSheet] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const tabSpace = useTabBarSpace();
  const seen = useChatSeen();
  const desktop = useDesktop();
  useEffect(() => {
    if (params.status !== undefined) setStatus(params.status);
    if (params.all !== undefined) { setDay(params.all === "1" ? "" : null); setPeriod(null); }
    setSummaryPeriod(params.summaryPeriod ?? "");
    if (params.customer !== undefined) setQ(params.customer);
  }, [params.status, params.all, params.customer, params.summaryPeriod]);

  // the counters only from the answer for the current filters (a slower old one must not overwrite them)
  const filterKey = JSON.stringify([status, day, period?.from, period?.to, q, customerType, summaryPeriod]);
  const meta = metaSnapshot?.key === filterKey ? metaSnapshot.data : null;
  const latest = useRef(filterKey);
  latest.current = filterKey;
  useEffect(() => { setSelecting(false); setPicked(new Set()); }, [filterKey]);
  const list = usePaged<OrderListItem>(
    async (offset) => {
      const mine = filterKey;
      const p = new URLSearchParams({ page: String(Math.floor(offset / 50) + 1) });
      if (summaryPeriod) p.set("summaryPeriod", summaryPeriod);
      if (period) { p.set("dateFrom", period.from); p.set("dateTo", period.to); }
      else if (day !== null) p.set("date", day);
      if (status) p.set("status", status);
      if (q.trim()) p.set("customer", q.trim());
      if (customerType) p.set("customerType", customerType);
      const r = await get<OrdersPage>(`/api/team/orders?${p}`);
      if (latest.current === mine) setMeta(prev => prev?.key === mine && samePayload(prev.data, r) ? prev : { key: mine, data: r });
      return { items: r.orders, hasMore: r.page < r.totalPages };
    },
    [status, day, period?.from, period?.to, q, customerType, summaryPeriod],
    { poll: 30_000, live: true, search: q } // new orders and statuses appear by themselves (at once with live hints)
  );

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const applyBulk = (to: string) => {
    setBulkSheet(false);
    const n = picked.size;
    Alert.alert("Изменить статус?", `${n} заказ(ов) → «${STATUS_LABELS[to] ?? to}». Заказы, которым этот статус не подходит, останутся как были.`, [
      { text: "Отмена", style: "cancel" },
      {
        text: "Изменить",
        onPress: async () => {
          if (bulkBusy) return;
          setBulkBusy(true);
          try {
            const r = await post<{ updated?: number[]; skipped?: number[] }>("/api/admin/orders/bulk-status", { orderIds: [...picked], toStatus: to });
            const done = r.updated?.length ?? 0;
            const skipped = r.skipped?.length ?? 0;
            Alert.alert("Готово", `Изменено: ${done}${skipped ? `, пропущено: ${skipped}` : ""}`);
            stopSelecting();
            list.reload();
          } catch (e) {
            Alert.alert("Не изменено", e instanceof Error ? e.message : "");
          } finally {
            setBulkBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
    <ListScreen
      loadingKind="orders"
      tab
      title="Заказы"
      right={
        <Pressable onPress={selecting ? stopSelecting : () => setSelecting(true)} hitSlop={8} accessibilityRole="button" style={[styles.selectBtn, !desktop && styles.selectIcon]}>
          {desktop ? (
            <Text style={{ color: VIOLET, fontWeight: "700", fontSize: 15 }}>{selecting ? "Готово" : "Выбрать"}</Text>
          ) : (
            // phone: the header has the logo in the middle — an icon fits beside it
            <Ionicons name={selecting ? "close" : "checkmark-done-outline"} size={22} color={VIOLET} accessibilityLabel={selecting ? "Готово" : "Выбрать заказы"} />
          )}
        </Pressable>
      }
      data={meta ? list.items : []}
      keyOf={(o) => String(o.id)}
      onRefresh={list.reload}
      onEnd={list.more}
      loadingMore={list.loadingMore}
      header={
        <>
          <SearchField value={q} onChange={setQ} placeholder="Клиент: имя, компания, телефон, ИНН" />
          {isAdmin ? <OrderTypeFilter value={customerType} onChange={(v) => { setChosenType(v); stopSelecting(); }} /> : null}
          {summaryPeriod ? <Pressable accessibilityRole="button" accessibilityLabel="Изменить период из сводки" onPress={() => setSummaryPeriod("")} style={{ padding: 14, borderRadius: 16, backgroundColor: c.cell, marginBottom: 10 }}>
            <Text style={{ color: c.label, fontWeight: "600" }}>Из сводки · {({ today: "Сегодня", "7d": "7 дней", "30d": "30 дней", all: "Всё время" } as Record<string, string>)[summaryPeriod]}</Text>
            <Text style={{ color: VIOLET, fontSize: 12, marginTop: 4 }}>Изменить период</Text>
          </Pressable> : <OrderDateFilter day={day} period={period} today={metaSnapshot?.data.filters.businessToday} onChange={(nextDay, nextPeriod) => { setDay(nextDay); setPeriod(nextPeriod); stopSelecting(); }} />}
          <StatusTiles pending={!meta && !list.error} counts={meta?.counts} status={status} onChange={setStatus} desktop={desktop} />
          {meta ? <Text style={[styles.total, { color: c.secondary }]}>Найдено: {meta.totalCount}</Text> : null}
        </>
      }
      empty={list.loading || (!meta && !list.error) ? <Loading kind="orders" columns={desktop ? 2 : 1} /> : list.error ? <ErrorState text={list.error} onRetry={list.reload} /> : <Empty icon="document-text-outline" text="Заказов нет" />}
      renderItem={({ item: o }) => (
        <Card
          onPress={() => (selecting ? toggle(o.id) : router.push({ pathname: "/order/[id]", params: { id: String(o.id) } }))}
          style={selecting && picked.has(o.id) ? { borderWidth: 2, borderColor: VIOLET } : undefined}
        >
          <View style={styles.row}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {selecting ? <Ionicons name={picked.has(o.id) ? "checkmark-circle" : "ellipse-outline"} size={24} color={picked.has(o.id) ? VIOLET : c.secondary} /> : null}
              <Text style={[styles.no, { color: c.label }]}>№ {o.id}</Text>
            </View>
            <StatusPill status={o.status} label={o.statusLabel} />
          </View>
          <Text style={[styles.client, { color: c.label }]} numberOfLines={1}>
            {clientName(o.customer)}
          </Text>
          {managerLine(o.customer) ? <ManagerLine manager={o.customer.manager} inOneC={o.customer.oneCId !== undefined ? !!o.customer.oneCId : undefined} /> : null}
          <View style={styles.row}>
            <Text style={{ color: c.secondary, flexShrink: 1 }}>
              {date(o.createdAt)} {time(o.createdAt)} · {o.itemsCount} поз.
              {o.checkedCount ? ` · проверено ${o.checkedCount}` : ""}
            </Text>
            <Text style={styles.sum}>{money(o.total)}</Text>
          </View>
          <OrderCustomerPreview order={o} seen={seen} />
          {o.hasIssues ? (
            <View style={styles.issue}>
              <Ionicons name="warning" size={14} color="#B45309" />
              <Text style={styles.issueText}>Есть проблемы при сборке</Text>
            </View>
          ) : null}
          {o.status === "consultation" && o.customerConfirmed && !o.awaitingConfirmation ? (
            <View style={[styles.issue, styles.ok]}>
              <Ionicons name="checkmark-circle" size={14} color="#15803D" />
              <Text style={[styles.issueText, { color: "#15803D" }]}>Клиент подтвердил заказ</Text>
            </View>
          ) : o.awaitingConfirmation || o.status === "consultation" ? (
            <View style={styles.issue}>
              <Ionicons name="time-outline" size={14} color="#B45309" />
              <Text style={styles.issueText}>Ждём подтверждения клиента</Text>
            </View>
          ) : null}
        </Card>
      )}
    />
      {selecting ? (
        <View style={[styles.bulkBar, { bottom: tabSpace - 4, backgroundColor: c.cell }]}>
          <Text style={{ color: c.label, fontWeight: "700", fontSize: 15 }}>Выбрано: {picked.size}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <ActionButton label="Все на экране" kind="soft" onPress={() => setPicked(new Set(list.items.map((o) => o.id)))} />
            <ActionButton label="Изменить статус" kind="primary" loading={bulkBusy} onPress={() => (picked.size ? setBulkSheet(true) : Alert.alert("Выберите заказы"))} />
          </View>
        </View>
      ) : null}
      <Sheet open={bulkSheet} onClose={() => setBulkSheet(false)} title={`Новый статус · ${picked.size} заказ(ов)`}>
        <SheetOptions options={BULK_STATUSES.map((v) => ({ value: v as string, label: STATUS_LABELS[v] ?? v }))} value="" onSelect={applyBulk} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  selectBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(139,61,255,0.1)" },
  selectIcon: { width: 40, height: 40, paddingHorizontal: 0, paddingVertical: 0, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  bulkBar: { position: "absolute", left: 16, right: 16, alignSelf: "center", maxWidth: 760, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, padding: 12, borderRadius: 20, boxShadow: "0 8px 30px rgba(31,41,55,0.18)" },
  total: { fontSize: 13, marginBottom: 8, marginLeft: 4 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  no: { fontSize: 17, fontWeight: "700" },
  client: { fontSize: 15.5, fontWeight: "500", marginVertical: 6 },
  sum: { color: "#e82c87", fontWeight: "700", fontSize: 16, flexShrink: 0 },
  issue: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, alignSelf: "flex-start", backgroundColor: "#FFF4E5", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  ok: { backgroundColor: "#E7F6EC" },
  issueText: { color: "#B45309", fontSize: 12.5, fontWeight: "600" },
});
