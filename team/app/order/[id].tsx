import { Skeleton } from "@/components/Skeleton";
import { PerfumeBundleEditor } from "@/components/PerfumeBundleEditor";
import { OrderAngiopharmAccess } from "@/components/OrderAngiopharmAccess";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "@/router";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { CategoryCMegaBadge } from "@/components/CategoryCMega";
import { Screen } from "@/components/Screen";
import { ActionButton, Card, Chips, ErrorState, KV, Loading, SectionTitle, StatusPill, VIOLET } from "@/components/kit";
import { ChatPanel, type ChatMsg } from "@/components/chat/ChatPanel";
import { orderReplies } from "@/orderReplies";
import { PhoneKV } from "@/components/PhoneKV";
import { ProductRequestContext, type ProductRequest, type ProductReply } from "@/components/chat/MessageBody";
import { openUrl } from "@/components/chat/MessageBody";
import { ProductPicker, type Picked } from "@/components/ProductPicker";
import { Sheet, SheetOptions } from "@/components/iosui/Sheet";
import { useLoad } from "@/useLoad";
import { get, imageUrl, post, put } from "@/api";
import { date, money, time } from "@/format";
import { useIOS } from "@/ios";
import { CHECK_LABELS, STATUS_ACTIONS, STATUS_LABELS } from "@/orderStatus";
import { useAuth } from "@/store/auth";
import { useChatSeen, useUnread } from "@/store/chatSeen";
import type { CustomerMsg, OrderDetail, OrderItem } from "@/types";
import { ChangePill, RemovedItems } from "@/components/OrderChanges";
import { StockLine } from "@/components/StockLine";
import { useDesktop } from "@/useDesktop";
import { priceOf } from "@/products";
import { openInvoicePdf, shareInvoice } from "@/invoiceShare";
import { barcodeList } from "@/barcodes";
import { AssemblyCardPurchase } from "@/components/AssemblyCardPurchase";

type Tab = "items" | "customer" | "history";
const PROBLEM_LABELS: Record<string, string> = {
  out_of_stock: "Нет в наличии",
  expired: "Истёк срок годности",
  bad_condition: "Плохой вид",
  insufficient_qty: "Не хватает",
};

type Draft = { giftBundleId?: string | null; giftRole?: "paid" | "gift" | null; id?: number; productId: number; productName: string; barcode?: string | null; quantity: number; price: number; variantName: string | null; variantImageUrl: string | null; imageUrl?: string | null; removed?: boolean; stock?: number | null; stockByWarehouse?: { name: string; qty: number }[] };

/** Order card for managers (the manager collects the order himself): client, status buttons, items (with checks and photos), editing during «Сборка», chat with the customer, history. */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Number(id);
  const [bundleGroup, setBundleGroup] = useState<string | null>(null);
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const me = useAuth((s) => s.user);
  // «Менеджер 1С»: an admin gives the customer to one of the 1С groups (the counterparty goes to its folder in 1С)
  const [groupSheet, setGroupSheet] = useState(false);
  const [groups, setGroups] = useState<string[] | null>(null);
  const [groupBusy, setGroupBusy] = useState(false);
  const desktop = useDesktop();
  const [tab, setTab] = useState<Tab>("items");
  const [busy, setBusy] = useState("");
  // status / picker / items changes: one request at a time (a state flag is too late for two quick taps)
  const running = useRef(false);
  const [edit, setEdit] = useState<Draft[] | null>(null);
  const [catalog, setCatalog] = useState<null | "order" | "customer">(null);
  // status, items, customer's changes refresh every 15 s while the order is open (not while editing it)
  const { data, error, loading, reload, setData } = useLoad(() => get<OrderDetail>(`/api/team/orders/${orderId}`), [orderId], { refocus: true, poll: 15_000, paused: edit !== null, live: (id) => id === orderId });

  const o = data?.order;
  // «Чат с клиентом» shows a dot until the customer's newest message has been seen on this device
  const chatUnread = useUnread(orderId, o);
  const markSeen = useChatSeen((s) => s.markSeen);
  const lastCustomerMsg = o?.lastCustomerMessageId ?? null;
  useEffect(() => {
    if (tab === "customer" && lastCustomerMsg) markSeen(orderId, lastCustomerMsg);
  }, [tab, lastCustomerMsg, orderId, markSeen]);

  const openGroups = async () => {
    setGroupSheet(true);
    if (!groups) {
      try {
        setGroups((await get<{ groups: string[] }>("/api/team/onec-groups")).groups);
      } catch (e) {
        setGroupSheet(false);
        Alert.alert("Не получилось", e instanceof Error ? e.message : "");
      }
    }
  };
  const chooseGroup = (group: string) => {
    setGroupSheet(false);
    const cust = o?.customer;
    if (!cust) return;
    const title = `Передать клиента «${group}»?`;
    const message = cust.oneCId
      ? `В 1С контрагент будет проверен и перенесён в папку «${group}», если это необходимо.`
      : `Проверим существующего контрагента в 1С и привяжем клиента к папке «${group}». Если совпадений нет, создадим контрагента с договором.`;
    const save = async () => {
      if (groupBusy) return;
      setGroupBusy(true);
      try {
        const r = await post<{ created: boolean; moved: boolean; contractCreated: boolean }>(`/api/team/customers/${cust.id}/group`, { group });
        const notice = r.created ? `Клиент заведён в 1С в папке «${group}».` : r.moved ? `Контрагент перенесён в папку «${group}».` : `Привязка к контрагенту в папке «${group}» проверена.`;
        if (Platform.OS === "web") window.alert(notice); else Alert.alert("Готово", notice);
        await reload();
      } catch (e) {
        if (Platform.OS === "web") window.alert(e instanceof Error ? e.message : "Не удалось проверить привязку");
        else Alert.alert("Не получилось", e instanceof Error ? e.message : "");
      } finally { setGroupBusy(false); }
    };
    if (Platform.OS === "web") {
      if (window.confirm(`${title}\n\n${message}`)) void save();
    } else Alert.alert(title, message, [{ text: "Отмена", style: "cancel" }, { text: "Передать", onPress: () => void save() }]);
  };

  const changeStatus = (to: string, label: string) => {
    // «Продолжить сборку» — just the picker's screen; «Собрать заказ» — to assembly, then the picker's screen
    if (to === "pick") {
      router.push({ pathname: "/pick/[id]", params: { id: String(orderId) } });
      return;
    }
    const collect = to === "assembly" && (o?.status === "pending" || o?.status === "approved");
    if (collect) {
      (async () => {
        if (running.current) return;
        running.current = true;
        setBusy(to);
        try {
          await post(`/api/admin/orders/${orderId}/status`, { status: "assembly" });
          await reload();
          router.push({ pathname: "/pick/[id]", params: { id: String(orderId) } });
        } catch (e) {
          Alert.alert("Не получилось", e instanceof Error ? e.message : "");
        } finally {
          running.current = false;
          setBusy("");
        }
      })();
      return;
    }
    Alert.alert(`${label}?`, `Заказ № ${orderId} → «${STATUS_LABELS[to] ?? to}». Клиенту придёт письмо.`, [
      { text: "Отмена", style: "cancel" },
      {
        text: "Да",
        style: to === "cancelled" ? "destructive" : "default",
        onPress: async () => {
          if (running.current) return;
          running.current = true;
          setBusy(to);
          try {
            await post(`/api/admin/orders/${orderId}/status`, { status: to });
            await reload();
          } catch (e) {
            Alert.alert("Не получилось", e instanceof Error ? e.message : "");
            reload();
          } finally {
            running.current = false;
            setBusy("");
          }
        },
      },
    ]);
  };

  const changeContact = (action: "hold" | "resume") => {
    const title = action === "hold" ? "Клиент не выходит на связь?" : "Вернуть заказ в работу?";
    const message = action === "hold"
      ? "Заказ перейдёт в раздел «Нет связи». Когда клиент ответит, можно будет вернуть его на прежний этап. Состав и отметки сборки сохранятся."
      : `Заказ вернётся на этап «${STATUS_LABELS[o?.contactResumeStatus ?? ""] ?? "В работе"}».`;
    const save = async () => {
      if (running.current) return;
      running.current = true;
      setBusy(action);
      try {
        await post(`/api/admin/orders/${orderId}/contact`, { action });
        await reload();
      } catch (e) {
        Alert.alert("Не получилось", e instanceof Error ? e.message : "");
        await reload();
      } finally { running.current = false; setBusy(""); }
    };
    if (Platform.OS === "web") {
      if (window.confirm(`${title}\n\n${message}`)) void save();
    } else Alert.alert(title, message, [{ text: "Назад", style: "cancel" }, { text: "Подтвердить", onPress: () => void save() }]);
  };

  const refuse = async (confirmed = false) => {
    const save = async () => {
      if (running.current) return;
      running.current = true;
      setBusy("refuse");
      try {
        await post(`/api/admin/orders/${orderId}/refuse`, {});
        await reload();
      } catch (e) {
        Alert.alert("Не получилось", e instanceof Error ? e.message : "");
        await reload();
      } finally { running.current = false; setBusy(""); }
    };
    if (confirmed) { await save(); return; }
    const details = `Заказ № ${orderId} будет отменён. Списанные бонусы (${o?.bonusesApplied ?? 0}) вернутся на карту, начисление за заказ (${o?.bonusesCollected ?? 0}) будет отменено после подтверждения MAXMA.${o?.oneCExportedAt || o?.oneCNumber ? " Документы и оплату в 1С нужно обработать отдельно." : ""}`;
    if (Platform.OS === "web") {
      if (window.confirm(`Клиент отказался от заказа?\n\n${details}`)) await save();
    } else Alert.alert("Клиент отказался от заказа?", details, [
      { text: "Назад", style: "cancel" },
      { text: "Подтвердить отказ", style: "destructive", onPress: () => void save() },
    ]);
  };

  // MAXMA (promo code / bonuses) didn't sync — try again now, as «Повторить» on the site
  const retryMaxma = async () => {
    if (running.current) return;
    running.current = true;
    setBusy("maxma");
    try {
      const r = await post<{ ok?: boolean }>("/api/admin/maxma/retry", { orderId });
      Alert.alert(r?.ok ? "Синхронизировано с MAXMA" : "MAXMA снова не ответила", r?.ok ? undefined : "Сайт повторит автоматически");
      await reload();
    } catch (e) {
      Alert.alert("Не получилось", e instanceof Error ? e.message : "");
    } finally {
      running.current = false;
      setBusy("");
    }
  };


  const [productReply, setProductReply] = useState<ProductReply | null>(null);
  const requestActions = useMemo(() => ({
    inOrder: (r: ProductRequest) => o?.items.find(i => i.productId === r.id && (i.variantName ?? null) === (r.variantName ?? null))?.quantity ?? 0,
    reply: (r: ProductReply) => setProductReply(r),
    add: async (r: ProductRequest) => {
      if (!o || !r.messageId) throw new Error("Обновите чат и повторите");
      if (o.status !== "assembly") throw new Error(o.status === "pending" || o.status === "approved" ? "Сначала нажмите «Собрать заказ»." : o.status === "consultation" ? "Сначала верните заказ на сборку." : "Этот заказ уже нельзя изменить.");
      if (edit) throw new Error("Сначала сохраните или отмените изменения состава заказа.");
      if (running.current) throw new Error("Дождитесь завершения предыдущего действия.");
      running.current = true;
      try {
        const result = await put<{ loyaltyWarning?: string; promoWarning?: string }>(`/api/admin/orders/${orderId}/items`, { chatProduct: { messageId: r.messageId, quantity: r.quantity } });
        await reload(); setChatKey(k => k + 1);
        if (result?.loyaltyWarning) Alert.alert("Бонусы", result.loyaltyWarning);
        if (result?.promoWarning) Alert.alert("Промокод", result.promoWarning);
      } finally { running.current = false; }
    },
  }), [o, edit, orderId, reload]);

  // leaving the screen with unsaved changes to the items: ask first (they were lost silently)
  const navigation = useNavigation();
  const editRef = useRef(edit);
  editRef.current = edit;
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e) => {
        const d = editRef.current;
        if (!d || !o) return;
        const changed =
          d.some((x) => !x.id || x.removed) ||
          d.some((x) => {
            const was = o.items.find((i) => i.id === x.id);
            return !was || was.quantity !== x.quantity || (was.variantName ?? null) !== (x.variantName ?? null);
          });
        if (!changed) return;
        e.preventDefault();
        Alert.alert("Выйти без сохранения?", "Изменения состава заказа не сохранены.", [
          { text: "Остаться", style: "cancel" },
          { text: "Выйти", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation, o]
  );

  const startEdit = () => {
    if (!o) return;
    setEdit(o.items.map((i) => ({ id: i.id, giftBundleId: i.giftBundleId, giftRole: i.giftRole, productId: i.productId, productName: i.productName, barcode: i.barcode, quantity: i.quantity, price: i.price, variantName: i.variantName, variantImageUrl: i.variantImageUrl, imageUrl: i.imageUrl, stock: i.stock, stockByWarehouse: i.stockByWarehouse })));
  };

  const saveEdit = async () => {
    if (!edit || !o || running.current) return;
    running.current = true;
    setBusy("save");
    try {
      const res = await put<{ promoWarning?: string; loyaltyWarning?: string }>(`/api/admin/orders/${orderId}/items`, {
        // only the lines changed here: a line someone else changed meanwhile (e.g. «Добавить в заказ» from the chat) keeps that
        items: edit
          .filter((d) => {
            if (!d.id || d.removed) return false;
            const was = o.items.find((i) => i.id === d.id);
            return !was || was.quantity !== d.quantity || (was.variantName ?? null) !== (d.variantName ?? null);
          })
          .map((d) => ({ id: d.id, quantity: Math.max(1, d.quantity), price: d.price, variantName: d.variantName, variantImageUrl: d.variantImageUrl })),
        removeIds: edit.filter((d) => d.id && d.removed).map((d) => d.id as number),
        newItems: edit
          .filter((d) => !d.id && !d.removed)
          .map((d) => ({ productId: d.productId, productName: d.productName, barcode: d.barcode ?? null, quantity: Math.max(1, d.quantity), price: d.price, variantName: d.variantName, variantImageUrl: d.variantImageUrl })),
      });
      setEdit(null);
      await reload();
      // the promo code no longer fits the new items — the discount was removed by the server
      if (res?.promoWarning) Alert.alert("Промокод снят", res.promoWarning);
      if (res?.loyaltyWarning) Alert.alert("Бонусы", res.loyaltyWarning);
    } catch (e) {
      Alert.alert("Не сохранено", e instanceof Error ? e.message : "");
    } finally {
      running.current = false;
      setBusy("");
    }
  };

  const onPicked = async ({ product, variant, quantity }: Picked) => {
    const mode = catalog;
    setCatalog(null);
    if (mode === "order") {
      // the same product (and variant) already in the list → add the selected quantity to that line, not a second line
      const same = (x: Draft) => !x.giftBundleId && !x.removed && x.productId === product.id && (x.variantName ?? null) === (variant?.name ?? null);
      if (edit?.some(same)) {
        setEdit((d) => d!.map((x) => (same(x) ? { ...x, quantity: x.quantity + quantity } : x)));
        return;
      }
      setEdit((d) => [
        ...(d ?? []),
        { productId: product.id, productName: product.name, barcode: product.barcode, quantity, price: Math.round(priceOf(product.prices, o?.customer.priceTier ?? o?.customer.priceType)), variantName: variant?.name ?? null, variantImageUrl: variant?.imageUrl ?? null, imageUrl: imageUrl(product.imagePath), stock: product.stock ?? null, stockByWarehouse: product.stockByWarehouse },
      ]);
      return;
    }
    // the price this customer would pay (his type / the order's prices), not the catalogue's retail one
    const price = Math.round(priceOf(product.prices, o?.customer.priceTier ?? o?.customer.priceType));
    const card = JSON.stringify({ _t: "product", id: product.id, name: variant ? `${product.name} (${variant.name})` : product.name, price, imagePath: product.imagePath });
    try {
      await post(`/api/admin/orders/${orderId}/customer-messages`, { text: card });
      setChatKey((k) => k + 1);
    } catch (e) {
      Alert.alert("Не отправлено", e instanceof Error ? e.message : "");
    }
  };
  const [chatKey, setChatKey] = useState(0);

  const loadCustomer = useCallback(async (): Promise<ChatMsg[]> => {
    const r = await get<{ messages: CustomerMsg[] }>(`/api/admin/orders/${orderId}/customer-messages`);
    return r.messages.map((m) => ({ id: m.id, text: m.text, createdAt: m.createdAt, mine: m.isFromPicker, author: m.isFromPicker ? m.userName || "Менеджер" : "Клиент" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, chatKey]);

  // «Заказ оформлен» is not offered until the customer checked and confirmed the order
  /** the customer agreed outside the app: confirm the order for them (admin / manager) */
  const confirmForCustomer = () =>
    Alert.alert("Подтвердить за клиента?", `Заказ № ${orderId} будет подтверждён, как если бы клиент нажал «Подтвердить заказ». В чате будет видно, что подтвердили вы.`, [
      { text: "Отмена", style: "cancel" },
      {
        text: "Подтвердить",
        onPress: async () => {
          if (running.current) return;
          running.current = true;
          setBusy("confirm");
          try {
            await post(`/api/admin/orders/${orderId}/confirm`, {});
            await reload();
          } catch (e) {
            Alert.alert("Не получилось", e instanceof Error ? e.message : "");
            reload();
          } finally {
            running.current = false;
            setBusy("");
          }
        },
      },
    ]);
  const waitingCustomer = !!o && (!!o.awaitingConfirmationSince || (o.status === "consultation" && !o.customerConfirmed));
  const actions = useMemo(
    () => (o ? (STATUS_ACTIONS[o.status] ?? []).filter((a) => a.to !== "cancelled" && !(a.to === "payment" && (o.awaitingConfirmationSince || !o.customerConfirmed))) : []),
    [o]
  );
  const editTotal = edit?.filter((d) => !d.removed).reduce((s, d) => s + d.quantity * d.price, 0) ?? 0;
  const editBefore = o ? o.items.reduce((s, i) => s + i.total, 0) : 0;
  const patch = (idx: number, p: Partial<Draft>) => setEdit(e => {
    const group = e![idx].giftBundleId;
    return e!.map((x, i) => (group && p.removed !== undefined ? x.giftBundleId === group : i === idx) ? { ...x, ...p } : x);
  });

  if (loading && !data) return <Screen title={`Заказ № ${orderId}`}><Loading kind="order" /></Screen>;
  if (!o) return <Screen title={`Заказ № ${orderId}`}><ErrorState text={error || "Заказ не найден"} onRetry={reload} /></Screen>;
  const cust = o.customer;

  const side = (
    <>
      <Card>
        <View style={styles.row}>
          <StatusPill status={o.status} label={o.statusLabel} />
          <Text style={styles.total}>{o.hasPendingPrices ? o.total <= 0 ? "Уточняется" : `Предв. ${money(o.total)}` : money(o.total)}</Text>
        </View>
        {o.service && ["queued", "checking"].includes(o.service.phase) ? <View style={{ marginTop: 16, padding: 14, borderRadius: 16, gap: 9, backgroundColor: dark ? "#392049" : "#F5EDFF" }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: c.label }}>{o.service.canTake ? "Клиент ждёт первого ответа" : o.service.managerName ? `Заказ в работе: ${o.service.managerName}` : "Заказ уже в работе"}</Text>
          <Text style={{ color: c.secondary, lineHeight: 20 }}>{o.service.canTake ? "Нажмите «Собрать заказ» — клиент получит сообщение о начале сборки." : "Клиент видит, что заказ в работе. Ответьте ему в чате или продолжите сборку."}</Text>
          {o.service.timingText ? <Text style={{ color: o.service.overdue ? "#C2410C" : c.secondary, fontWeight: o.service.overdue ? "600" : "400" }}>{o.service.timingText}</Text> : null}
        </View> : null}
        {o.oneCError && o.status !== "no_contact" ? (
          // «Заказ оформлен», but 1С didn't take it yet: why (the site tries again by itself)
          <View style={styles.onecError}>
            <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Заказ не ушёл в 1С</Text>
            <Text style={{ color: "#B91C1C", marginTop: 2 }}>{o.oneCError}</Text>
            <Text style={{ color: "#B91C1C", opacity: 0.8, marginTop: 4, fontSize: 12.5 }}>Сайт повторит сам, как только это исправят.</Text>
          </View>
        ) : null}
        {o.oneCNumber ? <Text style={{ color: "#6B7280", marginTop: 6 }}>В 1С: заказ покупателя {o.oneCNumber}</Text> : null}
        {o.maxmaStuck ? (
          <View style={{ marginTop: 6, gap: 6 }}>
            <Text style={{ color: "#FF3B30", fontWeight: "600" }}>
              Не синхронизировано с MAXMA{o.maxmaError ? `: ${o.maxmaError}` : ""}. Сайт повторяет попытки сам.
            </Text>
            <Pressable onPress={retryMaxma} disabled={busy === "maxma"} accessibilityRole="button" style={styles.smallBtn}>
              <Ionicons name="refresh" size={16} color="#FF3B30" />
              <Text style={{ color: "#FF3B30", fontWeight: "700" }}>{busy === "maxma" ? "Повторяем…" : "Повторить сейчас"}</Text>
            </Pressable>
          </View>
        ) : null}
        {o.bonusesApplied ? (
          <Text style={{ color: "#8b3dff", marginTop: 6, fontWeight: "600" }}>{o.status === "cancelled" ? "В заказе было списано бонусов" : "Списано бонусов"}: {money(o.bonusesApplied)}</Text>
        ) : null}
        {o.bonusCancellation ? <View style={{ marginTop: 10, gap: 8 }}>
          <Text style={{ color: o.bonusCancellation.status === "done" ? "#15803D" : "#B45309", fontWeight: "600" }}>
            {o.bonusCancellation.status === "done" ? "MAXMA подтвердила возврат списанных бонусов и отмену начисления за заказ." : o.bonusCancellation.status === "pending" ? "Возврат бонусов и отмена начисления ещё не подтверждены. Сайт повторит запрос автоматически." : "Возврат бонусов и отмена начисления не подтверждены. Нажмите «Повторить возврат бонусов»."}
          </Text>
          {["failed", "missing"].includes(o.bonusCancellation.status) ? <ActionButton label="Повторить возврат бонусов" kind="soft" loading={busy === "refuse"} onPress={() => void refuse(true)} /> : null}
        </View> : null}
        {o.status === "cancelled" && (o.oneCExportedAt || o.oneCNumber) ? <Text style={{ color: "#B45309", marginTop: 8 }}>Заказ отменён на сайте. Документы и оплату в 1С нужно обработать отдельно.</Text> : null}
        {o.promoCode && o.discount ? (
          <Text style={{ color: "#1f8a3b", marginTop: 6, fontWeight: "600" }}>
            Промокод {o.promoCode} · скидка {money(o.discount)}
          </Text>
        ) : null}
        <Text style={{ color: c.secondary, marginTop: 8 }}>
          Создан {date(o.createdAt)} в {time(o.createdAt)} · {o.items.length} поз.
        </Text>
        {o.oneCExportedAt ? <Text style={{ color: c.secondary, marginTop: 2 }}>Выгружен в 1С {date(o.oneCExportedAt)}</Text> : null}
        {o.status === "assembly" ? (
          <View style={[styles.note, { backgroundColor: "rgba(59,130,246,0.1)", alignItems: "flex-start" }]}>
            <Ionicons name="construct-outline" size={18} color={dark ? "#93C5FD" : "#2563EB"} />
            <Text style={{ color: dark ? "#BFDBFE" : "#1E40AF", flex: 1 }}>
              Идёт сборка — сейчас можно менять состав. Когда закончите, нажмите «Отправить клиенту на проверку».
            </Text>
          </View>
        ) : waitingCustomer ? (
          <View style={[styles.note, { backgroundColor: "rgba(234,88,12,0.12)", alignItems: "flex-start" }]}>
            <Ionicons name="time-outline" size={18} color="#EA580C" />
            <Text style={{ color: "#EA580C", fontWeight: "600", flex: 1 }}>
              Ждём подтверждения клиента{o.awaitingConfirmationSince ? ` — с ${date(o.awaitingConfirmationSince)} ${time(o.awaitingConfirmationSince)}` : ""}.{"\n"}
              <Text style={{ fontWeight: "400" }}>Заказ у клиента на проверке. «Заказ оформлен» станет доступен после его подтверждения. Клиенту придёт напоминание через 2 ч и через сутки.</Text>
            </Text>
          </View>
        ) : null}
        {waitingCustomer && (me?.role === "admin" || me?.role === "manager") ? (
          // the customer agreed by phone / in a messenger: a manager or an admin confirms for them
          <Pressable
            onPress={confirmForCustomer}
            disabled={busy === "confirm"}
            accessibilityRole="button"
            style={({ pressed }) => [styles.confirmFor, { opacity: pressed || busy === "confirm" ? 0.7 : 1 }]}
          >
            {busy === "confirm" ? <ActivityIndicator color="#fff" /> : <Ionicons name="checkmark-done" size={19} color="#fff" />}
            <Text style={styles.confirmForText}>Подтвердить за клиента</Text>
          </Pressable>
        ) : null}
        {waitingCustomer || o.status === "assembly" ? null : o.status === "consultation" && o.customerConfirmed ? (
          <View style={[styles.note, { backgroundColor: "rgba(22,163,74,0.12)" }]}>
            <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
            <Text style={{ color: "#16A34A", fontWeight: "600", flex: 1 }}>Клиент подтвердил заказ — можно нажать «Заказ оформлен»</Text>
          </View>
        ) : null}
        {o.status === "no_contact" ? <View style={{ marginTop: 14, gap: 10, padding: 14, borderRadius: 16, backgroundColor: dark ? "rgba(168,85,247,0.16)" : "#F3E8FF" }}>
          <Text style={{ color: c.label, fontWeight: "700" }}>Клиент не выходит на связь</Text>
          <Text style={{ color: c.secondary }}>Обработка на паузе. Состав заказа и отметки сборки сохранены.{o.contactResumeStatus ? ` При возврате продолжим с этапа «${STATUS_LABELS[o.contactResumeStatus] ?? o.contactResumeStatus}».` : ""}</Text>
          {o.contactResumeStatus ? <ActionButton label="Вернуть в работу" kind="primary" loading={busy === "resume"} disabled={!!busy} onPress={() => changeContact("resume")} /> : null}
        </View> : null}
        {actions.length && edit ? (
          // unsaved changes of the items: the status can't move until they are saved or cancelled
          <View style={[styles.note, { backgroundColor: "rgba(245,158,11,0.14)" }]}>
            <Ionicons name="create-outline" size={18} color="#B45309" />
            <Text style={{ color: "#B45309", fontWeight: "600", flex: 1 }}>Сохраните или отмените изменения состава — потом смените статус</Text>
          </View>
        ) : actions.length ? (
          <View style={styles.actions}>
            {actions.map((a) => (
              <ActionButton key={a.to} label={a.label} kind={a.kind} loading={busy === a.to} onPress={() => changeStatus(a.to, a.label)} />
            ))}
          </View>
        ) : null}
        {/* invoice: PDF to open / send (phones: the file into the share sheet) */}
        <View style={[styles.actions, { marginTop: 10 }]}>
          {Platform.OS === "web" ? (
            <ActionButton label="Счёт PDF" kind="soft" icon="document-outline" onPress={() => void openInvoicePdf(o.id)} />
          ) : null}
          <ActionButton
            label="Поделиться счётом"
            kind="soft"
            icon="share-outline"
            loading={busy === "invoice"}
            onPress={async () => {
              setBusy("invoice");
              try {
                const note = await shareInvoice(o.id);
                if (note) Alert.alert("Счёт", note);
              } catch (e) {
                Alert.alert("Счёт не отправлен", e instanceof Error ? e.message : "Попробуйте ещё раз");
              } finally {
                setBusy("");
              }
            }}
          />
        </View>
        {o.canHoldForContact ? <View style={{ marginTop: 12 }}>
          <ActionButton label="Клиент не выходит на связь" kind="soft" disabled={!!edit || !!busy} loading={busy === "hold"} onPress={() => changeContact("hold")} />
        </View> : null}
        {o.status !== "cancelled" ? <View style={{ marginTop: 12 }}>
          <ActionButton label="Клиент отказался от заказа" kind="danger" disabled={!!edit || !!busy} loading={busy === "refuse"} onPress={() => void refuse()} />
        </View> : null}
      </Card>

      <Card onPress={() => router.push({ pathname: "/customer/[id]", params: { id: String(cust.id) } })}>
        <View style={styles.row}>
          <Text style={[styles.h, { color: c.label }]} numberOfLines={2}>
            {cust.companyName || cust.name || "Клиент"}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={c.chevron} />
        </View>
        {cust.companyName && cust.name ? <Text style={{ color: c.secondary }}>{cust.name}</Text> : null}
        <PhoneKV phone={cust.phone} />
        <KV k="Email" v={cust.email} onPress={cust.email ? () => Linking.openURL(`mailto:${cust.email}`).catch(() => {}) : undefined} />
        {/* where to send the order — shown even when empty, so a missing address is seen at once */}
        <KV k="Адрес" v={cust.address?.trim() ? cust.address : "не указан"} />
        <KV k="ИНН" v={cust.inn} />
        {me?.role === "admin" && ["wholesale", "big_wholesale"].includes(cust.priceType) ? (
          <KV k="Менеджер 1С" v={groupBusy ? "передаём…" : `${cust.manager || "не выбран"}  ›`} onPress={groupBusy ? undefined : openGroups} />
        ) : (
          <KV k="Менеджер 1С" v={cust.manager} />
        )}
        <KV k="Тип цен" v={{ franchise: "Франшиза", retail: "Розница", discount: "Скидка по карте", wholesale: "Опт", big_wholesale: "Крупный опт" }[cust.priceType] ?? cust.priceType} />
        {cust.priceType === "wholesale" && cust.priceTier ? (
          // «Опт»: the order's prices go by its sum and are recalculated when the order changes
          <KV k="Цены заказа" v={{ discount: "Скидочная (меньше 5 000 ₽)", wholesale: "Опт (от 5 000 ₽)", big_wholesale: "Крупный опт (от 50 000 ₽)" }[cust.priceTier] ?? cust.priceTier} />
        ) : null}
      </Card>
      <OrderAngiopharmAccess key={orderId} orderId={orderId} enabled={cust.angiopharmAccess === true} onChanged={reload} />
      {o.status === "assembly" && ["retail", "discount"].includes(cust.priceType ?? "") && cust.canPurchaseCard !== false ? <AssemblyCardPurchase key={orderId} orderId={orderId} name={cust.name} phone={cust.phone} hasPurchase={o.items.some(i => i.productName === "Карта Косметичка")} purchasePrice={o.items.find(i => i.productName === "Карта Косметичка")?.price} quoteKey={o.updatedAt} disabled={!!busy || !!edit} onChanged={reload} onBusy={b => { running.current = b; setBusy(b ? "card-purchase" : ""); }} /> : null}
      <Sheet open={groupSheet} onClose={() => setGroupSheet(false)} title="Менеджер 1С (папка)">
        {groups ? (
          <SheetOptions options={groups.map((g) => ({ value: g, label: g }))} value={cust.manager ?? ""} onSelect={chooseGroup} />
        ) : (
          <Skeleton kind="brands" />
        )}
      </Sheet>

      {o.deliveryType ? (
        <Card>
          <Text style={[styles.label, { color: c.secondary }]}>Получение</Text>
          <Text style={{ color: c.label, fontSize: 16, lineHeight: 22, fontWeight: "600" }}>
            {o.deliveryType === "pickup" ? "Заберёт в магазине" : "Доставка"}
          </Text>
          {o.deliveryType === "delivery" ? (
            <Text style={{ color: o.deliveryAddress ? c.label : "#B45309", fontSize: 15, lineHeight: 21, marginTop: 2 }}>{o.deliveryAddress || "Адрес не указан — уточните у клиента"}</Text>
          ) : null}
        </Card>
      ) : null}

      {o.comment ? (
        <Card>
          <Text style={[styles.label, { color: c.secondary }]}>Комментарий клиента</Text>
          <Text style={{ color: c.label, fontSize: 16, lineHeight: 22 }}>{o.comment}</Text>
        </Card>
      ) : null}

    </>
  );
  const main = (
    <>
      <Chips
        items={[
          { value: "items", label: `Состав · ${o.items.length}` },
          { value: "customer", label: "Чат с клиентом", dot: chatUnread && tab !== "customer" },
          { value: "history", label: "История" },
        ]}
        value={tab}
        onChange={(v) => setTab(v as Tab)}
      />

      {tab === "items" ? (
        <>
          {o.changesSnapshot && (o.changesSnapshot.added.length || o.changesSnapshot.removed.length || o.changesSnapshot.changed.length) ? (
            <Card>
              <Text style={[styles.label, { color: c.secondary }]}>Последние изменения состава</Text>
              {o.changesSnapshot.added.map((x, i) => <Text key={"a" + i} style={{ color: "#16A34A" }}>+ {x.productName}{x.variantName ? ` (${x.variantName})` : ""} × {x.quantity}</Text>)}
              {o.changesSnapshot.removed.map((x, i) => <Text key={"r" + i} style={{ color: "#DC2626" }}>− {x.productName}{x.variantName ? ` (${x.variantName})` : ""} × {x.quantity}</Text>)}
              {o.changesSnapshot.changed.map((x, i) => <Text key={"c" + i} style={{ color: c.label }}>~ {x.productName}: {x.oldQty} → {x.newQty}</Text>)}
            </Card>
          ) : null}

          {edit ? (
            <>
              {edit.map((d, idx) => {
                const img = d.variantImageUrl || d.imageUrl;
                if (d.removed) {
                  return (
                    <Card key={(d.id ?? "n") + "-" + idx} style={{ backgroundColor: dark ? "rgba(220,38,38,0.12)" : "#FEF2F2" }}>
                      <View style={styles.row}>
                        <Text style={{ flex: 1, color: "#DC2626", textDecorationLine: "line-through" }} numberOfLines={2}>
                          {d.productName}
                        </Text>
                        <Pressable onPress={() => patch(idx, { removed: false })} hitSlop={8} accessibilityRole="button" style={styles.restore}>
                          <Text style={{ color: "#DC2626", fontWeight: "700" }}>Вернуть</Text>
                        </Pressable>
                      </View>
                    </Card>
                  );
                }
                return (
                  <Card key={(d.id ?? "n") + "-" + idx} style={!d.id ? { borderLeftWidth: 4, borderLeftColor: "#22C55E" } : undefined}>
                    <View style={{ flexDirection: "row", gap: 12 }}>
                      <View style={[styles.thumb, { width: 56, height: 56 }]}>
                        {img ? <Image source={{ uri: imageUrl(img, 160) ?? undefined }} style={{ width: "90%", height: "90%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={20} color="#C7C7CC" />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.label, fontWeight: "600", fontSize: 15.5 }} numberOfLines={3}>
                          {d.productName}
                        </Text>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4, alignItems: "center" }}>
                          {!d.id ? (
                            <View style={[styles.tag, { backgroundColor: "rgba(34,197,94,0.15)" }]}>
                              <Text style={{ color: "#16A34A", fontWeight: "700", fontSize: 12 }}>Новый</Text>
                            </View>
                          ) : null}
                          {d.variantName ? <Text style={{ color: VIOLET, fontSize: 13 }}>{d.variantName}</Text> : null}
                          {d.barcode ? <Text style={{ color: c.secondary, fontSize: 12 }}>{d.barcode}</Text> : null}
                        </View>
                        <StockLine stock={d.stock} need={d.quantity} byWarehouse={d.stockByWarehouse} productId={d.productId} pillsOnly />
                      </View>
                      <Pressable onPress={() => patch(idx, { removed: true })} hitSlop={8} accessibilityLabel="Удалить позицию" style={{ paddingTop: 2 }}>
                        <Ionicons name="trash-outline" size={22} color="#DC2626" />
                      </Pressable>
                    </View>
                    <View style={[styles.row, { marginTop: 10 }]}>
                      {d.giftBundleId ? <Text style={{ color: c.label }}>1 шт.</Text> : <View style={styles.stepper}>
                        <Pressable onPress={() => patch(idx, { quantity: Math.max(1, d.quantity - 1) })} style={styles.stepBtn} accessibilityLabel="Меньше">
                          <Ionicons name="remove" size={20} color={VIOLET} />
                        </Pressable>
                        <TextInput
                          value={d.quantity ? String(d.quantity) : ""}
                          onChangeText={(t) => patch(idx, { quantity: Number(t.replace(/\D/g, "")) || 0 })}
                          onBlur={() => patch(idx, { quantity: Math.max(1, d.quantity) })}
                          keyboardType="number-pad"
                          style={[styles.qty, { color: c.label }]}
                        />
                        <Pressable onPress={() => patch(idx, { quantity: d.quantity + 1 })} style={styles.stepBtn} accessibilityLabel="Больше">
                          <Ionicons name="add" size={20} color={VIOLET} />
                        </Pressable>
                      </View>
                      }<Text style={{ color: c.secondary }}>×</Text>
                      {/* the price is the catalogue's, by the customer's price type — nobody changes it in an order */}
                      <Text style={{ color: c.label, fontSize: 15.5, fontWeight: "600" }}>{cust.priceType === "franchise" && d.price <= 0 && !d.giftBundleId ? "Цена не установлена" : money(d.price)}</Text>
                      <Text style={{ color: c.label, fontWeight: "800", fontSize: 15.5, marginLeft: "auto" }}>{money(d.quantity * d.price)}</Text>
                    </View>
                  </Card>
                );
              })}
              <ActionButton label="Добавить товар" kind="soft" icon="add-circle-outline" onPress={() => setCatalog("order")} />
              <View style={styles.editTotalRow}>
                <Text style={{ color: c.secondary }}>
                  {edit.filter((d) => !d.removed).length} поз. · {edit.filter((d) => !d.removed).reduce((n, d) => n + d.quantity, 0)} шт.
                </Text>
                <View style={{ alignItems: "flex-end" }}>
                  {editTotal !== editBefore ? <Text style={{ color: c.secondary, textDecorationLine: "line-through" }}>{money(editBefore)}</Text> : null}
                  <Text style={[styles.editTotal, { color: c.label }]}>
                    {money(editTotal)}
                    {editTotal !== editBefore ? (
                      <Text style={{ fontSize: 14, color: editTotal < editBefore ? "#16A34A" : "#EA580C" }}>
                        {"  "}
                        {editTotal > editBefore ? "+" : "−"}
                        {money(Math.abs(editTotal - editBefore))}
                      </Text>
                    ) : null}
                  </Text>
                </View>
              </View>
              <View style={styles.actions}>
                <ActionButton label="Отмена" kind="soft" onPress={() => setEdit(null)} />
                <ActionButton label="Сохранить" kind="primary" loading={busy === "save"} onPress={saveEdit} />
              </View>
              <Text style={{ color: c.secondary, fontSize: 13, textAlign: "center", marginTop: 8 }}>Клиенту нужно будет подтвердить изменения</Text>
            </>
          ) : (
            <>
              {o.items.map((it) => (
                <ItemCard key={it.id} it={it} franchise={cust.priceType === "franchise"}
                  canEditBundle={o.status === "assembly" && !o.oneCExportedAt}
                  busy={!!busy} setBundleGroup={setBundleGroup} />
              ))}
              {o.removedItems?.length ? <RemovedItems items={o.removedItems} /> : null}
              {/* the order's lines are changed in the picking («Добавить товар», 🗑) — no «Изменить состав» here */}
              {["pending", "approved", "consultation"].includes(o.status) ? (
                <Text style={{ color: c.secondary, fontSize: 13, textAlign: "center", marginVertical: 6 }}>
                  {o.status === "consultation" ? "Состав меняется только во время сборки — «Вернуть на сборку»" : "Состав меняется во время сборки — нажмите «Собрать заказ»"}
                </Text>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {tab === "customer" ? (
        <Card>
          <ProductRequestContext.Provider value={requestActions}>
            <ChatPanel
              key={"c" + chatKey}
              liveOrderId={orderId}
              load={loadCustomer}
              replyTo={productReply}
              onCancelReply={() => setProductReply(null)}
              send={async (text, replyToProductMessageId) => {
                const response = await post(`/api/admin/orders/${orderId}/customer-messages`, { text, replyToProductMessageId });
                if (replyToProductMessageId) setProductReply(p => p?.messageId === replyToProductMessageId ? null : p);
                return response;
              }}
              empty="Клиент ещё не писал"
              quickReplies={orderReplies(o.status)}
              extraActions={[{ value: "product", label: "Карточка товара из каталога", run: () => setCatalog("customer") }]}
            />
          </ProductRequestContext.Provider>
        </Card>
      ) : null}

      {tab === "history" ? (
        <Card>
          {o.statusLogs.length === 0 ? <Text style={{ color: c.secondary }}>Пока без изменений</Text> : null}
          {o.statusLogs.map((l) => (
            <View key={l.id} style={styles.log}>
              <Text style={{ color: c.label, fontWeight: "600" }}>
                {l.fromStatus ? `${STATUS_LABELS[l.fromStatus] ?? l.fromStatus} → ` : ""}
                {STATUS_LABELS[l.toStatus] ?? l.toStatus}
              </Text>
              <Text style={{ color: c.secondary, fontSize: 13 }}>
                {date(l.createdAt)} {time(l.createdAt)}
                {l.userName ? ` · ${l.userName}` : ""}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

    </>
  );

  return (
    <Screen title={`Заказ № ${o.id}`} onRefresh={reload}>
      {desktop ? (
        // computer: what the order is made of and the chats on the left, status / customer / picker on the right
        <View style={styles.cols}>
          <View style={{ flex: 1, minWidth: 0 }}>{main}</View>
          <View style={styles.side}>{side}</View>
        </View>
      ) : (
        <>
          {side}
          {main}
        </>
      )}
      <PerfumeBundleEditor orderId={orderId} groupId={bundleGroup} onClose={() => setBundleGroup(null)} onChanged={reload} onBusy={b => { running.current = b; setBusy(b ? "bundle" : ""); }} />
      <ProductPicker chooseQuantity={catalog === "order"} open={catalog !== null} title={catalog === "order" ? "Добавить в заказ" : "Отправить товар"} actionLabel={catalog === "order" ? "Добавить" : "Отправить"} priceType={o.customer.priceTier ?? o.customer.priceType} onClose={() => setCatalog(null)} onPick={onPicked} />
    </Screen>
  );
}

const ItemCard = memo(function ItemCard({ it, franchise, canEditBundle, busy, setBundleGroup }: {
  it: OrderItem;
  franchise: boolean;
  canEditBundle: boolean;
  busy: boolean;
  setBundleGroup: (group: string) => void;
}) {
  const c = useIOS();
  const img = it.variantImageUrl || it.imageUrl;
  return (
    // tap → the product card (photos, description, stock)
    <Card onPress={() => router.push({ pathname: "/product/[id]", params: { id: String(it.productId) } })}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={styles.thumb}>{img ? <Image source={{ uri: imageUrl(img, 160) ?? undefined }} style={{ width: "90%", height: "90%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={22} color="#C7C7CC" />}</View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.label, fontWeight: "600", fontSize: 15.5 }} numberOfLines={3}>
            {it.productName}
          </Text>
          {it.giftBundleId ? <Text style={{ color: it.giftRole === "gift" ? "#16A34A" : VIOLET, fontSize: 13, fontWeight: "700", marginTop: 4 }}>{it.giftRole === "gift" ? "Подарок по акции 1+2 · 0 ₽" : "Набор 1+2 · покупка 999 ₽"}</Text> : null}
          {it.giftRole === "paid" && it.giftBundleId && canEditBundle ? <Pressable accessibilityRole="button" disabled={!!busy} onPress={e => { e.stopPropagation(); setBundleGroup(it.giftBundleId!); }} style={{ paddingVertical: 10 }}><Text style={{ color: VIOLET, fontWeight: "700" }}>Изменить ароматы</Text></Pressable> : null}
          <CategoryCMegaBadge value={it.categoryCMega} />
          {it.variantName ? <Text style={{ color: VIOLET, fontSize: 13.5, marginTop: 2 }}>{it.variantName}</Text> : null}
          {barcodeList(it.barcode, it.barcodes).length ? (
            <Text selectable style={{ color: c.secondary, fontSize: 12.5, marginTop: 2 }}>{barcodeList(it.barcode, it.barcodes).join(" · ")}</Text>
          ) : null}
          <View style={[styles.row, { marginTop: 6 }]}>
            <Text style={{ color: c.secondary }}>
              {it.quantity} × {franchise && it.price <= 0 ? "Цена не установлена" : money(it.price)}
            </Text>
            <Text style={{ color: c.label, fontWeight: "700" }}>{money(it.total)}</Text>
          </View>
          <StockLine stock={it.stock} need={it.quantity} byWarehouse={it.stockByWarehouse} pillsOnly />
          {it.customerChange ? <ChangePill ch={it.customerChange} who="customer" /> : null}
          {it.staffChange ? <ChangePill ch={it.staffChange} who="staff" /> : null}
        </View>
      </View>
      {it.check ? (
        <View style={{ marginTop: 10, gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {it.check.statuses.map((s) => (
              <View key={s} style={[styles.checkPill, { backgroundColor: s === "ok" ? "rgba(22,163,74,0.14)" : "rgba(234,88,12,0.14)" }]}>
                <Text style={{ color: s === "ok" ? "#16A34A" : "#EA580C", fontWeight: "700", fontSize: 12.5 }}>{CHECK_LABELS[s] ?? s}</Text>
              </View>
            ))}
          </View>
          {it.check.availableQty != null ? <Text style={{ color: c.secondary }}>Есть в наличии: {it.check.availableQty}</Text> : null}
          {it.check.note ? <Text style={{ color: c.label }}>«{it.check.note}»</Text> : null}
          <Text style={{ color: c.secondary, fontSize: 12 }}>
            Проверил {it.check.picker?.name ?? "сборщик"} · {date(it.check.updatedAt)} {time(it.check.updatedAt)}
          </Text>
        </View>
      ) : null}
      {it.photos.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {it.photos.map((p) => (
            <Pressable key={p.id} onPress={() => openUrl(p.url)} accessibilityLabel="Фото сборщика">
              <Image source={{ uri: imageUrl(p.url) ?? undefined }} style={styles.photo} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  onecError: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FCA5A5" },
  confirmFor: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 24, backgroundColor: "#16A34A", marginTop: 10 },
  confirmForText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  total: { color: "#e82c87", fontSize: 22, fontWeight: "800" },
  note: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, padding: 10, marginTop: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  h: { fontSize: 18, fontWeight: "700", flex: 1 },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 6 },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  checkPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  photo: { width: 72, height: 72, borderRadius: 10 },
  log: { paddingVertical: 8 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 4 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(139,61,255,0.1)" },
  qty: { minWidth: 44, textAlign: "center", fontSize: 17, fontWeight: "700" },
  editTotal: { fontSize: 20, fontWeight: "800", textAlign: "right" },
  editTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginVertical: 12 },
  tag: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  smallBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,59,48,0.4)", paddingHorizontal: 10, paddingVertical: 6 },
  cols: { flexDirection: "row", gap: 20, alignItems: "flex-start" },
  side: { width: 400 },
  restore: { borderRadius: 10, borderWidth: 1, borderColor: "rgba(220,38,38,0.4)", paddingHorizontal: 10, paddingVertical: 5 },
});
