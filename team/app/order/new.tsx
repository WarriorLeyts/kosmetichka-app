import { Skeleton } from "@/components/Skeleton";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ProductImage as Image } from "@/components/ProductImage";
import { router } from "expo-router";
import { Screen } from "@/components/Screen";
import { ActionButton, Card, ErrorState } from "@/components/kit";
import { ProductPicker, type Picked } from "@/components/ProductPicker";
import { get, request, json, imageUrl } from "@/api";
import { useIOS } from "@/ios";
import { money, plural } from "@/format";
import { PRICE_LABELS } from "@/products";

type Client = { id: number; name: string | null; companyName: string | null; phone: string | null; address?: string | null; priceType: string; manager?: string | null };
type Item = { id: number; name: string; variantName: string | null; quantity: string; imagePath: string | null };
type Quote = { customer: Client; lines: { productId: number; variantName: string | null; quantity: number; price: number; total: number; discount: number; giftRole?: string }[]; total: number; discount: number; minimum: number; pendingPrices?: boolean; quoteToken: string | null; tier?: string };
const label = (client: Client) => client.companyName || client.name || client.phone || `Клиент №${client.id}`;
const key = (item: Pick<Item, "id" | "variantName">) => `${item.id}:${item.variantName ?? ""}`;
const makeId = () => `staff-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;

/** A WhatsApp list becomes a client-owned order assigned to its creator for assembly. */
export default function CreateOrder() {
  const c = useIOS(), dark = c.blurTint === "dark";
  const [customer, setCustomer] = useState<Client | null>(null), [choosing, setChoosing] = useState(true);
  const [items, setItems] = useState<Item[]>([]), [picking, setPicking] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null), [quoting, setQuoting] = useState(false), [error, setError] = useState("");
  const [saving, setSaving] = useState(false), [revision, retry] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [pickup, setPickup] = useState(false), [address, setAddress] = useState(""), [comment, setComment] = useState("");
  const requestId = useRef(makeId()), saveLock = useRef(false), addressEdited = useRef(false), hydratedCustomer = useRef<number | null>(null);
  const customerId = customer?.id;
  const bodyItems = items.map(i => ({ id: i.id, quantity: Number(i.quantity), ...(i.variantName ? { variantName: i.variantName } : {}) }));
  const serialized = JSON.stringify(bodyItems);
  const valid = items.every(i => /^\d+$/.test(i.quantity) && Number(i.quantity) >= 1 && Number(i.quantity) <= 9999);
  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    setQuote(null); setQuoting(true); setError("");
    const timer = setTimeout(async () => {
      if (!valid) { setError("Укажите целое количество от 1 до 9 999"); setQuoting(false); return; }
      try {
        const result = await request<Quote>("/api/team/orders/create", { method: "POST", body: json({ action: "preview", customerId, items: JSON.parse(serialized) }) });
        if (!alive) return;
        setQuote(result);
        setCustomer(previous => previous?.id === customerId ? { ...previous, ...result.customer } : previous);
        if (hydratedCustomer.current !== customerId) { hydratedCustomer.current = customerId; if (!addressEdited.current) setAddress(result.customer.address ?? ""); }
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "Не удалось рассчитать заказ"); }
      finally { if (alive) setQuoting(false); }
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [customerId, serialized, valid, revision]);
  const choose = (client: Client) => { if (client.id !== customerId) { addressEdited.current = false; setAddress(""); } setCustomer(client); setChoosing(false); };
  const add = (picked: Picked) => {
    const selection = { id: picked.product.id, name: picked.product.name, variantName: picked.variant?.name ?? null, quantity: String(picked.quantity), imagePath: picked.variant?.imageUrl || picked.product.imagePath };
    setItems(previous => previous.some(i => key(i) === key(selection)) ? previous.map(i => key(i) === key(selection) ? { ...i, quantity: String((Number(i.quantity) || 0) + picked.quantity) } : i) : [...previous, selection]);
  };
  const change = (item: Item, quantity: string) => setItems(previous => previous.map(i => key(i) === key(item) ? { ...i, quantity } : i));
  const setPickedQuantity = (picked: Picked) => {
    const selection = { id: picked.product.id, name: picked.product.name, variantName: picked.variant?.name ?? null, quantity: String(picked.quantity), imagePath: picked.variant?.imageUrl || picked.product.imagePath };
    setItems(previous => picked.quantity <= 0 ? previous.filter(i => key(i) !== key(selection)) : previous.some(i => key(i) === key(selection)) ? previous.map(i => key(i) === key(selection) ? selection : i) : [...previous, selection]);
  };
  const remove = (item: Item) => setItems(previous => previous.filter(i => key(i) !== key(item)));
  const canCreate = !!quote?.quoteToken && items.length > 0 && valid && !quoting && quote.total >= quote.minimum && !saving;
  const create = async () => {
    if (!canCreate || saveLock.current || !customerId || !quote) return;
    saveLock.current = true; setSaving(true); setError(""); setSaveError("");
    try {
      const result = await request<{ orderId: number }>("/api/team/orders/create", { method: "POST", body: json({ action: "create", customerId, items: bodyItems, quoteToken: quote.quoteToken, requestId: requestId.current, pickup, address, comment }) });
      setPicking(false); setItems([]); router.replace({ pathname: "/pick/[id]", params: { id: String(result.orderId) } });
    } catch (e) { setSaveError(e instanceof Error ? e.message : "Не удалось создать заказ"); if ([400, 409].includes((e as { status?: number }).status ?? 0)) retry(n => n + 1); }
    finally { saveLock.current = false; setSaving(false); }
  };
  const soft = dark ? "#38234D" : "#F3EAFF";
  return <Screen title="Собрать заказ">
    <Text style={{ color: c.secondary, fontSize: 13, marginBottom: 16 }}>{choosing ? "1. Выберите клиента" : "2. Добавьте товары"}</Text>
    {choosing ? <>{customer ? <ActionButton kind="soft" label="Вернуться к заказу" onPress={() => setChoosing(false)} /> : null}<ClientChoice onChoose={choose} /></> : customer ? <View testID="create-client-order" style={{ gap: 14 }}>
      <Card><View style={styles.row}><View style={{ flex: 1, gap: 5 }}><Text style={{ color: c.secondary, fontSize: 12 }}>Клиент</Text><Text style={{ color: c.label, fontWeight: "700", fontSize: 18 }}>{label(customer)}</Text>
        {customer.phone ? <Text style={{ color: c.secondary, fontSize: 13 }}>{customer.phone}</Text> : null}<Text style={{ color: "#8B3DFF", fontSize: 13 }}>{PRICE_LABELS[quote?.tier ?? customer.priceType] ?? customer.priceType}</Text></View>
        <Pressable disabled={saving} onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel="Сменить клиента" style={{ padding: 10 }}><Ionicons name="swap-horizontal" color="#8B3DFF" size={23} /></Pressable></View></Card>
      <ActionButton label={items.length ? "Добавить ещё товары" : "Выбрать товары"} icon="add-circle-outline" disabled={saving || (!items.length && quoting)} onPress={() => setPicking(true)} />
      <Text accessibilityRole="header" style={{ color: c.label, fontSize: 19, fontWeight: "700" }}>Товары · {items.length}</Text>
      {!items.length ? <Text style={{ color: c.secondary, paddingVertical: 15 }}>Добавьте товары из списка клиента</Text> : items.map(item => {
        const lines = quote?.lines.filter(l => l.productId === item.id && (l.variantName ?? null) === item.variantName) ?? [];
        const gifts = lines.filter(l => l.giftRole === "gift").reduce((n, l) => n + l.quantity, 0), total = lines.reduce((n, l) => n + l.total - l.discount, 0);
        const photo = imageUrl(item.imagePath, 160);
        return <Card key={key(item)}><View style={styles.itemHeader}>
          <View style={styles.itemPhoto}>{photo ? <Image testID={`order-item-image-${key(item)}`} source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="contain" accessibilityLabel={`Фото: ${item.name}`} /> : <Ionicons name="image-outline" size={25} color="#8E8E93" />}</View>
          <Text style={{ color: c.label, fontSize: 15, fontWeight: "600", flex: 1, minWidth: 0 }}>{item.name}</Text><Pressable disabled={saving} onPress={() => remove(item)} accessibilityRole="button" accessibilityLabel={`Удалить: ${item.name}`} style={{ padding: 6 }}><Ionicons name="close" size={21} color={c.secondary} /></Pressable></View>
          {item.variantName ? <Text style={{ color: c.secondary, marginTop: 4 }}>{item.variantName}</Text> : null}
          {gifts > 0 ? <Text style={{ color: dark ? "#7CE5B3" : "#168155", marginTop: 7, fontWeight: "600" }}>{gifts} {plural(gifts, "товар", "товара", "товаров")} в подарок · 1+2</Text> : null}
          <View style={[styles.row, { marginTop: 12 }]}><View style={[styles.stepper, { backgroundColor: soft }]}>
            <Pressable disabled={saving} accessibilityRole="button" accessibilityLabel={`Уменьшить: ${item.name}`} onPress={() => Number(item.quantity) <= 1 ? remove(item) : change(item, String(Number(item.quantity) - 1))} style={styles.step}><Ionicons name="remove" size={20} color="#8B3DFF" /></Pressable>
            <TextInput value={item.quantity} editable={!saving} onChangeText={value => change(item, value)} keyboardType="number-pad" maxLength={5} selectTextOnFocus accessibilityLabel={`Количество: ${item.name}`} style={{ width: 58, height: 44, textAlign: "center", fontSize: 17, color: c.label }} />
            <Pressable disabled={saving || Number(item.quantity) >= 9999} accessibilityRole="button" accessibilityLabel={`Увеличить: ${item.name}`} onPress={() => change(item, String((Number(item.quantity) || 0) + 1))} style={styles.step}><Ionicons name="add" size={20} color="#8B3DFF" /></Pressable>
          </View><Text style={{ color: c.label, fontSize: 17, fontWeight: "700" }}>{lines.length ? money(total) : "—"}</Text></View></Card>;
      })}
      <Card><View style={styles.row}><Text style={{ color: c.label, flex: 1 }}>Заберёт в магазине</Text><Switch disabled={saving} value={pickup} onValueChange={setPickup} trackColor={{ true: "#8B3DFF" }} accessibilityLabel="Самовывоз" /></View>
        {!pickup ? <TextInput value={address} editable={!saving} onChangeText={value => { addressEdited.current = true; setAddress(value); }} placeholder="Адрес доставки" placeholderTextColor={c.secondary} accessibilityLabel="Адрес доставки" multiline style={[styles.input, { color: c.label, backgroundColor: soft }]} /> : null}
        <TextInput value={comment} editable={!saving} onChangeText={setComment} placeholder="Комментарий к заказу" placeholderTextColor={c.secondary} accessibilityLabel="Комментарий к заказу" multiline maxLength={2000} style={[styles.input, { color: c.label, backgroundColor: soft }]} />
      </Card>
      {quoting ? Platform.OS === "web" ? <Skeleton kind="quote" /> : <View style={[styles.row, { justifyContent: "center" }]}><ActivityIndicator color="#8B3DFF" /><Text style={{ color: c.secondary }}>Считаем заказ…</Text></View> : null}
      {error || saveError ? <View accessibilityRole="alert"><Text style={{ color: dark ? "#FFABA4" : "#B4233C" }}>{error || saveError}</Text><ActionButton kind="soft" label="Пересчитать" onPress={() => retry(n => n + 1)} /></View> : null}
      {quote && items.length ? <Card><View style={styles.row}><Text style={{ color: c.label, fontSize: 18, fontWeight: "700" }}>Итого</Text><Text testID="new-order-total" style={{ color: "#E82C87", fontSize: 27, fontWeight: "800" }}>{quote.pendingPrices ? "Уточняется" : money(quote.total)}</Text></View>
        {quote.discount > 0 ? <Text style={{ color: dark ? "#7CE5B3" : "#168155", marginTop: 7 }}>Скидка по акции: {money(quote.discount)}</Text> : null}{quote.total < quote.minimum ? <Text style={{ color: c.secondary, marginTop: 8 }}>Минимальная сумма — {money(quote.minimum)}</Text> : null}</Card> : null}
      <ActionButton label="Создать заказ" icon="checkmark-circle-outline" disabled={!canCreate} loading={saving} onPress={create} />
      <Text style={{ color: c.secondary, fontSize: 12, textAlign: "center", marginBottom: 16 }}>Заказ появится у клиента и в разделе «Сборка»</Text>
      <ProductPicker open={picking} title="Товары в заказ" onClose={() => setPicking(false)} onPick={add} customerId={customerId} priceType={customer.priceType} keepOpen maxQuantity={9999} actionLabel="В заказ" inlineSelection={{ items, onChange: setPickedQuantity }} footer={<View testID="order-picker-footer" style={{ gap: 8 }}>
        <View style={styles.row}><Text style={{ color: c.secondary, fontSize: 13 }}>В заказе: {items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)} шт.</Text><Pressable disabled={saving} onPress={() => setPicking(false)} accessibilityRole="button" accessibilityLabel="Проверить заказ" style={{ paddingVertical: 5 }}><Text style={{ color: "#8B3DFF", fontSize: 14, fontWeight: "600" }}>Проверить заказ</Text></Pressable></View>
        {quoting ? Platform.OS === "web" ? <Skeleton kind="count" /> : <Text style={{ color: c.secondary, fontSize: 12 }}>Считаем заказ…</Text> : quote && items.length && quote.total < quote.minimum ? <Text style={{ color: c.secondary, fontSize: 12 }}>Минимальная сумма — {money(quote.minimum)}</Text> : quote?.pendingPrices ? <Text style={{ color: c.secondary, fontSize: 12 }}>Сумма уточняется</Text> : null}
        {error || saveError ? <View accessibilityRole="alert" style={{ gap: 5 }}><Text style={{ color: dark ? "#FFABA4" : "#B4233C", fontSize: 13 }}>{error || saveError}</Text><Pressable onPress={() => retry(n => n + 1)} accessibilityRole="button" accessibilityLabel="Пересчитать заказ"><Text style={{ color: "#8B3DFF", fontSize: 13, fontWeight: "600" }}>Пересчитать</Text></Pressable></View> : null}
        <ActionButton label={`Создать заказ${quote && items.length && !quote.pendingPrices ? ` · ${money(quote.total)}` : ""}`} icon="checkmark-circle-outline" disabled={!canCreate} loading={saving} onPress={create} />
      </View>} />
    </View> : null}
  </Screen>;
}
function ClientChoice({ onChoose }: { onChoose: (client: Client) => void }) {
  const c = useIOS();
  const [search, setSearch] = useState(""), [query, setQuery] = useState(""), [page, setPage] = useState(1), [revision, retry] = useState(0);
  const [clients, setClients] = useState<Client[]>([]), [hasMore, setHasMore] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState("");
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    let alive = true; setLoading(true); setError(""); if (page === 1) setClients([]);
    get<{ customers: Client[]; totalCount: number; pageSize?: number }>(`/api/team/customers?status=approved&q=${encodeURIComponent(query)}&page=${page}`).then(result => {
      if (!alive) return;
      setClients(previous => page === 1 ? result.customers : [...previous, ...result.customers.filter(c => !previous.some(p => p.id === c.id))]);setHasMore(page * (result.pageSize ?? 50) < result.totalCount);
    }).catch(e => { if (alive) setError(e instanceof Error ? e.message : "Не удалось загрузить клиентов"); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [query, page, revision]);
  return <View style={{ gap: 10 }}><TextInput value={search} onChangeText={setSearch} accessibilityLabel="Найти клиента" placeholder="Имя, телефон или магазин" placeholderTextColor={c.secondary} autoCorrect={false} style={[styles.input, { color: c.label, backgroundColor: c.cell, marginBottom: 6 }]} />
    {clients.map(client => <Pressable key={client.id} accessibilityRole="button" accessibilityLabel={`Выбрать клиента: ${label(client)}`} onPress={() => onChoose(client)} style={[styles.client, { backgroundColor: c.cell }]}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: c.label, fontSize: 16, fontWeight: "600" }}>{label(client)}</Text><Text style={{ color: c.secondary, fontSize: 12 }}>{[client.phone, PRICE_LABELS[client.priceType] ?? client.priceType, client.manager].filter(Boolean).join(" · ")}</Text></View><Ionicons name="chevron-forward" size={19} color="#8B3DFF" /></Pressable>)}
    {loading ? <Skeleton kind="customers" columns={1} /> : error ? <ErrorState text={error} onRetry={() => retry(n => n + 1)} /> : !clients.length ? <Text style={{ color: c.secondary, textAlign: "center", padding: 20 }}>Клиенты не найдены</Text> : hasMore ? <ActionButton kind="soft" label="Ещё клиенты" onPress={() => setPage(n => n + 1)} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  itemHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  itemPhoto: { width: 64, height: 64, borderRadius: 12, overflow: "hidden", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  input: { padding: 14, marginTop: 10, fontSize: 16, borderRadius: 14, minHeight: 48 },
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: 18 },
  step: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  client: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderRadius: 20, minHeight: 76 },
});
