import { brandFill } from "@/brandFill";
import { Skeleton } from "@/components/Skeleton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "@/router";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, imageUrl } from "@/api";
import { NO_LINES, useOrderEdit, type AddedLine } from "@/store/orderEdit";
import { CatalogStoreContext, usePickCatalog, useAngiopharmCatalog } from "@/store/catalog";
import { CatalogBrowser, type CatalogPick } from "@/components/CatalogBrowser";
import { Sheet } from "@/components/iosui/Sheet";
import { ProductQuestionSheet } from "@/components/ProductQuestionSheet";
import { newChatRequestId } from "@/chatRequest";
import { Button, tap } from "@/components/ui";
import { useIOS } from "@/ios";
import type { Product, Variant } from "@/types";
import { angiopharmOrderError, selectionOrderId } from "@/orderProductSelection";
import { TitleBar } from "@/components/iosui/TitleBar";
import { colors, themed } from "@/theme";

const PICK_STORE = { store: usePickCatalog, name: "pick" as const };
const ANGIO_STORE = { store: useAngiopharmCatalog, name: "angiopharm" as const };

/**
 * «Добавить товары» to an order the customer is changing: the full catalogue (same screen as the
 * «Каталог» tab, its own search/filters); «Добавить» puts the product (or one of its variants) into
 * the order's draft; the order screen shows them and saves everything.
 * mode=chat («Добавить товар» in the order chat): the picked products go to the manager as cards in the
 * chat — he adds them to the order with one tap.
 */
export default function OrderAddScreen() {
  const { order, mode, collection: rawCollection } = useLocalSearchParams<{ order: string; mode?: string; collection?: string }>();
  const collection = rawCollection === "angiopharm" ? "angiopharm" : undefined;
  const questionMode = !collection && mode === "question";
  const chat = !!collection || mode === "chat" || questionMode;
  const [questionFor, setQuestionFor] = useState<Product | null>(null);
  const orderId = selectionOrderId(order) ?? NaN;
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const insets = useSafeAreaInsets();
  // every opening starts with a clean search (the «Каталог» tab keeps its own)
  useState(() => (collection ? useAngiopharmCatalog : usePickCatalog).getState().reset());
  const [context, setContext] = useState<{ loading: boolean; error: string | null }>({ loading: !!collection, error: null });
  useEffect(() => {
    if (!collection) return;
    let alive = true;
    setContext({ loading: true, error: null });
    if (!Number.isSafeInteger(orderId) || orderId <= 0) { setContext({ loading: false, error: "Откройте Ангиофарм из нужного заказа." }); return; }
    api.order(orderId).then(o => { if (alive) setContext({ loading: false, error: angiopharmOrderError(o) }); })
      .catch(e => { if (alive) setContext({ loading: false, error: e instanceof Error ? e.message : "Не удалось проверить заказ" }); });
    return () => { alive = false; };
  }, [collection, orderId]);
  const draft = useOrderEdit((s) => (s.orderId === orderId ? s.added : NO_LINES));
  // chat mode: a separate list, the order's edit draft is not touched
  const [picked, setPicked] = useState<AddedLine[]>([]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false), requestIds = useRef(new Map<string, string>());
  const added = chat ? picked : draft;
  const addLine = (oid: number, product: Product, quantity: number, variant?: { name: string; imageUrl: string } | null) => {
    if (sendingRef.current) return;
    if (!chat) return useOrderEdit.getState().add(oid, product, quantity, variant);
    const key = `${product.id}:${variant?.name ?? ""}`;
    setPicked((list) =>
      list.some((l) => l.key === key)
        ? list.map((l) => (l.key === key ? { ...l, quantity: l.quantity + quantity } : l))
        : [...list, { key, product, quantity, variantName: variant?.name ?? null, variantImageUrl: variant?.imageUrl ?? null }]
    );
  };
  /** new quantity of a picked line; below the minimum order it is removed */
  const setLineQty = (key: string, quantity: number, min: number) => {
    if (sendingRef.current) return;
    if (!chat) {
      const s = useOrderEdit.getState();
      return quantity < min ? s.remove(key) : s.setQty(key, quantity);
    }
    setPicked((list) => (quantity < min ? list.filter((l) => l.key !== key) : list.map((l) => (l.key === key ? { ...l, quantity } : l))));
  };

  const [variantFor, setVariantFor] = useState<{ product: Product; variants: Variant[] } | null>(null);
  const [checking, setChecking] = useState<number | null>(null);
  const variantCache = useRef(new Map<number, Variant[]>());
  useEffect(() => {
    setPicked([]);
    requestIds.current.clear();
    setVariantFor(null);
  }, [orderId, collection]);

  const stepOf = (p: Product) => Math.max(1, p.minOrderQty ?? 1);

  const onAdd = async (p: Product) => {
    if (sendingRef.current) return;
    if (questionMode) { setQuestionFor(p); return; }
    if (checking !== null) return;
    let variants = variantCache.current.get(p.id);
    if (!variants) {
      setChecking(p.id);
      try {
        variants = (await api.variants(p.id)).variants ?? [];
      } catch {
        variants = [];
      } finally {
        setChecking(null);
      }
      variantCache.current.set(p.id, variants);
    }
    if (variants.length > 0) setVariantFor({ product: p, variants });
    else addLine(orderId, p, stepOf(p));
  };

  // «− n +» on a card: plain products change by the minimum-order step, products with variants open the variant list
  const onStep = (p: Product, dir: 1 | -1) => {
    const lines = added.filter((l) => l.product.id === p.id);
    const plain = lines.find((l) => !l.variantName);
    if (!plain || lines.length > 1) return void onAdd(p);
    const step = stepOf(p);
    setLineQty(plain.key, plain.quantity + dir * step, step);
  };

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const l of added) m.set(l.product.id, (m.get(l.product.id) ?? 0) + l.quantity);
    return m;
  }, [added]);

  const back = useCallback(() => {
    if (collection) return router.replace(`/order/${orderId}`);
    if (router.canGoBack()) router.back();
    else router.replace(`/order/${orderId}`);
  }, [orderId, collection]);
  const done = async () => {
    tap();
    if (!chat || picked.length === 0) return back();
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      // one card per product: the manager adds each with one tap
      // each card that went out leaves the list, so «Готово» again after an error doesn't send it twice
      for (const l of picked) {
        const requestKey = `${l.key}:${l.quantity}`;
        if (!requestIds.current.has(requestKey)) requestIds.current.set(requestKey, newChatRequestId());
        await api.requestProduct(orderId, { productId: l.product.id, quantity: l.quantity, variantName: l.variantName }, requestIds.current.get(requestKey));
        setPicked((cur) => cur.filter((x) => x.key !== l.key));
        requestIds.current.delete(requestKey);
      }
      back();
    } catch (e) {
      Alert.alert("Не отправлено", e instanceof Error ? e.message : "Попробуйте ещё раз");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };
  const total = added.reduce((s, l) => s + l.quantity, 0);
  const bottomPad = Math.max(insets.bottom, 12);

  // the handlers change every render; the cards re-render only when the picked counts change
  const handlers = useRef({ onAdd, onStep });
  handlers.current = { onAdd, onStep };
  const stableAdd = useCallback((p: Product) => handlers.current.onAdd(p), []);
  const stableStep = useCallback((p: Product, dir: 1 | -1) => handlers.current.onStep(p, dir), []);
  const pick: CatalogPick = useMemo(
    () => ({
      title: collection ? `Ангиофарм · заказ №${orderId}` : questionMode ? "Задать вопрос о товаре" : chat ? "Добавить товар" : "Добавить товары",
      subtitle: collection ? "Выберите товары и количество. Менеджер добавит их в этот заказ после вашей заявки." : undefined,
      onOpen: collection ? stableAdd : undefined,
      questionMode,
      onBack: back,
      counts,
      busyId: checking,
      onAdd: stableAdd,
      onStep: stableStep,
      bottomSpace: bottomPad + 86,
    }),
    [chat, questionMode, collection, orderId, back, counts, checking, bottomPad, stableAdd, stableStep]
  );

  if (collection && (context.loading || context.error)) return <View style={{ flex: 1, padding: 20, gap: 16, backgroundColor: c.bg }}>
    <TitleBar title="Ангиофарм" onBack={() => router.replace(Number.isSafeInteger(orderId) ? `/order/${orderId}` : "/orders")} />
    {context.loading ? <Skeleton kind="summary" /> : <><Text accessibilityRole="alert" style={{ color: c.label, fontSize: 16, lineHeight: 24 }}>{context.error}</Text><Button title="Мои заказы" onPress={() => router.replace("/orders")} /></>}
  </View>;
  return (
    <View testID={collection ? "angiopharm-order-picker" : undefined} style={{ flex: 1 }}>
      <CatalogStoreContext.Provider value={collection ? ANGIO_STORE : PICK_STORE}>
        <CatalogBrowser pick={pick} collection={collection} />
      </CatalogStoreContext.Provider>

      {/* back to the order with what was picked */}
      <View style={[styles.bottom, { paddingBottom: bottomPad, backgroundColor: dark ? "rgba(33,16,50,0.97)" : "rgba(255,255,255,0.97)" }]}>
        <Pressable testID={collection ? "send-to-existing-order" : undefined} disabled={sending} onPress={done} accessibilityRole="button" style={[styles.wrap, { paddingHorizontal: 16 }]}>
          <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.cta}>
            <Ionicons name="checkmark" size={22} color="#fff" />
            {sending ? <ActivityIndicator color="#fff" /> : null}
            <Text style={styles.ctaText}>
              {collection ? (total > 0 ? `В заказ №${orderId} · ${total} шт.` : `Вернуться к заказу №${orderId}`) : chat ? (total > 0 ? `Отправить менеджеру · ${total} шт.` : "Вернуться в чат") : total > 0 ? `Готово · выбрано ${total} шт.` : "Вернуться к заказу"}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>

      {questionFor ? <ProductQuestionSheet key={questionFor.id} product={questionFor} orderId={orderId} onClose={() => setQuestionFor(null)} onSent={back} /> : null}
      <Sheet open={!!variantFor} onClose={() => setVariantFor(null)} title="Выберите вариант">
        {variantFor ? (
          <View style={{ gap: 8, paddingBottom: 8 }}>
            {variantFor.variants.map((v) => {
              const p = variantFor.product;
              const step = stepOf(p);
              const key = `${p.id}:${v.name}`;
              const n = added.find((l) => l.key === key)?.quantity ?? 0;
              const plus = () => {
                tap();
                addLine(orderId, p, step, { name: v.name, imageUrl: v.imageUrl });
              };
              const rowStyle = [styles.variant, { backgroundColor: dark ? "#2B193D" : "#F6F3FB" }];
              const body = (
                <>
                  <Image source={{ uri: imageUrl(v.imageUrl, 160) ?? undefined }} style={styles.variantImg} contentFit="cover" />
                  <Text style={{ flex: 1, color: c.label, fontSize: 15 }} numberOfLines={2}>{v.name}</Text>
                  {n > 0 ? (
                    <View style={styles.vStepper}>
                      <Pressable
                        hitSlop={6}
                        onPress={() => {
                          tap();
                          setLineQty(key, n - step, step);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={n <= step ? `Убрать ${v.name}` : `Уменьшить ${v.name}`}
                      >
                        <Ionicons name="remove-circle-outline" size={28} color={colors.brand} />
                      </Pressable>
                      <Text style={styles.vQty}>{n}</Text>
                      <Pressable hitSlop={6} onPress={plus} accessibilityRole="button" accessibilityLabel={`Добавить ещё ${v.name}`}>
                        <Ionicons name="add-circle" size={28} color={colors.brand} />
                      </Pressable>
                    </View>
                  ) : (
                    <Ionicons name="add-circle" size={28} color={colors.brand} />
                  )}
                </>
              );
              // picked: the row holds its own − / + buttons
              return n > 0 ? (
                <View key={v.id} style={rowStyle}>{body}</View>
              ) : (
                <Pressable key={v.id} onPress={plus} accessibilityRole="button" accessibilityLabel={`Добавить ${v.name}`} style={rowStyle}>
                  {body}
                </Pressable>
              );
            })}
            <Pressable onPress={() => setVariantFor(null)} style={{ alignSelf: "center", padding: 10 }}>
              <Text style={{ color: colors.brand, fontSize: 17, fontWeight: "600" }}>Готово</Text>
            </Pressable>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { width: "100%", maxWidth: 640, alignSelf: "center" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 10 },
  cta: { height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  variant: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, padding: 8 },
  variantImg: { width: 44, height: 44, borderRadius: 10 },
  vStepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  vQty: { color: colors.brand, fontWeight: "800", fontSize: 17, minWidth: 22, textAlign: "center" },
}));
