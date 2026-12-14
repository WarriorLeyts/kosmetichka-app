import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { sha256 } from "js-sha256";
import { Scanner } from "./components/Scanner";

type Product = [
  string,
  string,
  number,
  number,
  string,
  number?,
  string?,
  string?,
];
type Order = {
  id: number;
  name: string;
  lines: { d: Product; qty: number }[];
  discount: boolean;
  status: "draft" | "hold" | "done";
  paid: boolean;
  date: string;
  version: string;
  base?: string;
  dirty?: boolean;
};
type Data = {
  key: string;
  products: Product[];
  orders: Order[];
  time?: string;
  version?: string;
};
type Result = {
  orders: Order[];
  catalog?: Pick<Data, "products" | "time" | "version">;
  conflicts: number[];
};
const storage = "concept-team-1";
const randomId = () => Math.floor(Math.random() * 900000000) + 100000000;
async function request(data: Data): Promise<Result> {
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 45000);
  try {
    const res = await fetch("https://team.kosmetichka-opt.ru/concept/sync", {
      method: "POST",
      credentials: "omit",
      headers: { "X-Concept": data.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        fullCatalog: true,
        allowIncomplete: true,
        version: data.version,
        pending: data.orders.filter((o) => o.dirty),
      }),
      signal: abort.signal,
    });
    if (res.status === 401) throw Error("Неверный пароль");
    if (!res.ok) throw Error("Не удалось обновить заказы");
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
export async function restore(): Promise<Data | null> {
  const value = await AsyncStorage.getItem(storage);
  if (!value) return null;
  const meta = JSON.parse(value);
  if (!meta.parts) return meta;
  const rows = await AsyncStorage.multiGet(
    Array.from({ length: meta.parts }, (_, i) => storage + ":" + i),
  );
  if (rows.some(([, v]) => !v)) throw Error("Не удалось восстановить каталог");
  return { ...meta, products: rows.flatMap(([, v]) => JSON.parse(v!)) };
}
let queue = Promise.resolve();
function persistCatalog(data: Data, refresh: boolean) {
  const { products, ...meta } = data;
  const parts = Math.ceil(products.length / 800);
  queue = queue
    .catch(() => {})
    .then(async () => {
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
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(
    keys.filter((k) => k === storage || k.startsWith(storage + ":")),
  );
}
export async function signIn(password: string) {
  const key = sha256(password.trim()),
    r = await request({ key, products: [], orders: [] });
  const data = {
    key,
    products: r.catalog?.products || [],
    time: r.catalog?.time,
    version: r.catalog?.version,
    orders: r.orders,
  };
  await persistCatalog(data, true);
  return data;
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
function summary(o: Order) {
  const price = o.discount ? 3 : 2;
  const known = o.lines.filter((l) => l.d[price] > 0);
  const sum = known.reduce((a, l) => a + l.qty * l.d[price], 0);
  if (known.length === o.lines.length) return "Итого " + money(sum);
  if (!known.length) return "Итог уточнить на кассе";
  return money(sum) + " + позиции без цены";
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
    [notice, msg] = useState(""),
    [online, connected] = useState(false);
  const dirty = data.orders.some((o) => o.dirty);
  function save(next: Data) {
    const refresh = next.products !== ref.current.products;
    ref.current = next;
    set(next);
    persistCatalog(next, refresh).catch(() =>
      msg("Не удалось сохранить на телефоне. Проверьте память."),
    );
  }
  async function sync() {
    if (busy.current || !active.current) return;
    busy.current = true;
    const sent = ref.current;
    try {
      const r = await request(sent);
      if (!active.current) return;
      connected(true);
      if (
        !r.catalog &&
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
            msg(
              "Заказ изменён на другой кассе. Ваша копия отложена под № " + id,
            );
            edit(null);
            go("orders");
            return {
              ...o,
              id,
              base: undefined,
              paid: false,
              status: "hold" as const,
            };
          }
          return prior && r.orders.some((v) => v.version === prior.version)
            ? { ...o, base: prior.version }
            : o;
        });
      save({
        ...ref.current,
        ...r.catalog,
        orders: [
          ...local,
          ...r.orders.filter((v) => !local.some((o) => o.id === v.id)),
        ],
      });
    } catch (e) {
      connected(false);
      if (e instanceof Error && e.message === "Неверный пароль") {
        active.current = false;
        await clearLocal();
        exit();
      }
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    active.current = true;
    void sync();
    const timer = setInterval(sync, 12000);
    return () => {
      active.current = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (dirty) {
      const timer = setTimeout(sync, 550);
      return () => clearTimeout(timer);
    }
  }, [order, dirty]);
  function update(o: Order) {
    const prev = ref.current.orders.find((x) => x.id === o.id);
    const next = {
      ...o,
      date: new Date().toLocaleString("ru-RU"),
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
    query("");
    at(0);
    go(p);
  }
  const button = (t: string, f: () => void, main = false, disabled = false) => (
    <Pressable
      disabled={disabled}
      onPress={f}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <LinearGradient
        colors={main ? ["#8436ff", "#e72590"] : ["#ede3ff", "#f4eaff"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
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
        {button("−", () => change(n - 1), false, !n)}
        <Text>{n} шт.</Text>
        {button("＋", () => change(n + 1))}
      </View>
    );
  }
  const list = page === "catalog" || page === "pick";
  const line = order?.lines[index];
  const ready = !!order?.name.trim() && !!order.lines.length;
  const scanButton = button(
    "▥   Отсканировать товар",
    () => camera(true),
    true,
    page === "edit" && !order?.name.trim(),
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f6f2fc" }}>
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 680,
          alignSelf: "center",
          padding: 14,
          gap: 10,
        }}
      >
        <View style={s.row}>
          <Text style={s.title}>Концепт</Text>
          <Text>
            {dirty ? "Ждёт отправки" : online ? "В сети" : "Без сети"}
          </Text>
          {button(page === "catalog" ? "Корзина" : "Каталог", () =>
            navigate(page === "catalog" ? "orders" : "catalog"),
          )}
        </View>
        {!!notice && (
          <Text onPress={() => msg("")} style={{ color: "#ac2547" }}>
            {notice}
          </Text>
        )}
        {list ? (
          <>
            <TextInput
              style={s.field}
              placeholder="Название, бренд, штрихкод"
              value={search}
              onChangeText={query}
            />
            {scanButton}
            <Text>
              {data.time ? "Цены на " + data.time : "Каталог пока пуст"}
            </Text>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={data.products.filter((d) =>
                [d[0], d[1], d[4], d[6]]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )}
              keyExtractor={(d) => d[4]}
              renderItem={({ item: d }) => (
                <View style={s.box}>
                  <Text>{d[1]}</Text>
                  <Text style={s.name}>{d[0]}</Text>
                  <View style={s.row}>
                    <Text style={{ color: "#d51978" }}>
                      Розница{"\n"}
                      {d[2] > 0 ? money(d[2]) : "Нет цены"}
                    </Text>
                    <Text style={{ color: "#7422cb" }}>
                      Скидка по карте{"\n"}
                      {d[3] > 0 ? money(d[3]) : "Нет цены"}
                    </Text>
                  </View>
                  {d[5] !== undefined && (
                    <Text style={{ color: "#625471" }}>
                      Концепт · {d[5] > 0 ? d[5] + " шт." : "Нет в наличии"}
                    </Text>
                  )}
                  {!!d[7] && <Text style={{ color: "#a3412b" }}>{d[7]}</Text>}
                  {page === "pick" && qty(d)}
                </View>
              )}
            />
            {page === "pick" && order
              ? button(
                  "К заказу · " + summary(order),
                  () => navigate("edit"),
                  true,
                )
              : button(
                  "Выйти",
                  async () => {
                    active.current = false;
                    await clearLocal();
                    exit();
                  },
                  false,
                  dirty,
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
                      № {o.id} · {o.name}
                    </Text>
                    <Text>
                      {o.paid
                        ? "Чек проведён"
                        : o.status === "hold"
                          ? "Отложен"
                          : o.status === "done"
                            ? "Ждёт кассу"
                            : "В сборке"}{" "}
                      · {o.date}
                    </Text>
                    <Text>
                      {o.discount ? "По карте" : "Розница"} · {summary(o)}
                    </Text>
                    {button(
                      o.status === "done"
                        ? "Открыть штрихкоды"
                        : "Продолжить сборку",
                      () => {
                        edit(o);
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
                  <Text style={s.name}>Заказ № {order.id}</Text>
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
                      <View style={s.row}>
                        {button(
                          "Розница",
                          () => update({ ...order, discount: false }),
                          !order.discount,
                        )}
                        {button(
                          "По карте",
                          () => update({ ...order, discount: true }),
                          order.discount,
                        )}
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
                          <Text style={s.name}>{l.d[0]}</Text>
                          {l.d[4].startsWith("ref-") && (
                            <Text style={{ color: "#a3412b" }}>На кассе найти по названию</Text>
                          )}
                          {qty(l.d)}
                          <Text>
                            {amount(l.d, order.discount, l.qty)}
                          </Text>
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
                        () => {
                          update({ ...order, status: "done" });
                          navigate("cash");
                        },
                        true,
                        !ready,
                      )}
                    </>
                  ) : page === "cash" && line ? (
                    <>
                      <Text>
                        {order.name} · Товар {index + 1} из {order.lines.length}
                      </Text>
                      <View style={s.box}>
                        <Text style={s.name}>{line.d[0]}</Text>
                        {line.d[4].startsWith("ref-") ? (
                          <Text style={{ color: "#a3412b" }}>
                            Нет надёжного штрихкода. Найдите товар на кассе по названию.
                          </Text>
                        ) : (
                          <Barcode code={line.d[4]} />
                        )}
                        <Text style={s.title}>
                          {line.qty} шт. ×{" "}
                          {amount(line.d, order.discount)}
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
                      {order.lines.map((l) => (
                        <Text key={l.d[4]}>
                          {l.d[0]} × {l.qty} ·{" "}
                          {amount(l.d, order.discount, l.qty)}
                        </Text>
                      ))}
                      <Text style={s.title}>{summary(order)}</Text>
                      {button("Вернуться к штрихкодам", () => navigate("cash"))}
                      {button(
                        "Чек проведён",
                        () => {
                          update({ ...order, paid: true });
                          navigate("orders");
                        },
                        true,
                        order.paid,
                      )}
                    </>
                  )}
                </>
              )
            )}
          </ScrollView>
        )}
        {scan && (
          <Scanner
            open
            onClose={() => camera(false)}
            onCode={(v) => {
              camera(false);
              const d = data.products.find(
                (p) => p[4] === v || p[4] === "0" + v,
              );
              if (!d) {
                msg("Товар не найден");
                return;
              }
              msg("");
              query(d[4]);
              if (page !== "catalog") {
                go("pick");
                if (order) {
                  const line = order.lines.find((l) => l.d[4] === d[4]);
                  update({
                    ...order,
                    lines: line
                      ? order.lines.map((l) =>
                          l === line ? { ...l, qty: l.qty + 1 } : l,
                        )
                      : [
                          ...order.lines,
                          { d: d.slice(0, 5) as Product, qty: 1 },
                        ],
                  });
                }
              }
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 21, fontWeight: "800", color: "#271936" },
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
