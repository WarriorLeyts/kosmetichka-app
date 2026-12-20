import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FitText } from "@/components/FitText";
import { CategoryCMegaHomeLink } from "@/components/CategoryCMega";
import { Screen } from "@/components/Screen";
import { Card, ErrorState, Loading, SectionTitle, StatusPill } from "@/components/kit";
import { useLoad } from "@/useLoad";
import { get } from "@/api";
import { money, date, time } from "@/format";
import { useIOS } from "@/ios";
import { ManagerLine } from "@/components/ManagerLine";
import { Arrivals } from "@/components/Arrivals";
import { useBadges } from "@/store/badges";
import { useAuth } from "@/store/auth";
import { statusColors } from "@/orderStatus";
import { CustomerGrowthSummary } from "@/components/CustomerGrowthSummary";
import { DashboardPeriodControl, type DashboardPeriod } from "@/components/DashboardPeriod";
import { managerLine, type Dashboard } from "@/types";

/** Summary, acquisition and current order stages in one selected Moscow period. */
export default function Home() {
  const role = useAuth((s) => s.user?.role);
  if (!role) return null; // profile not loaded yet
  return <DashboardScreen />;
}

function DashboardScreen() {
  const admin = useAuth((s) => s.user?.role === "admin");
  const canBrowseCategoryC = useAuth((s) => s.user?.role === "admin" || s.user?.role === "manager");
  const [period, setPeriod] = useState<DashboardPeriod>("today");
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const setBadge = useBadges((s) => s.set);
  const { data, error, loading, reload } = useLoad(async () => {
    const d = await get<Dashboard>(`/api/team/dashboard?period=${period}`);
    // The global pending badge must not change when the summary's date interval changes.
    setBadge("orders", d.pendingOrdersCount);
    return d;
  }, [period], { refocus: true, live: true, poll: 60_000 });

  return (
    <Screen tab title="Сводка" onRefresh={reload}>
      <DashboardPeriodControl value={period} onChange={setPeriod} />
      {loading && !data ? <Loading kind="dashboard" /> : error && !data ? <ErrorState text={error} onRetry={reload} /> : data && data.period === period ? (
        <>
          <View style={styles.grid}>
            <Tile label="Заказов" value={String(data.summary.ordersCount)} />
            <Tile label="Выручка" value={money(data.summary.revenue)} />
            <Tile label="Средний чек" value={money(data.summary.averageOrder)} />
            <Tile label="Клиентов с заказами" value={String(data.summary.customers)} />
          </View>

          {canBrowseCategoryC ? <CategoryCMegaHomeLink config={data.categoryC} /> : null}

          {admin && data.acquisition ? <CustomerGrowthSummary data={data.acquisition} period={period} asOf={data.periodTo} /> : null}

          <SectionTitle>Статусы заказов</SectionTitle>
          <Text testID="dashboard-status-caption" style={{ color: c.secondary, fontSize: 12, marginBottom: 12, marginTop: -4 }}>
            В работе: {data.active.total} · Завершено: {data.summary.completed}
          </Text>
          <View style={styles.grid}>
            {[...data.active.byStatus.filter((s) => s.status !== "payment" || s.count > 0), {
              status: "exported", label: "В 1С", count: data.summary.completed,
            }, ...data.statusCounts.filter((s) => ["no_contact", "cancelled"].includes(s.status) && s.count > 0)].map((s) => {
              const col = statusColors(s.status, dark);
              return (
                <Card key={s.status} style={[styles.tile, { backgroundColor: col.bg }]} onPress={() => router.navigate({ pathname: "/orders", params: { status: s.status, all: "1", summaryPeriod: period } })}>
                  <Text style={[styles.tileValue, { color: col.fg }]}>{s.count}</Text>
                  <Text style={[styles.tileLabel, { color: col.fg }]}>{s.label}</Text>
                </Card>
              );
            })}
          </View>

          <Arrivals />

          <SectionTitle>Последние заказы</SectionTitle>
          {data.recentOrders.map((o) => (
            <Card key={o.id} onPress={() => router.push({ pathname: "/order/[id]", params: { id: String(o.id) } })}>
              <View style={styles.rowTop}>
                <Text style={[styles.orderNo, { color: c.label }]}>№ {o.id}</Text>
                <StatusPill status={o.status} label={o.statusLabel} />
              </View>
              <Text style={[styles.client, { color: c.label }]} numberOfLines={1}>
                {o.clientName}
              </Text>
              {managerLine(o.customer) ? <ManagerLine manager={o.customer.manager} inOneC={o.customer.oneCId !== undefined ? !!o.customer.oneCId : undefined} /> : null}
              <View style={styles.rowTop}>
                <Text style={{ color: c.secondary }}>
                  {date(o.createdAt)} {time(o.createdAt)} · {o.itemsCount} поз.
                </Text>
                <Text style={styles.sum}>{money(o.total)}</Text>
              </View>
            </Card>
          ))}
        </>
      ) : error ? <ErrorState text={error} onRetry={reload} /> : <Loading kind="dashboard" />}
    </Screen>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const c = useIOS();
  return (
    <Card style={styles.tile}>
      <FitText style={[styles.tileValue, { color: c.label }]}>
        {value}
      </FitText>
      <Text style={[styles.tileLabel, { color: c.secondary }]}>{label}</Text>
      {sub ? <Text style={styles.tileSub}>{sub}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  tile: { flexBasis: "47%", flexGrow: 1, marginBottom: 0, paddingVertical: 14 },
  tileValue: { fontSize: 24, fontWeight: "800" },
  tileLabel: { fontSize: 13.5, marginTop: 2, fontWeight: "500" },
  tileSub: { fontSize: 12.5, color: "#16A34A", fontWeight: "600", marginTop: 2 },
  rowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  orderNo: { fontSize: 17, fontWeight: "700" },
  client: { fontSize: 15.5, fontWeight: "500", marginVertical: 6 },
  sum: { color: "#e82c87", fontWeight: "700", fontSize: 16 },
});
