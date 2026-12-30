import { brandFill } from "@/brandFill";
import { navigateAfterPress } from "@/pressNavigation";
import { Skeleton } from "@/components/Skeleton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import {
  FlatList,
  Platform,
  Modal,
  Text,
  TextInput,
  View,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { cache } from "./conceptCache";
import { Scanner } from "./components/Scanner";

import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { imageUrl } from "./api";
type Product = [
  string,
  string,
  number,
  number,
  string,
  number?,
  string?,
  string?,
  string?,
  string?,
  number?,
  number?,
  string[]?,
];

function matchesCode(product: Product, raw: string) {
  const code = raw.trim();
  const matches = (value: string) =>
    value === code || (/^\d{12}$/.test(code) && value === "0" + code);
  return matches(product[4]) || product[12]?.some(matches);
}

type Order = {
  number?: number;
  id: number;
  name: string;
  customerPhone?: string;
  lines: { d: Product; qty: number }[];
  discount: boolean;
  status: "draft" | "hold" | "done";
  paid: boolean;
  paymentMethod?: "cash" | "terminal";
  date: string;
  version: string;
  base?: string;
  dirty?: boolean;
};
type Data = {
  storeName?: string;
  key: string;
  products: Product[];
  orders: Order[];
  time?: string;
  version?: string;
};
type Result = {
  storeName?: string;
  orders: Order[];
  catalog?: Pick<Data, "products" | "time" | "version">;
  conflicts: number[];
};
const storage = "concept-team-1";
const randomId = () => Math.floor(Math.random() * 900000000) + 100000000;
function orderDate(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}, ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}
async function request(data: Data): Promise<Result> {
  const options: RequestInit = {
    method: "POST",
    credentials: "omit",
    headers: { "X-Concept": data.key, "Content-Type": "application/json" },
    body: JSON.stringify({
      fullCatalog: true,
      allowIncomplete: true,
      version: data.products.length ? data.version : undefined,
      pending: data.orders
        .filter((o) => o.dirty)
        .map((o) => ({
          ...o,
          date: o.date
            .replace(/[\u00a0\u202f]/g, " ")
            .replace(/\s*г\./g, "")
            .replace(/[\u200e\u200f]/g, ""),
        })),
    }),
  };
  const endpoints = [
    "https://kosmetichka-opt.ru/api/team/concept/sync",
    "https://team.kosmetichka-opt.ru/concept/sync",
  ];
  for (const endpoint of endpoints) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    try {
      const res = await fetch(endpoint, { ...options, signal: abort.signal });
      if (res.status === 401) throw Error("Неверный пароль");
      if (res.ok) return await res.json();
      if (res.status === 400) break;
    } catch (error) {
      if (error instanceof Error && error.message === "Неверный пароль")
        throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw Error("Не удалось обновить заказы");
}
const web = Platform.OS === "web";
async function restoreLegacy(): Promise<Data | null> {
  const value = await AsyncStorage.getItem(storage);
  if (!value) return null;
  const meta = JSON.parse(value);
  if (!meta.parts) return meta;
  const rows = await AsyncStorage.multiGet(
    Array.from({ length: meta.parts }, (_, i) => storage + ":" + i),
  );
  if (rows.some(([, v]) => !v))
    return { ...meta, products: [], version: undefined };
  return { ...meta, products: rows.flatMap(([, v]) => JSON.parse(v!)) };
}
export async function restore(): Promise<Data | null> {
  if (web) {
    const pair = await cache("get").catch(() => null);
    if (pair?.[0]) {
      const meta = JSON.parse(pair[0]);
      if (!meta.key) return null;
      needsCatalog = !pair[1];
      return pair[1]
        ? { ...meta, products: JSON.parse(pair[1]) }
        : { ...meta, version: undefined, products: [] };
    }
  }
  const old = await restoreLegacy();
  if (old && web) await persistCatalog(old, true).catch(() => {});
  return old;
}
let needsCatalog = true;
let queue = Promise.resolve();
function persistCatalog(data: Data, refresh: boolean) {
  const { products, ...meta } = data;
  const parts = Math.ceil(products.length / 800);
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (web) {
        const full = refresh || needsCatalog;
        try {
          await cache(
            "save",
            JSON.stringify(meta),
            full ? JSON.stringify(products) : undefined,
          );
          needsCatalog = false;
          if (full) await clearLegacy().catch(() => {});
        } catch (e) {
          needsCatalog = true;
          throw e;
        }
        return;
      }
      const items: [string, string][] = [
        [storage, JSON.stringify({ ...meta, parts })],
      ];
      if (refresh)
        for (let i = 0; i < parts; i++)
          items.push([
            storage + ":" + i,
            JSON.stringify(products.slice(800 * i, 800 * (i + 1))),
          ]);
      await AsyncStorage.multiSet(items);
    });
  return queue;
}
async function clearLocal() {
  await queue.catch(() => {});
  if (web) await cache("clear").catch(() => {});
  await clearLegacy();
}
async function clearLegacy() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(
    keys.filter((k) => k === storage || k.startsWith(storage + ":")),
  );
}
export async function signIn(key: string) {
  const r = await request({ key, products: [], orders: [] });
  const pending: Order[] = JSON.parse(
    (await AsyncStorage.getItem("concept-unsent").catch(() => null)) || "[]",
  );
  if (web) {
    const pair = await cache("get").catch(() => null);
    if (pair?.[0]) {
      const old = JSON.parse(pair[0]);
      for (const row of old.orders || [])
        if (row.dirty && !pending.some((x) => x.id === row.id))
          pending.push(row);
    }
  }
  const data = {
    key,
    products: r.catalog?.products || [],
    time: r.catalog?.time,
    version: r.catalog?.version,
    storeName: r.storeName,
    orders: [
      ...pending,
      ...r.orders.filter((o) => !pending.some((x) => x.id === o.id)),
    ],
  };
  try {
    await persistCatalog(data, true);
  } catch (e) {
    if (!web) throw e;
    return data;
  }
  if (pending.length) await AsyncStorage.removeItem("concept-unsent");
  return data;
}
function CustomerPhoneField({
  value,
  onChange,
}: {
  value?: string;
  onChange: (phone: string) => void;
}) {
  return (
    <TextInput
      style={[s.field, { borderWidth: 1, borderColor: "#e9dcff" }]}
      placeholder="Телефон клиента"
      accessibilityLabel="Телефон клиента"
      keyboardType="phone-pad"
      autoComplete="off"
      maxLength={32}
      value={value ?? ""}
      onChangeText={(text) => onChange(text.replace(/[^0-9+() -]/g, ""))}
    />
  );
}

function Barcode({ code }: { code: string }) {
  const left = [
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
  ];
  const parity = [
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
  ];
  const inv = (v: string) => v.replace(/[01]/g, (c) => (c === "1" ? "0" : "1"));
  const p = code.length === 8 ? "LLLL" : parity[Number(code[0])];
  const digits = code
    .slice(-2 * p.length)
    .split("")
    .map((v) => left[Number(v)]);
  const bits =
    "101" +
    digits
      .slice(0, p.length)
      .map((v, i) => (p[i] === "L" ? v : inv(v).split("").reverse().join("")))
      .join("") +
    "01010" +
    digits.slice(p.length).map(inv).join("") +
    "101";
  return (
    <View style={{ backgroundColor: "white", paddingVertical: 20 }}>
      <View style={{ flexDirection: "row", justifyContent: "center" }}>
        {bits.split("").map((x, i) => (
          <View
            key={i}
            style={{
              width: (100 / (bits.length + 24) + "%") as `${number}%`,
              height: 112,
              backgroundColor: x === "1" ? "black" : "white",
            }}
          />
        ))}
      </View>
      <Text
        style={{
          textAlign: "center",
          letterSpacing: 2,
          fontSize: 19,
          color: "black",
        }}
      >
        {code}
      </Text>
    </View>
  );
}
const money = (n: number) => Math.round(n * 100) / 100 + " ₽";
function amount(d: Product, discount: boolean, qty = 1) {
  const price = d[discount ? 3 : 2];
  return price > 0 ? money(price * qty) : "Уточнить цену на кассе";
}
function totals(o: Order, discount: boolean) {
  const price = discount ? 3 : 2;
  const known = o.lines.filter((l) => l.d[price] > 0);
  const sum = known.reduce((a, l) => a + l.qty * l.d[price], 0);
  return { sum, missing: o.lines.length - known.length };
}
function summary(o: Order) {
  const { sum, missing } = totals(o, o.discount);
  if (!missing) return "Итого " + money(sum);
  if (missing === o.lines.length) return "Итог уточнить на кассе";
  return money(sum) + " + позиции без цены";
}
const purple = "#832aff";
function PaymentLabel({ order }: { order: Order }) {
  if (order.status !== "done" || !order.paymentMethod) return null;
  return (
    <Text style={{ color: "#6820b1", fontSize: 16, fontWeight: "700" }}>
      Оплата · {order.paymentMethod === "cash" ? "Наличные" : "Терминал"}
    </Text>
  );
}
function OrderStatus({ order }: { order: Order }) {
  const [label, color, backgroundColor] = order.paid
    ? ["Чек проведён", "#08683b", "#d9f8e7"]
    : order.status === "hold"
      ? ["Отложено", "#904200", "#fff0d4"]
      : order.status === "done"
        ? ["Ждёт кассу", "#164ea3", "#e0edff"]
        : ["На сборке", "#6922b5", "#f0e4ff"];
  return (
    <View style={[s.row, { flexWrap: "wrap" }]}>
      <Text
        style={{
          color,
          backgroundColor,
          fontSize: 14,
          fontWeight: "700",
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        {label}
      </Text>
      <Text style={{ color: "#70657e", fontSize: 13 }}>{order.date}</Text>
    </View>
  );
}
function ProductPhoto({ path }: { path?: string }) {
  const [failed, fail] = useState(false);
  const url = imageUrl(path, 320);
  return url && !failed ? (
    <Image
      source={{ uri: url }}
      recyclingKey={path}
      cachePolicy="memory-disk"
      onError={() => fail(true)}
      style={{ width: "100%", height: "100%" }}
      contentFit="contain"
    />
  ) : (
    <View style={{ alignItems: "center", gap: 6 }}>
      <Ionicons name="image-outline" size={32} color="#c7b9da" />
      <Text style={{ color: "#867692", fontSize: 12 }}>Нет фото</Text>
    </View>
  );
}
function Grid({
  retry,
  loading,
  products,
  search,
  query,
  scanButton,
  order,
  qty,
  start,
  time,
}: {
  retry: () => void;
  loading: boolean;
  products: Product[];
  search: string;
  query: (v: string) => void;
  scanButton: React.ReactNode;
  order: Order | null;
  qty: (d: Product) => React.ReactNode;
  start: (d: Product) => void;
  time?: string;
}) {
  const [category, setCategory] = useState(""),
    [panel, P] = useState(""),
    [find, F] = useState(""),
    [fav, A] = useState<string[]>([]),
    [liked, L] = useState(false);
  const list = useRef<FlatList<Product>>(null);
  useEffect(() => {
    AsyncStorage.getItem("concept-favorites")
      .then((v) => {
        if (v) A(JSON.parse(v));
      })
      .catch(() => {});
  }, []);
  const clear = () => {
    setCategory("");
    L(false);
  };
  const reset = () => {
    clear();
    query("");
  };
  const categories = useMemo(
    () =>
      Array.from(new Set(products.map((d) => d[9] || "").filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, "ru"),
      ),
    [products],
  );
  const ranked = useMemo(() => [...products].sort((a, b) => (b[10] || 0) - (a[10] || 0)), [products]);
  const searchKeys = useMemo(() => ranked.map(d =>
    [d[0], d[1], d[4], d[6], ...(d[12] ?? [])].join(" ").toLowerCase()
  ), [ranked]);
  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q && !category && !liked) return ranked;
    const favorites = liked ? new Set(fav) : null;
    return ranked.filter((d, i) =>
      (!category || d[9] === category) && (!favorites || favorites.has(d[4])) &&
      (!q || searchKeys[i].includes(q))
    );
  }, [ranked, searchKeys, search, category, liked, fav]);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search, category, liked]);
  const open = (v: string) => {
    F("");
    P(v);
  };
  const chip = (t: string, f: () => void, on = false) => (
    <Pressable
      onPress={f}
      style={[
        s.chip,
        on && { backgroundColor: "#efe3ff", borderColor: purple },
      ]}
    >
      <Text
        numberOfLines={1}
        style={{
          color: on ? purple : "#211e2c",
          fontSize: 13,
          fontWeight: "600",
          flexShrink: 1,
        }}
      >
        {t}
      </Text>
    </Pressable>
  );
  const choices = ["Все категории", "Избранное", ...categories];
  const filtered = !!category || liked;
  return (
    <>
      <View style={s.row}>
        <Pressable
          accessibilityLabel="Категории"
          onPress={() => open("Категории")}
          style={[
            s.chip,
            {
              height: 46,
              width: 46,
              backgroundColor: category ? "#e9d8ff" : "#faf7ff",
            },
          ]}
        >
          <Ionicons name="apps-outline" size={21} color={purple} />
        </Pressable>
        <View
          style={[
            s.row,
            {
              flex: 1,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: "#e1cbff",
              paddingHorizontal: 12,
              backgroundColor: "#fcfaff",
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={purple} />
          <TextInput
            style={{ flex: 1, height: 44, fontSize: 14, color: "#271936" }}
            placeholderTextColor="#88759f"
            placeholder="Название, бренд, артикул"
            value={search}
            onChangeText={query}
          />
          {!!search && (
            <Pressable onPress={() => query("")}>
              <Ionicons name="close-circle" color={purple} size={19} />
            </Pressable>
          )}
        </View>
      </View>
      {scanButton}
      {filtered && (
        <Pressable onPress={clear}>
          <Text numberOfLines={1} style={{ color: purple }}>
            {[category, liked && "Избранное", "Сбросить ×"]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </Pressable>
      )}
      <FlatList
        ref={list}
        numColumns={2}
        style={{ flex: 1 }}
        columnWrapperStyle={{ gap: 9 }}
        initialNumToRender={6}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={(d) => d[4]}
        ListHeaderComponent={
          <Text style={{ color: "#766980", fontSize: 12, marginBottom: 8 }}>
            {products.length && time ? "Цены на " + time : ""}
          </Text>
        }
        ListEmptyComponent={
          <View style={s.box}>
            {products.length ? (
              <>
                <Text>Товары не найдены</Text>
                {chip("Сбросить поиск и фильтры", reset)}
              </>
            ) : loading ? (
              <Skeleton kind="catalog" columns={2} />
            ) : (
              <>
                <Text>
                  Каталог не загрузился. Проверьте подключение к интернету.
                </Text>
                {chip("Загрузить каталог", retry)}
              </>
            )}
          </View>
        }
        renderItem={({ item: d }) => {
          const selected = fav.includes(d[4]),
            count = order?.lines.find((l) => l.d[4] === d[4])?.qty;
          const flag =
            (d[11] || 0) & 1
              ? "Акция"
              : (d[11] || 0) & 2
                ? "Новинка"
                : (d[11] || 0) & 4
                  ? "Снова в наличии"
                  : "";
          return (
            <View style={s.card}>
              <View
                style={{
                  height: 136,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ProductPhoto key={d[8]} path={d[8]} />
                {!!flag && (
                  <Text
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 2,
                      fontSize: 10,
                      color: purple,
                      backgroundColor: "#f3eaff",
                      padding: 4,
                      borderRadius: 9,
                    }}
                  >
                    {flag}
                  </Text>
                )}
                <Pressable
                  accessibilityLabel="Избранное"
                  hitSlop={6}
                  style={{
                    position: "absolute",
                    top: 0,
                    right: 0,
                    backgroundColor: "white",
                    borderRadius: 16,
                    padding: 3,
                  }}
                  onPress={() => {
                    const a = selected
                      ? fav.filter((x) => x !== d[4])
                      : [...fav, d[4]];
                    A(a);
                    void AsyncStorage.setItem(
                      "concept-favorites",
                      JSON.stringify(a),
                    ).catch(() => {});
                  }}
                >
                  <Ionicons
                    name={selected ? "heart" : "heart-outline"}
                    size={19}
                    color={purple}
                  />
                </Pressable>
              </View>
              <Text
                numberOfLines={1}
                style={{ color: "#817b87", fontSize: 11 }}
              >
                {d[1] || "Без бренда"}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 18,
                  color: "#211d2b",
                  minHeight: 36,
                }}
              >
                {d[0]}
              </Text>
              <View style={{ flex: 1 }} />
              {!!d[7] && (
                <Text style={{ color: "#984f25", fontSize: 11 }}>{d[7]}</Text>
              )}
              <Text
                style={{
                  fontSize: 11,
                  alignSelf: "flex-start",
                  fontWeight: "600",
                  paddingHorizontal: 7,
                  paddingVertical: 4,
                  borderRadius: 12,
                  backgroundColor: d[5] ? "#e2f9e9" : "#f2eff5",
                  color: d[5] ? "#127e3f" : "#706478",
                }}
              >
                {d[5] ? "● Остаток " + d[5] + " шт." : "Нет в наличии"}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: "#fcf1f8",
                  paddingVertical: 7,
                  borderRadius: 12,
                }}
              >
                {[2, 3].map((i) => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      borderLeftWidth: i === 3 ? 1 : 0,
                      borderColor: "#e7ceec",
                    }}
                  >
                    <Text
                      style={{
                        color: i === 2 ? "#db1674" : purple,
                        fontSize: 10,
                        textAlign: "center",
                      }}
                    >
                      {i === 2 ? "Розница" : "По карте"}
                    </Text>
                    <Text
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={{
                        color: i === 2 ? "#db1674" : purple,
                        fontSize: 14,
                        fontWeight: "800",
                      }}
                    >
                      {Number(d[i]) > 0 ? money(Number(d[i])) : "Нет цены"}
                    </Text>
                  </View>
                ))}
              </View>
              {count ? (
                qty(d)
              ) : (
                <Pressable onPress={() => start(d)}>
                  <LinearGradient
                    colors={brandFill}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={[
                      s.row,
                      {
                        borderRadius: 24,
                        minHeight: 41,
                        justifyContent: "center",
                      },
                    ]}
                  >
                    <Ionicons name="cart-outline" color="white" size={16} />
                    <Text
                      style={{
                        fontWeight: "700",
                        color: "white",
                        fontSize: 13,
                      }}
                    >
                      В корзину
                    </Text>
                  </LinearGradient>
                </Pressable>
              )}
            </View>
          );
        }}
      />
      <Modal
        transparent
        animationType="fade"
        visible={!!panel}
        onRequestClose={() => P("")}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#24143766",
          }}
        >
          <Pressable style={{ flex: 1 }} onPress={() => P("")} />
          <View
            style={{
              maxHeight: "75%",
              backgroundColor: "white",
              padding: 18,
              paddingBottom: 36,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              gap: 12,
            }}
          >
            <View style={s.row}>
              <Text style={s.title}>{panel}</Text>
              {chip("Закрыть", () => P(""))}
            </View>
            {choices.length > 10 && (
              <TextInput
                placeholder="Найти"
                style={[s.field, { backgroundColor: "#f7f3ff" }]}
                value={find}
                onChangeText={F}
              />
            )}
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={choices.filter((v) =>
                v.toLowerCase().includes(find.trim().toLowerCase()),
              )}
              renderItem={({ item }) => {
                const i = choices.indexOf(item);
                return (
                  <Pressable
                    style={{ paddingVertical: 13 }}
                    onPress={() => {
                      setCategory(i > 1 ? item : "");
                      L(i === 1);
                      P("");
                    }}
                  >
                    <Text style={{ fontSize: 16, color: purple }}>{item}</Text>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

export function Concept({
  initial,
  exit,
}: {
  initial: Data;
  exit: () => void;
}) {
  const ref = useRef(initial),
    busy = useRef(false),
    active = useRef(true);
  const [data, set] = useState(initial),
    [page, go] = useState("catalog"),
    [search, query] = useState(""),
    [scan, camera] = useState(false),
    [index, at] = useState(0),
    [order, edit] = useState<Order | null>(null),
    [notice, msg] = useState(
      web && needsCatalog
        ? "Нет места для офлайн-копии. Не закрывайте страницу до отправки заказов."
        : "",
    ),
    [online, connected] = useState(false);
  const photos = useMemo(
    () => new Map(data.products.map((d) => [d[4], d[8]])),
    [data.products],
  );
  function productHeading(product: Product) {
    return (
      <View style={[s.row, { gap: 12 }]}>
        <View style={{ width: 68, height: 76 }}>
          <ProductPhoto key={product[4]} path={photos.get(product[4])} />
        </View>
        <Text style={[s.name, { flex: 1 }]}>{product[0]}</Text>
      </View>
    );
  }
  const dirty = data.orders.some((o) => o.dirty);
  function save(next: Data) {
    const refresh = next.products !== ref.current.products;
    ref.current = next;
    set(next);
    persistCatalog(next, refresh).catch(() =>
      msg("Не удалось сохранить на телефоне. Проверьте память."),
    );
  }
  const [loadingCatalog, loading] = useState(!initial.products.length);
  async function sync() {
    if (busy.current || !active.current) return;
    busy.current = true;
    try {
      if (!ref.current.products.length) {
        loading(true);
        const fresh = await request({
          key: ref.current.key,
          products: [],
          orders: [],
        });
        if (!active.current) return;
        if (!fresh.catalog?.products?.length) throw Error("Нет каталога");
        save({ ...ref.current, ...fresh.catalog, storeName: fresh.storeName });
        loading(false);
      }
      const sent = ref.current;
      const r = await request(sent);
      if (r.catalog && !r.catalog.products?.length) delete r.catalog;
      if (!active.current) return;
      connected(true);
      if (
        !r.catalog &&
        r.storeName === ref.current.storeName &&
        !ref.current.orders.some((o) => o.dirty) &&
        JSON.stringify(r.orders) === JSON.stringify(ref.current.orders)
      )
        return;
      const local = ref.current.orders
        .filter(
          (o) => o.dirty && !r.orders.some((v) => v.version === o.version),
        )
        .map((o) => {
          const prior = sent.orders.find((v) => v.id === o.id);
          if (r.conflicts.includes(o.id)) {
            const id = randomId();
            msg("Заказ изменён на другой кассе. Ваша копия отложена.");
            setPaymentOpen(false);
            edit(null);
            go("orders");
            return {
              ...o,
              id,
              number: undefined,
              base: undefined,
              paid: false,
              status: "hold" as const,
            };
          }
          return prior && r.orders.some((v) => v.version === prior.version)
            ? {
                ...o,
                base: prior.version,
                number: r.orders.find((v) => v.id === o.id)?.number,
              }
            : o;
        });
      save({
        ...ref.current,
        ...r.catalog,
        storeName: r.storeName,
        orders: [
          ...local,
          ...r.orders.filter((v) => !local.some((o) => o.id === v.id)),
        ],
      });
    } catch (e) {
      connected(false);
      if (e instanceof Error && e.message === "Неверный пароль") {
        active.current = false;
        await queue.catch(() => {});
        const unsent = ref.current.orders.filter((o) => o.dirty);
        if (web && unsent.length) {
          try {
            await cache("save", JSON.stringify({ orders: unsent }), "[]");
            await clearLegacy();
          } catch {
            msg(
              "Не удалось сохранить заказы. Освободите место и повторите вход.",
            );
            return;
          }
        } else {
          if (unsent.length)
            await AsyncStorage.setItem(
              "concept-unsent",
              JSON.stringify(unsent),
            );
          await clearLocal();
        }
        exit();
      }
    } finally {
      loading(false);
      busy.current = false;
    }
  }
  useEffect(() => {
    active.current = true;
    void sync();
    const timer = setInterval(sync, 12000);
    if (web) window.addEventListener("online", sync);
    return () => {
      active.current = false;
      if (web) window.removeEventListener("online", sync);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (dirty) {
      const timer = setTimeout(sync, 550);
      return () => clearTimeout(timer);
    }
  }, [order, dirty]);
  function orderLabel(o: Order) {
    const saved = data.orders.find((v) => v.id === o.id);
    const number = saved?.number ?? o.number;
    if (number) return "№ " + String(number).padStart(8, "0");
    if (saved && (!saved.dirty || saved.base)) return "№ " + o.id;
    return saved ? "Номер после синхронизации" : "Новый заказ";
  }
  function update(o: Order) {
    const prev = ref.current.orders.find((x) => x.id === o.id);
    const next = {
      ...o,
      number: prev?.number ?? o.number,
      date: orderDate(),
      dirty: true,
      base:
        prev?.version === o.version
          ? prev.dirty
            ? prev.base
            : prev.version
          : o.dirty
            ? o.base
            : o.version,
      version: Date.now() + "-" + randomId(),
    };
    edit(next);
    save({
      ...ref.current,
      orders: [next, ...ref.current.orders.filter((x) => x.id !== o.id)],
    });
  }
  function navigate(p: string) {
    navigateAfterPress(() => {
      query("");
      at(0);
      go(p);
    });
  }
  const button = (t: string, f: () => void, main = false, disabled = false) => (
    <Pressable
      disabled={disabled}
      onPress={f}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <LinearGradient
        colors={main ? brandFill : ["#ede3ff", "#f4eaff"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={s.btn}
      >
        <Text
          style={{
            color: main ? "white" : "#7422cb",
            fontWeight: "700",
            textAlign: "center",
          }}
        >
          {t}
        </Text>
      </LinearGradient>
    </Pressable>
  );
  function qty(d: Product) {
    if (!order) return null;
    const line = order.lines.find((l) => l.d[4] === d[4]),
      n = line?.qty || 0;
    function change(q: number) {
      if (order)
        update({
          ...order,
          lines: line
            ? order.lines
                .map((l) => (l === line ? { ...l, qty: q } : l))
                .filter((l) => l.qty > 0)
            : [...order.lines, { d: d.slice(0, 5) as Product, qty: q }],
        });
    }
    return (
      <View style={s.row}>
        <Pressable style={s.step} onPress={() => change(n - 1)} disabled={!n}>
          <Text style={{ fontSize: 21, color: purple }}>−</Text>
        </Pressable>
        <Text style={{ flexShrink: 1, textAlign: "center" }}>{n} шт.</Text>
        <Pressable style={s.step} onPress={() => change(n + 1)}>
          <Text style={{ fontSize: 21, color: purple }}>＋</Text>
        </Pressable>
      </View>
    );
  }
  const list = page === "catalog" || page === "pick";
  const line = order?.lines[index];
  const [paymentOpen, setPaymentOpen] = useState(false);
  const ready = !!order?.name.trim() && !!order.lines.length;
  const [pending, pick] = useState<Product | null>(null),
    [seller, typeSeller] = useState(""),
    [phone, typePhone] = useState(""),
    [scanKey, resetGrid] = useState(0);
  const add = (d: Product) => {
    if (!order || order.status !== "draft" || !order.name.trim()) {
      pick(d);
      typeSeller("");
      typePhone("");
      return;
    }
    const line = order.lines.find((l) => l.d[4] === d[4]);
    update({
      ...order,
      lines: line
        ? order.lines.map((l) => (l === line ? { ...l, qty: l.qty + 1 } : l))
        : [...order.lines, { d: d.slice(0, 5) as Product, qty: 1 }],
    });
  };
  const scanButton = (
    <Pressable
      disabled={page === "edit" && !order?.name.trim()}
      onPress={() => camera(true)}
    >
      <LinearGradient
        colors={brandFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[
          s.row,
          {
            minHeight: 54,
            justifyContent: "center",
            borderRadius: 18,
            opacity: page === "edit" && !order?.name.trim() ? 0.45 : 1,
          },
        ]}
      >
        <Ionicons name="barcode-outline" color="white" size={25} />
        <Text style={{ color: "white", fontSize: 17, fontWeight: "700" }}>
          Отсканировать товар
        </Text>
      </LinearGradient>
    </Pressable>
  );
  const activeOrder =
    order?.status === "draft" && order.name.trim() ? order : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f6f2fc" }}>
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 680,
          alignSelf: "center",
          paddingHorizontal: 10,
          paddingTop: 10,
          paddingBottom: 5,
          gap: 8,
        }}
      >
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>
              {list ? "Каталог" : page === "orders" ? "Корзина" : "Заказ"}
            </Text>
            <Text style={{ color: "#71667e", fontSize: 12 }}>
              {data.storeName || "Концепт"} ·{" "}
              {dirty ? "Ждёт отправки" : online ? "В сети" : "Без сети"}
            </Text>
          </View>
          <Pressable
            disabled={dirty}
            style={[s.chip, { opacity: dirty ? 0.45 : 1 }]}
            onPress={async () => {
              active.current = false;
              await clearLocal();
              exit();
            }}
          >
            <Text style={{ color: purple, fontWeight: "700" }}>Выйти</Text>
          </Pressable>
        </View>
        {!!notice && (
          <Pressable accessibilityRole="button" onPress={() => msg("")}>
            <Text style={{ color: "#ac2547" }}>{notice}</Text>
          </Pressable>
        )}
        {list ? (
          <>
            <Grid
              retry={() => void sync()}
              loading={loadingCatalog}
              key={scanKey}
              products={data.products}
              time={data.time}
              query={query}
              search={search}
              scanButton={scanButton}
              order={activeOrder}
              qty={qty}
              start={add}
            />
            {activeOrder &&
              button(
                "К заказу · " + activeOrder.name + " · " + summary(activeOrder),
                () => navigate("edit"),
                true,
              )}
          </>
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 10, paddingBottom: 40 }}
          >
            {page === "orders" ? (
              <>
                {button(
                  "＋  Собрать заказ",
                  () => {
                    edit({
                      id: randomId(),
                      name: "",
                      lines: [],
                      discount: false,
                      status: "draft",
                      paid: false,
                      date: "",
                      version: "",
                    });
                    navigate("edit");
                  },
                  true,
                )}
                <Text style={s.title}>Все заказы</Text>
                {data.orders.map((o) => (
                  <View style={s.box} key={o.id}>
                    <Text style={s.name}>
                      {orderLabel(o)} · {o.name}
                    </Text>
                    {!!o.customerPhone && (
                      <Text selectable>Телефон клиента · {o.customerPhone}</Text>
                    )}
                    <OrderStatus order={o} />
                    <PaymentLabel order={o} />
                    <Text>
                      {o.discount ? "По карте" : "Розница"} · {summary(o)}
                    </Text>
                    {button(
                      o.status === "done"
                        ? "Открыть штрихкоды"
                        : "Продолжить сборку",
                      () => {
                        edit(
                          o.status === "hold" ? { ...o, status: "draft" } : o,
                        );
                        navigate(o.status === "done" ? "cash" : "edit");
                      },
                    )}
                  </View>
                ))}
              </>
            ) : (
              order && (
                <>
                  {button("Все заказы", () => navigate("orders"))}
                  <Text style={[s.name, { textAlign: "center" }]}>
                    {orderLabel(order).startsWith("№") ? "Заказ " : ""}
                    {orderLabel(order)}
                  </Text>
                  {page === "edit" ? (
                    <>
                      <TextInput
                        style={s.field}
                        placeholder="Имя продавца *"
                        maxLength={24}
                        value={order.name}
                        onChangeText={(v) =>
                          update({ ...order, name: v.replace(/[<>"&]/g, "") })
                        }
                      />
                      <CustomerPhoneField
                        value={order.customerPhone}
                        onChange={(customerPhone) =>
                          update({ ...order, customerPhone })
                        }
                      />
                      <View style={[s.row, { gap: 10, alignItems: "stretch" }]}>
                        {[false, true].map((discount) => {
                          const selected = discount === order.discount;
                          const { sum, missing } = totals(order, discount);
                          const label = discount ? "По карте" : "Розница";
                          const color = selected ? "#7022c5" : "#645673";
                          const amountLabel =
                            missing && missing === order.lines.length
                              ? "Нет цены"
                              : (Math.round(sum * 100) / 100)
                                  .toLocaleString("ru-RU")
                                  .replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1 ") +
                                " ₽";
                          return (
                            <Pressable
                              key={label}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              onPress={() => {
                                if (!selected) update({ ...order, discount });
                              }}
                              style={{
                                flex: 1,
                                minHeight: 70,
                                paddingVertical: 9,
                                paddingHorizontal: 5,
                                borderRadius: 17,
                                justifyContent: "center",
                                alignItems: "center",
                                gap: 4,
                                borderWidth: 2,
                                borderColor: selected ? "#8b37ed" : "#e9dff9",
                                backgroundColor: selected ? "#f0e5ff" : "#fff",
                              }}
                            >
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                {selected && (
                                  <Ionicons
                                    name="checkmark"
                                    size={18}
                                    color={color}
                                  />
                                )}
                                <Text
                                  style={{
                                    fontSize: 14,
                                    color,
                                    fontWeight: "500",
                                  }}
                                >
                                  {label}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontWeight: "800",
                                  fontSize: 20,
                                  textAlign: "center",
                                  color,
                                }}
                              >
                                {amountLabel}
                              </Text>
                              {missing > 0 && missing < order.lines.length && (
                                <Text
                                  style={{
                                    fontSize: 12,
                                    textAlign: "center",
                                    color: "#93491c",
                                  }}
                                >
                                  Без цены · {missing} поз.
                                </Text>
                              )}
                            </Pressable>
                          );
                        })}
                      </View>
                      {button(
                        "Поиск товара",
                        () => navigate("pick"),
                        false,
                        !order.name.trim(),
                      )}
                      {scanButton}
                      {order.lines.map((l) => (
                        <View key={l.d[4]} style={s.box}>
                          {productHeading(l.d)}
                          {l.d[4].startsWith("ref-") && (
                            <Text style={{ color: "#a3412b" }}>
                              На кассе найти по названию
                            </Text>
                          )}
                          {qty(l.d)}
                          <View
                            style={[
                              s.row,
                              {
                                backgroundColor: "#fff1f8",
                                padding: 12,
                                borderRadius: 15,
                                flexWrap: "wrap",
                              },
                            ]}
                          >
                            {l.d[order.discount ? 3 : 2] > 0 && (
                              <Text style={{ color: "#67536d", fontSize: 15 }}>
                                {l.qty} × {amount(l.d, order.discount)}
                              </Text>
                            )}
                            <Text
                              style={{
                                fontWeight: "800",
                                fontSize: 22,
                                color: "#cd1064",
                                flexShrink: 1,
                              }}
                            >
                              {amount(l.d, order.discount, l.qty)}
                            </Text>
                          </View>
                        </View>
                      ))}
                      <Text style={s.title}>{summary(order)}</Text>
                      {button(
                        "Отложить заказ",
                        () => {
                          update({ ...order, status: "hold" });
                          navigate("orders");
                        },
                        false,
                        !order.name.trim(),
                      )}
                      {button(
                        "Завершить корзину",
                        () => setPaymentOpen(true),
                        true,
                        !ready,
                      )}
                    </>
                  ) : page === "cash" && line ? (
                    <>
                      <Text>
                        {order.name} · Товар {index + 1} из {order.lines.length}
                      </Text>
                      <PaymentLabel order={order} />
                      <View style={s.box}>
                        {productHeading(line.d)}
                        {line.d[4].startsWith("ref-") ? (
                          <Text style={{ color: "#a3412b" }}>
                            Нет надёжного штрихкода. Найдите товар на кассе по
                            названию.
                          </Text>
                        ) : (
                          <Barcode code={line.d[4]} />
                        )}
                        <Text style={s.title}>
                          {line.qty} шт. × {amount(line.d, order.discount)}
                        </Text>
                      </View>
                      {button(
                        index + 1 === order.lines.length
                          ? "Сверить итог"
                          : "Следующий товар →",
                        () =>
                          index + 1 === order.lines.length
                            ? navigate("review")
                            : at(index + 1),
                        true,
                      )}
                      {index > 0 && button("Назад", () => at(index - 1))}
                    </>
                  ) : (
                    <>
                      <Text>{order.name}</Text>
                      {!!order.customerPhone && (
                        <Text selectable>
                          Телефон клиента · {order.customerPhone}
                        </Text>
                      )}
                      {order.lines.map((l) => (
                        <Text key={l.d[4]}>
                          {l.d[0]} × {l.qty} ·{" "}
                          {amount(l.d, order.discount, l.qty)}
                        </Text>
                      ))}
                      <Text style={s.title}>{summary(order)}</Text>
                      <PaymentLabel order={order} />
                      {!order.paid &&
                        button(
                          order.paymentMethod
                            ? "Изменить способ оплаты"
                            : "Выбрать способ оплаты",
                          () => setPaymentOpen(true),
                        )}
                      {button("Вернуться к штрихкодам", () => navigate("cash"))}
                      {button(
                        "Чек проведён",
                        () => {
                          update({ ...order, paid: true });
                          navigate("orders");
                        },
                        true,
                        order.paid || !order.paymentMethod,
                      )}
                    </>
                  )}
                </>
              )
            )}
          </ScrollView>
        )}
        <View
          style={[
            s.row,
            { padding: 4, borderRadius: 34, backgroundColor: "white" },
          ]}
        >
          {(["catalog", "orders"] as const).map((v, i) => {
            const selected = i ? !list : list;
            return (
              <Pressable
                key={v}
                onPress={() => navigate(v)}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={selected ? ["#9b29ff", "#6700ed"] : ["#fff", "#fff"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    alignItems: "center",
                    borderRadius: 30,
                    paddingVertical: 6,
                    gap: 2,
                  }}
                >
                  <Ionicons
                    name={i ? "bag-handle-outline" : "grid-outline"}
                    size={22}
                    color={selected ? "white" : "#525580"}
                  />
                  <Text
                    style={{
                      fontWeight: "600",
                      color: selected ? "white" : "#525580",
                      fontSize: 12,
                    }}
                  >
                    {i ? "Корзина" : "Каталог"}
                  </Text>
                </LinearGradient>
              </Pressable>
            );
          })}
        </View>
        {paymentOpen && order && !order.paid && (
          <Modal
            transparent
            visible
            animationType="fade"
            onRequestClose={() => setPaymentOpen(false)}
          >
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "#20163388",
                padding: 16,
              }}
            >
              <View style={[s.box, { width: "100%", maxWidth: 460, gap: 16 }]}>
                <Text style={s.title}>Способ оплаты</Text>
                <Text
                  style={{ fontWeight: "600", color: "#584568", fontSize: 16 }}
                >
                  {summary(order)}
                </Text>
                <View style={s.row}>
                  {(["cash", "terminal"] as const).map((method) => (
                    <Pressable
                      key={method}
                      accessibilityRole="button"
                      onPress={() => {
                        setPaymentOpen(false);
                        update({
                          ...order,
                          status: "done",
                          paymentMethod: method,
                        });
                        if (page === "edit") navigate("cash");
                      }}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: 96,
                        justifyContent: "center",
                        alignItems: "center",
                        gap: 8,
                        borderRadius: 18,
                        backgroundColor: pressed ? "#e6d3ff" : "#f5eeff",
                        borderWidth: 1,
                        borderColor:
                          order.paymentMethod === method ? purple : "#e4d3ff",
                      })}
                    >
                      <Ionicons
                        name={
                          method === "cash" ? "cash-outline" : "card-outline"
                        }
                        color={purple}
                        size={29}
                      />
                      <Text
                        style={{
                          fontWeight: "700",
                          color: "#6820b1",
                          fontSize: 16,
                        }}
                      >
                        {method === "cash" ? "Наличные" : "Терминал"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  onPress={() => setPaymentOpen(false)}
                  style={{ alignItems: "center", paddingVertical: 10 }}
                >
                  <Text style={{ fontWeight: "600", color: "#70657e" }}>
                    Отмена
                  </Text>
                </Pressable>
              </View>
            </View>
          </Modal>
        )}
        {pending && (
          <Modal
            transparent
            visible
            animationType="fade"
            onRequestClose={() => pick(null)}
          >
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                backgroundColor: "#24143766",
                padding: 18,
              }}
            >
              <View style={s.box}>
                <Text style={s.title}>Собрать заказ</Text>
                <Text>{pending[0]}</Text>
                <TextInput
                  autoFocus
                  style={[s.field, { backgroundColor: "#f6f1ff" }]}
                  maxLength={24}
                  placeholder="Имя продавца *"
                  value={seller}
                  onChangeText={(v) => typeSeller(v.replace(/[<>"&]/g, ""))}
                />
                <CustomerPhoneField value={phone} onChange={typePhone} />
                {button(
                  "Добавить в заказ",
                  () => {
                    update({
                      id: randomId(),
                      name: seller.trim(),
                      customerPhone: phone.trim(),
                      lines: [{ d: pending.slice(0, 5) as Product, qty: 1 }],
                      discount: false,
                      status: "draft",
                      paid: false,
                      date: "",
                      version: "",
                    });
                    pick(null);
                  },
                  true,
                  !seller.trim(),
                )}
                {button("Отмена", () => pick(null))}
              </View>
            </View>
          </Modal>
        )}
        {scan && (
          <Scanner
            open
            onClose={() => camera(false)}
            onCode={(v) => {
              camera(false);
              const matches = data.products.filter((p) => matchesCode(p, v));
              if (matches.length > 1) {
                resetGrid((k) => k + 1);
                query(v);
                if (page !== "catalog" || activeOrder) go("pick");
                msg("У нескольких товаров одинаковый штрихкод. Выберите нужный.");
                return;
              }
              const d = matches[0];
              if (!d) {
                msg("Товар не найден");
                return;
              }
              msg("");
              resetGrid((k) => k + 1);
              query(d[4]);
              if (page !== "catalog" || activeOrder) {
                go("pick");
                add(d);
              }
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  step: {
    width: 38,
    height: 41,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#efe5ff",
    borderRadius: 18,
  },
  chip: {
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e9dcff",
  },
  card: {
    width: "49%",
    flexShrink: 1,
    backgroundColor: "white",
    borderRadius: 18,
    padding: 9,
    gap: 6,
    marginBottom: 10,
    shadowColor: "#53356e",
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  title: { fontSize: 23, fontWeight: "800", color: "#271936" },
  name: { fontSize: 17, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  btn: { padding: 13, borderRadius: 18 },
  box: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 20,
    gap: 10,
    marginBottom: 10,
  },
  field: {
    backgroundColor: "white",
    borderRadius: 18,
    padding: 15,
    color: "#241933",
  },
});
