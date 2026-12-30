import { brandFill } from "@/brandFill";
import { Skeleton } from "@/components/Skeleton";
import { expandBundleRemovals } from "@/perfumeBundle";
import { PRODUCT_REQUEST_STATUSES } from "@/orderProductSelection";
import { OrderAngiopharmCard } from "@/components/OrderAngiopharmCard";
import { OrderPromotionCard } from "@/components/OrderPromotionCard";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable } from "@/components/Pressable";
import {
  Animated, ActivityIndicator, Alert, AppState, Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View,
  type NativeScrollEvent, type NativeSyntheticEvent,
  Share,
} from "react-native";
import { Image } from "expo-image";
import { SHOP_ADDRESS, SHOP_MAP_URL } from "@/shop";
import { stormWatch } from "@/stormWatch";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "@/router";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { Sheet } from "@/components/iosui/Sheet";
import { OrderChangeCard } from "@/components/OrderChangeCard";
import { OrderReviewCard } from "@/components/OrderReviewCard";
import { OrderServiceCard } from "@/components/OrderServiceCard";
import { VoiceComposer } from "@/components/voice/VoiceComposer";
import { VoicePlayer } from "@/components/voice/VoicePlayer";
import { api, ApiError, BASE_URL, imageUrl } from "@/api";
import { dateLong, money, time } from "@/format";
import { orderCache } from "@/orderCache";
import { useCartStore } from "@/store/cart";
import { useAuth } from "@/store/auth";
import { useNotifications } from "@/store/notifications";
import { NO_LINES, useOrderEdit } from "@/store/orderEdit";
import { priceFor, resolveCustomerPriceType } from "@/pricing";
import { ErrorView, tap } from "@/components/ui";
import { BackBar } from "@/components/iosui/BrandHeader";
import { useEmbedded } from "@/embedded";
import { VIOLET_ACTION } from "@/components/TabBar";
import { iosText, useIOS } from "@/ios";
import { statusLook } from "@/orderStatus";
import { OrderDone } from "@/components/OrderDone";
import { markChatSeen, markStatusSeen } from "@/unread";
import { orderTitle, usePageTitle } from "@/pageTitle";
import type { ChatMessage, LineChange, Order, Product, RemovedOrderItem, Variant } from "@/types";
import { colors, themed } from "@/theme";

const PINK = "#e82c87";

type Pending = { key: string; text: string; createdAt: string; failed: boolean; sent?: boolean };

function fileSize(bytes: unknown): string {
  const b = typeof bytes === "number" ? bytes : 0;
  if (b <= 0) return "";
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} КБ`;
  return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;
}

/**
 * Chat attachments are only ever files uploaded to our own /api/uploads/chat/ (same name format the
 * server accepts). Anything else — another host, http://, «..» in the path — is shown as plain text
 * and never loaded or opened, whoever sent it.
 */
const CHAT_FILE = /^\/api\/uploads\/chat\/chat-[0-9]+-[a-z0-9]+\.[a-z0-9]+$/;
function chatFileUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const path = url.startsWith(BASE_URL + "/") ? url.slice(BASE_URL.length) : url;
  return CHAT_FILE.test(path) ? BASE_URL + path : null;
}

/** opens a photo / video / file from the chat in the system viewer */
function openAttachment(url: string) {
  const u = chatFileUrl(url);
  if (u) WebBrowser.openBrowserAsync(u).catch(() => {});
}

/** Messages can be plain text or JSON cards: photo / video / file (both sides), product (manager). */
function MessageBody({ text, color, fromManager }: { text: string; color: string; fromManager: boolean }) {
  try {
    const obj = JSON.parse(text);
    // attachments: from either side, but only files uploaded to our own server
    const fileUrl = chatFileUrl(obj?.url);
    const own = fileUrl !== null;
    if (own && obj._t === "audio") return <VoicePlayer waveform={obj.waveform} uri={fileUrl} duration={Number(obj.duration) || 0} color={color} />;
    if (own && obj._t === "img") {
      return (
        <Pressable onPress={() => openAttachment(obj.url)} accessibilityRole="imagebutton" accessibilityLabel="Фото, открыть">
          <Image source={{ uri: fileUrl }} style={{ width: 200, height: 200, borderRadius: 12 }} contentFit="cover" />
        </Pressable>
      );
    }
    if (own && obj._t === "video") {
      return (
        <Pressable onPress={() => openAttachment(obj.url)} accessibilityRole="button" accessibilityLabel="Видео, смотреть" style={styles.video}>
          <Ionicons name="play-circle" size={54} color="#fff" />
          <Text style={styles.videoText} numberOfLines={1}>
            Видео{fileSize(obj.size) ? ` · ${fileSize(obj.size)}` : ""}
          </Text>
        </Pressable>
      );
    }
    if (own && obj._t === "file") {
      const name = typeof obj.name === "string" ? obj.name : "Файл";
      const ext = (name.split(".").pop() || "").toUpperCase().slice(0, 4);
      return (
        <Pressable onPress={() => openAttachment(obj.url)} accessibilityRole="button" accessibilityLabel={`Файл ${name}, открыть`} style={styles.file}>
          <View style={styles.fileIcon}>
            <Text style={styles.fileExt}>{ext || "FILE"}</Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ color, fontWeight: "600", fontSize: 15 }} numberOfLines={2}>
              {name}
            </Text>
            <Text style={{ color, opacity: 0.7, fontSize: 13, marginTop: 2 }}>{[fileSize(obj.size), "Открыть"].filter(Boolean).join(" · ")}</Text>
          </View>
        </Pressable>
      );
    }
    // «order changed» card (written by the site for the manager's and the customer's edits)
    if (obj?._t === "order-change" && Array.isArray(obj.lines)) return <OrderChangeCard data={obj} color={color} />;
    // «Добавить товар»: the customer's request card (written by the site from the product id)
    if (obj?._t === "product-request" && typeof obj.name === "string") {
      return (
        <View style={{ width: 220, gap: 4 }}>
          <Text style={{ color, fontSize: 13, opacity: 0.75 }}>Прошу добавить в заказ</Text>
          {typeof obj.imagePath === "string" && imageUrl(obj.imagePath, 320)?.startsWith(BASE_URL + "/") ? (
            <Image source={{ uri: imageUrl(obj.imagePath, 320) ?? undefined }} style={{ width: 220, height: 130, borderRadius: 10, backgroundColor: "#fff" }} contentFit="contain" />
          ) : null}
          <Text style={{ fontWeight: "600", color }}>{obj.name}</Text>
          {typeof obj.variantName === "string" && obj.variantName ? <Text style={{ color, opacity: 0.8 }}>{obj.variantName}</Text> : null}
          <Text style={{ color, fontWeight: "700" }}>
            {Number(obj.quantity) || 1} шт.{typeof obj.price === "number" && obj.price > 0 ? ` × ${obj.price <= 0 ? "Цена не установлена" : money(obj.price)}` : ""}
          </Text>
          {obj.added === true ? <Text style={{ color: "#16A34A", fontWeight: "700" }}>✓ Менеджер добавил в заказ</Text> : null}
        </View>
      );
    }
    if (obj?._t === "product-question" && typeof obj.name === "string" && typeof obj.question === "string") {
      return <View style={{ width: 220, gap: 7 }}>
        <Text style={{ color, fontSize: 14, fontWeight: "700" }}>Вопрос о товаре</Text>
        {typeof obj.imagePath === "string" && imageUrl(obj.imagePath, 320)?.startsWith(BASE_URL + "/") ? <Image source={{ uri: imageUrl(obj.imagePath, 320) ?? undefined }} style={{ width: 220, height: 130, borderRadius: 10, backgroundColor: "#fff" }} contentFit="contain" /> : null}
        <Text style={{ color, fontWeight: "600" }}>{obj.name}</Text>
        {obj.variantName ? <Text style={{ color }}>{obj.variantName}</Text> : null}
        <Text style={{ color, fontSize: 15, lineHeight: 21 }}>{obj.question}</Text>
        <Text style={{ color, opacity: 0.75, fontSize: 13 }}>Вопрос отправлен менеджеру</Text>
        {obj.added ? <Text style={{ color: "#16A34A", fontWeight: "700" }}>✓ Менеджер добавил в заказ{obj.addedQuantity ? ` · ${obj.addedQuantity} шт.` : ""}</Text> : null}
      </View>;
    }
    if (fromManager && obj?._t === "product-answer" && typeof obj.product?.name === "string" && typeof obj.answer === "string") {
      return <View style={{ width: 220, gap: 8 }}><View style={{ borderLeftWidth: 3, borderLeftColor: "#b183ef", paddingLeft: 10, gap: 4 }}><Text style={{ color, fontWeight: "700" }}>{obj.product.name}</Text>{obj.product.variantName ? <Text style={{ color }}>{obj.product.variantName}</Text> : null}<Text style={{ color, opacity: 0.8 }}>{obj.question}</Text></View><Text style={{ color, fontSize: 16, lineHeight: 22 }}>{obj.answer}</Text></View>;
    }
    // product cards only from the manager — a customer can't fake them by typing JSON
    if (!fromManager) return <Text style={{ color, fontSize: 16, lineHeight: 21 }}>{text}</Text>;
    if (obj?._t === "product" && typeof obj.name === "string") {
      return (
        <View style={{ width: 210 }}>
          {typeof obj.imagePath === "string" && imageUrl(obj.imagePath)?.startsWith(BASE_URL + "/") ? (
            <Image source={{ uri: imageUrl(obj.imagePath) ?? undefined }} style={{ width: 210, height: 120, borderRadius: 10, backgroundColor: "#fff" }} contentFit="contain" />
          ) : null}
          <Text style={{ fontWeight: "600", marginTop: 6, color }}>{obj.name}</Text>
          {typeof obj.price === "number" ? <Text style={{ color: PINK, fontWeight: "700" }}>{obj.price <= 0 ? "Цена не установлена" : money(obj.price)}</Text> : null}
        </View>
      );
    }
  } catch {
    /* plain text */
  }
  return <Text style={{ color, fontSize: 16, lineHeight: 21 }}>{text}</Text>;
}

/** `id` — when shown beside the orders list on a computer (otherwise from the route) */
/**
 * `split` (computer orders page): the chat is drawn as its own column on the right of the order,
 * not under it.
 */
function OrderTabs({ pos, chat, dark, unread, select, locked }: {
  pos: Animated.Value; chat: boolean; dark: boolean; unread: number; select: (chat: boolean) => void; locked: boolean;
}) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const animation = Animated.timing(pos, { toValue: chat ? 1 : 0, duration: 190, useNativeDriver: Platform.OS !== "web" });
    animation.start();
    return () => animation.stop();
  }, [chat, pos]);
  return (
    <View style={[styles.wrap, { paddingVertical: 10 }]}>
      <View onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: "row", backgroundColor: dark ? "#39234E" : "#F1E4FC", borderRadius: 16 }}>
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "50%",
          transform: [{ translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [0, width / 2] }) }] }}>
          <LinearGradient colors={brandFill} style={{ flex: 1, borderRadius: 16 }} />
        </Animated.View>
        {[false, true].map(isChat => {
          const active = chat === isChat;
          const color = active ? "#fff" : dark ? "#DBBDFF" : "#7324C7";
          return <Pressable key={String(isChat)} accessibilityRole="tab" accessibilityState={{ selected: active, disabled: locked }}
            disabled={locked} onPress={() => !active && select(isChat)}
            style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }}>
            <Ionicons name={isChat ? "chatbubble-ellipses-outline" : "cube-outline"} size={21} color={color} />
            <Text style={{ color, fontSize: 16, fontWeight: "600" }}>{isChat ? "Чат" : "Товары"}</Text>
            {isChat && unread > 0 && !active ? <Text style={{ color: "white", backgroundColor: "#D91468", fontSize: 12,
              minWidth: 20, lineHeight: 20, borderRadius: 10, overflow: "hidden", paddingHorizontal: 4, textAlign: "center", fontWeight: "700" }}>{unread > 99 ? "99+" : unread}</Text> : null}
          </Pressable>;
        })}
      </View>
    </View>
  );
}

export default function OrderScreen({ id: idProp, split = false }: { id?: string; split?: boolean } = {}) {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = idProp ?? params.id;
  // beside the orders list on a computer: no logo / «back» bar — the list is the way back
  const embedded = useEmbedded();
  // deep links can carry anything here — only a positive whole number is an order id
  const orderId = /^[0-9]+$/.test(String(id ?? "")) ? Number(id) : NaN;
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const insets = useSafeAreaInsets();
  const repeat = useCartStore((s) => s.repeat);
  const [order, setOrder] = useState<Order | null>(orderCache.get(orderId) ?? null);
  // the stage on screen is seen: the dot on the order and the «Заказы» badge go out
  useEffect(() => {
    if (order?.status) void markStatusSeen(orderId, order.status);
  }, [orderId, order?.status]);
  usePageTitle(orderTitle(order?.id));
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(true);
  const [chatError, setChatError] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "cancel" | "confirm" | "save">("");
  // changing the order: new quantities, removed lines; added products wait in useOrderEdit
  const [editing, setEditing] = useState(false);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const added = useOrderEdit((st) => (st.orderId === orderId ? st.added : NO_LINES));
  const editStore = useOrderEdit();
  const customer = useAuth((st) => st.customer);
  const [repeating, setRepeating] = useState(false);
  const [reviewFor, setReviewFor] = useState<number | null>(null);
  const [kb, setKb] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null); // name of the file being sent
  // taps that arrive before the re-render (double tap) must not add the order to the cart twice
  const repeatBusy = useRef(false);
  const actionBusy = useRef(false);
  const [chat, setChat] = useState(params.tab === "chat");
  const [unread, setUnread] = useState(0);
  const pos = useRef(new Animated.Value(chat ? 1 : 0)).current;
  const showingChat = split || chat;
  const request = useRef(0);
  const visible = useRef(false);
  const currentChat = useRef(showingChat);
  currentChat.current = showingChat;
  const productOffset = useRef(0);
  const productScroll = useRef<ScrollView>(null);
  const scrollRef = useRef<ScrollView>(null);
  const nearBottom = useRef(true);
  function selectTab(next: boolean) {
    if (split) return scrollRef.current?.scrollToEnd({ animated: true });
    Keyboard.dismiss();
    nearBottom.current = true;
    setChat(next);
  }
  useEffect(() => { setChat(params.tab === "chat"); }, [orderId, params.tab]);
  const lastCount = useRef(0);

  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKb(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  // silent: a background refresh — on a network error the screen keeps what it shows
  const loadOrder = useCallback(async (silent = false) => {
    if (!silent) setError("");
    if (!Number.isFinite(orderId)) {
      setError("Заказ не найден");
      return;
    }
    try {
      const scopeOwner = useAuth.getState().customer?.id;
      const fresh = await api.order(orderId);
      const current = useAuth.getState().customer;
      if (current && current.id === scopeOwner && typeof fresh.angiopharmAccess === "boolean" && current.angiopharmAccess !== fresh.angiopharmAccess) useAuth.setState({ customer: { ...current, angiopharmAccess: fresh.angiopharmAccess } });
      setOrder((prev) => ({ ...(prev ?? {}), ...fresh, items: (fresh.items ?? []).map((it) => {
        const old = prev?.items?.find((x) => x.id === it.id);
        return { ...old, ...it };
      }) }) as Order);
    } catch (e) {
      // not this account's order (or signed out): never keep showing a cached copy
      if (silent && !(e instanceof ApiError && (e.status === 401 || e.status === 403 || e.status === 404))) return;
      if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.status === 404)) {
        orderCache.delete(orderId);
        setOrder(null);
        setError(e.message);
        return;
      }
      if (!orderCache.get(orderId)) setError(e instanceof Error ? e.message : "Ошибка");
    }
  }, [orderId]);

  const loadMessages = useCallback(async () => {
    if (!Number.isFinite(orderId)) {
      setChatLoading(false);
      return false;
    }
    if (!visible.current || AppState.currentState === "background" || showingChat !== currentChat.current) return false;
    try {
      const token = ++request.current;
      if (!showingChat) {
        const result = await api.unreadMessages(orderId);
        if (token === request.current) setUnread(result.unread ?? 0);
        return true;
      }
      const r = await api.messages(orderId);
      if (token !== request.current) return false;
      setUnread(0);
      const list = Array.isArray(r?.messages) ? r.messages : [];
      setMessages((prev) =>
        prev.length === list.length && prev[prev.length - 1]?.id === list[list.length - 1]?.id ? prev : list
      );
      // messages already sent are now in the server list
      setPending((p) => (p.some((x) => x.sent) ? p.filter((x) => !x.sent) : p));
      // the manager's messages are now on screen — the dot on the order and the bell go out
      const lastFromManager = list.reduce<string | null>((a, m) => (m.isFromManager && (!a || Date.parse(m.createdAt) > Date.parse(a)) ? m.createdAt : a), null);
      if (lastFromManager) markChatSeen(orderId, lastFromManager);
      setChatError(false);
      return true;
    } catch {
      setChatError(true);
      return false;
    } finally {
      if (showingChat) setChatLoading(false);
    }
  }, [orderId, showingChat]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  // New messages and order changes come at once through live updates (pushTick below). This timer is
  // only a safety net for a dropped connection: every 20 s, not every 3 s (200 open chats were ~67
  // useless requests a second). Not while the customer is changing the order.
  const editingRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      visible.current = true;
      loadMessages();
      const t = setInterval(() => {
        if (AppState.currentState !== "active") return;
        loadMessages();
        if (!editingRef.current) loadOrder(true);
      }, 20_000);
      return () => { visible.current = false; clearInterval(t); };
    }, [loadMessages, loadOrder])
  );

  // a push arrived while this screen is open (manager wrote / changed the status): reload right away
  const pushTick = useNotifications((st) => st.pushTick);
  useEffect(() => {
    stormWatch("order-reload", () => ({ orderId, pushTick }));
    if (pushTick === 0) return;
    loadMessages();
    if (!editingRef.current) loadOrder(true);
  }, [pushTick, loadMessages, loadOrder]);

  // new replies: scroll down only if the user is already at the bottom (don't disturb reading)
  useEffect(() => {
    if (messages.length > lastCount.current && lastCount.current > 0 && nearBottom.current) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
    lastCount.current = messages.length;
  }, [messages.length]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    nearBottom.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 120;
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/orders"));
  const bg = "transparent";

  if (error || !order) {
    return (
      <View style={{ flex: 1, backgroundColor: bg, paddingTop: insets.top, paddingHorizontal: 16 }}>
        <BackBar onBack={goBack} color={c.label} />
        {error ? <ErrorView message={error} onRetry={() => loadOrder()} /> : <Skeleton kind="order" inset />}
      </View>
    );
  }

  const s = statusLook(order.status, dark);
  // «Добавить товар» in the chat: while the order can still change (not once it is «Заказ оформлен»)
  const canRequest = PRODUCT_REQUEST_STATUSES.includes(order.status);
  // the order was collected and sent to the customer «На проверку»: «Заказ оформлен» waits for his «Подтвердить заказ»
  const needsConfirm = !!order.needsConfirm && !editing;

  const send = async (msg: string, key?: string) => {
    const t = msg.trim();
    if (!t) return;
    const k = key ?? `p${Date.now()}`;
    // show the message right away; it is replaced by the server copy after loading
    setPending((p) => (key ? p.map((x) => (x.key === k ? { ...x, failed: false } : x)) : [...p, { key: k, text: t, createdAt: new Date().toISOString(), failed: false }]));
    if (!key) setText("");
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      await api.sendMessage(orderId, t);
      const ok = await loadMessages();
      // if the list couldn't be refreshed, keep the bubble (as sent) until the next refresh
      setPending((p) => (ok ? p.filter((x) => x.key !== k) : p.map((x) => (x.key === k ? { ...x, sent: true, failed: false } : x))));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setPending((p) => p.map((x) => (x.key === k ? { ...x, failed: true } : x)));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  };

  // ── attachments: photo / video from the gallery or camera, any file ──
  const sendFile = async (file: { uri: string; name: string; mime: string }) => {
    setUploading(file.name);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      const up = await api.uploadChat(file);
      const msg = up.kind === "img" ? JSON.stringify({ _t: "img", url: up.url }) : JSON.stringify({ _t: up.kind, url: up.url, name: up.name, size: up.size });
      await api.sendMessage(orderId, msg);
      await loadMessages();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      Alert.alert("Не отправлено", e instanceof Error ? e.message : "Не удалось отправить файл");
    } finally {
      setUploading(null);
    }
  };

  const fromAsset = (a: ImagePicker.ImagePickerAsset) => {
    const isVideo = a.type === "video";
    const ext = isVideo ? (a.uri.split(".").pop() || "mp4").toLowerCase() : (a.uri.split(".").pop() || "jpg").toLowerCase();
    const name = a.fileName || `${isVideo ? "video" : "photo"}-${Date.now()}.${ext}`;
    const mime = a.mimeType || (isVideo ? (ext === "mov" ? "video/quicktime" : "video/mp4") : ext === "png" ? "image/png" : "image/jpeg");
    return { uri: a.uri, name, mime };
  };

  const attach = async (how: string) => {
    setAttachOpen(false);
    if (how === "product") {
      router.push(`/order-add?order=${orderId}&mode=chat`);
      return;
    }
    // let the sheet close before the system picker opens (iOS can't show two at once)
    if (Platform.OS !== "web") await new Promise((r) => setTimeout(r, 450));
    try {
      if (how === "file") {
        const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
        if (r.canceled || !r.assets?.[0]) return;
        const d = r.assets[0];
        await sendFile({ uri: d.uri, name: d.name || `file-${Date.now()}`, mime: d.mimeType || "application/octet-stream" });
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images", "videos"], quality: 0.8, videoMaxDuration: 120 };
      if (how === "camera") {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) {
          Alert.alert("Нет доступа к камере", "Разрешите доступ к камере в настройках телефона.");
          return;
        }
      }
      const r = how === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets?.[0]) return;
      await sendFile(fromAsset(r.assets[0]));
    } catch (e) {
      Alert.alert("Не получилось", e instanceof Error ? e.message : "Попробуйте ещё раз");
    }
  };

  // repeat with current prices and stock; unavailable items are skipped and listed
  const repeatOrder = async () => {
    if (repeating || repeatBusy.current) return;
    repeatBusy.current = true;
    setRepeating(true);
    try {
      const ids = [...new Set(order.items.map((i) => i.productId))];
      // one request for all products: either the answer is complete (a product missing from it is no
      // longer sold) or there is no answer at all — a network failure was shown as «нет в наличии»
      let fresh: Map<number, Product>;
      try {
        const parts: Product[] = [];
        for (let k = 0; k < ids.length; k += 100) parts.push(...(await api.productsByIds(ids.slice(k, k + 100))).products);
        fresh = new Map(parts.map((p) => [p.id, p]));
      } catch {
        Alert.alert("Нет связи", "Не удалось получить актуальные цены и наличие. Проверьте интернет и попробуйте ещё раз.");
        return;
      }
      const variantIds = new Map<string, Variant>();
      const withVariants = [...new Set(order.items.filter((i) => i.variantName).map((i) => i.productId))];
      await Promise.all(
        withVariants.map((pid) =>
          api
            .variants(pid)
            .then((r) => (r.variants ?? []).forEach((v) => variantIds.set(`${pid}|${v.name}`, v)))
            .catch(() => {})
        )
      );
      const skipped = repeat(order.items, fresh, variantIds);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (skipped.length) {
        Alert.alert(
          skipped.length === order.items.length ? "Товаров нет в наличии" : "Добавлено не всё",
          `Сейчас нет в наличии:\n${skipped.join("\n")}\n\nОстальные товары добавлены по текущим ценам.`,
          [{ text: "В корзину", onPress: () => router.navigate("/cart") }, { text: "OK" }]
        );
      } else {
        router.navigate("/cart");
      }
    } finally {
      repeatBusy.current = false;
      setRepeating(false);
    }
  };

  const cancel = () =>
    Alert.alert("Отменить заказ?", `Заказ №${order.id} будет отменён.`, [
      { text: "Нет", style: "cancel" },
      {
        text: "Отменить заказ",
        style: "destructive",
        onPress: async () => {
          if (actionBusy.current) return;
          actionBusy.current = true;
          setBusy("cancel");
          try {
            await api.cancelOrder(order.id);
            setOrder({ ...order, status: "cancelled" });
            orderCache.set(order.id, { ...order, status: "cancelled" });
          } catch (e) {
            Alert.alert("Ошибка", e instanceof Error ? e.message : "Не удалось отменить");
          } finally {
            actionBusy.current = false;
            setBusy("");
          }
        },
      },
    ]);

  const confirm = async () => {
    if (actionBusy.current) return;
    actionBusy.current = true;
    setBusy("confirm");
    try {
      await api.confirmOrder(order.id);
      setOrder({ ...order, customerConfirmed: true, needsConfirm: false,
        service: order.service?.phase === "confirmation" ? { ...order.service, title: "Вы подтвердили заказ", description: "Спасибо! Менеджер продолжит оформление и согласует с вами оплату и получение." } : order.service,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert("Ошибка", e instanceof Error ? e.message : "Не удалось подтвердить");
    } finally {
      actionBusy.current = false;
      setBusy("");
    }
  };

  editingRef.current = editing;
  const startEdit = () => {
    tap();
    setQty(Object.fromEntries(order.items.map((it) => [it.id, it.quantity])));
    setRemoved(new Set());
    editStore.start(order.id);
    setEditing(true);
  };
  const stopEdit = () => {
    setEditing(false);
    setQty({});
    setRemoved(new Set());
    editStore.clear();
  };
  const priceType = resolveCustomerPriceType(customer);
  const draftTotal =
    order.items.filter((it) => !removed.has(it.id)).reduce((sum, it) => sum + it.price * (qty[it.id] ?? it.quantity), 0) +
    added.reduce((sum, l) => sum + priceFor(l.product, priceType) * l.quantity, 0);
  const draftChanged =
    removed.size > 0 || added.length > 0 || order.items.some((it) => (qty[it.id] ?? it.quantity) !== it.quantity);

  const saveEdit = async () => {
    if (actionBusy.current) return;
    if (!draftChanged) {
      stopEdit();
      return;
    }
    actionBusy.current = true;
    setBusy("save");
    try {
      await api.editOrder(order.id, {
        items: order.items
          .filter((it) => !removed.has(it.id) && (qty[it.id] ?? it.quantity) !== it.quantity)
          .map((it) => ({ id: it.id, quantity: qty[it.id] ?? it.quantity })),
        removeIds: [...removed],
        newItems: added.map((l) => ({ id: l.product.id, quantity: l.quantity, variantName: l.variantName, variantImageUrl: l.variantImageUrl })),
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      stopEdit();
      await loadOrder();
      loadMessages();
    } catch (e) {
      Alert.alert("Не удалось сохранить", e instanceof Error ? e.message : "Попробуйте ещё раз");
    } finally {
      actionBusy.current = false;
      setBusy("");
    }
  };

  const panel = [styles.panel, { backgroundColor: c.cell }, !dark && styles.shadow];

  const bubble = (key: string | number, mine: boolean, body: string, at: string, extra?: ReactNode, automatic = false) => (
    <View key={key} style={[styles.bubble, mine ? [styles.mine, { backgroundColor: c.sentBubble }] : [styles.theirs, { backgroundColor: dark ? "#352044" : "#F2F2F7" }]]}>
      {!mine ? <Text style={styles.from}>{automatic ? "Косметичка · автоматически" : "Менеджер"}</Text> : null}
      <MessageBody text={body} color={c.label} fromManager={!mine} />
      <View style={styles.metaRow}>
        {extra}
        <Text style={[styles.time, { color: c.secondary }]}>{time(at)}</Text>
      </View>
    </View>
  );

  const chatHead = (
      <View style={styles.chatHead}>
              <Ionicons name="chatbubble-ellipses-outline" size={26} color={colors.brand} />
              <Text style={[styles.h, { color: c.label, marginBottom: 0 }]}>Чат с менеджером</Text>
            </View>
  );
  const chatList = (
    <>
            {chatLoading ? (
              <Skeleton kind="chat" />
            ) : chatError && messages.length === 0 ? (
              <Pressable onPress={loadMessages} style={{ alignItems: "center", marginVertical: 14 }}>
                <Text style={[iosText.subhead, { color: c.secondary }]}>Не удалось загрузить сообщения</Text>
                <Text style={[iosText.subhead, { color: colors.brand, marginTop: 4 }]}>Повторить</Text>
              </Pressable>
            ) : messages.length === 0 && pending.length === 0 ? (
              <Text style={[iosText.subhead, { color: c.secondary, textAlign: "center", marginVertical: 14 }]}>Напишите, если есть вопросы по заказу</Text>
            ) : null}
            {messages.map((m) => bubble(m.id, !m.isFromManager, m.text, m.createdAt, undefined, m.automatic))}
            {pending.map((p) =>
              p.failed ? (
                <Pressable key={p.key} onPress={() => send(p.text, p.key)} accessibilityRole="button" accessibilityLabel="Не отправлено. Нажмите, чтобы повторить">
                  {bubble(
                    p.key + "b",
                    true,
                    p.text,
                    p.createdAt,
                    <Text style={{ color: "#FF3B30", fontSize: 12 }}>Не отправлено · повторить</Text>
                  )}
                </Pressable>
              ) : (
                bubble(p.key, true, p.text, p.createdAt, p.sent ? undefined : <ActivityIndicator size="small" color={c.secondary} style={{ transform: [{ scale: 0.7 }] }} />)
              )
            )}
            {uploading ? (
              <View style={[styles.bubble, styles.mine, { backgroundColor: c.sentBubble, flexDirection: "row", alignItems: "center", gap: 8 }]}>
                <ActivityIndicator size="small" color={colors.brand} />
                <Text style={{ color: c.label, flexShrink: 1 }} numberOfLines={1}>
                  Отправка: {uploading}
                </Text>
              </View>
            ) : null}
    </>
  );
  // message input, pinned to the bottom (stays above the keyboard)
  const composer = (
      <View style={[styles.composer, { paddingBottom: kb ? 8 : Math.max(insets.bottom, 8), backgroundColor: split ? "transparent" : dark ? "#211032" : "#fff" }, !dark && !split && styles.composerShadow]}>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 10, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          {canRequest ? <Pressable accessibilityRole="button" accessibilityLabel="Добавить товар в заказ" disabled={!!uploading || voiceOpen} onPress={() => { Keyboard.dismiss(); router.push(`/order-add?order=${orderId}&mode=chat`); }} style={{ flex: 1, minHeight: 54, padding: 10, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#e82c87" }}><Ionicons name="bag-add-outline" size={21} color="#fff" /><Text style={{ color: "#fff", fontWeight: "600", fontSize: 14, flexShrink: 1 }}>Добавить товар в заказ</Text></Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Задать вопрос о товаре" disabled={!!uploading || voiceOpen} onPress={() => { Keyboard.dismiss(); router.push(`/order-add?order=${orderId}&mode=question`); }} style={{ flex: 1, minHeight: 54, padding: 10, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: dark ? "#39234E" : "#F5EBFA" }}><Ionicons name="chatbubble-ellipses-outline" size={21} color={colors.brand} /><Text style={{ color: colors.brand, fontWeight: "600", fontSize: 14, flexShrink: 1 }}>Задать вопрос о товаре</Text></Pressable>
        </View>
        <View style={[styles.wrap, { flexDirection: "row", alignItems: "flex-end", gap: 10 }]}>
          {voiceOpen ? <VoiceComposer dark={dark} onClose={() => setVoiceOpen(false)} onSend={async (file) => {
            const up = await api.uploadChat(file);
            await api.sendMessage(orderId, JSON.stringify({ _t: "audio", url: up.url, name: up.name, size: up.size, duration: file.duration, waveform: file.waveform }));
            await loadMessages();
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
          }} /> : <>
          <Pressable
            onPress={() => {
              tap();
              Keyboard.dismiss();
              setAttachOpen(true);
            }}
            disabled={!!uploading}
            accessibilityRole="button"
            accessibilityLabel="Прикрепить фото, видео или файл"
            style={({ pressed }) => [styles.attach, { backgroundColor: dark ? "#2B193D" : "#F2F2F7", opacity: uploading ? 0.5 : pressed ? 0.7 : 1 }]}
          >
            {uploading ? <ActivityIndicator size="small" color={colors.brand} /> : <Ionicons name="attach" size={26} color={colors.brand} />}
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={split ? "Сообщение…" : "Написать сообщение…"}
            placeholderTextColor={c.secondary}
            style={[styles.input, { backgroundColor: dark ? "#2B193D" : "#F2F2F7", color: c.label }]}
            multiline
            maxLength={2000}
          />
          <Pressable onPress={text.trim() ? () => send(text) : () => { Keyboard.dismiss(); setVoiceOpen(true); }} disabled={!!uploading} accessibilityRole="button" accessibilityLabel={text.trim() ? "Отправить" : "Записать голосовое сообщение"}>
            <LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.send}>
              <Ionicons name={text.trim() ? "paper-plane-outline" : "mic-outline"} size={22} color="#fff" />
            </LinearGradient>
          </Pressable>
          </>}
        </View>
      </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg }} behavior="padding">
      {split ? null : embedded ? <View style={{ height: 16 }} /> : (
      <View style={{ paddingTop: insets.top, paddingHorizontal: 16, backgroundColor: bg }}>
        <View style={styles.wrap}>
          <BackBar onBack={goBack} color={c.label} />
        </View>
      </View>
      )}
      <View style={split ? styles.splitRow : { flex: 1 }}>
      <ScrollView
        key={showingChat && !split ? "chat" : "products"}
        stickyHeaderIndices={split ? undefined : [1]}
        ref={chat && !split ? scrollRef : productScroll}
        onScroll={chat && !split ? onScroll : e => { productOffset.current = e.nativeEvent.contentOffset.y; }}
        onContentSizeChange={() => {
          if (chat && !split && nearBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
        }}
        onLayout={() => {
          if (!chat && productOffset.current > 0) productScroll.current?.scrollTo({ y: productOffset.current, animated: false });
        }}
        style={{ flex: 1 }}
        scrollEventThrottle={64}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.wrap}>
          <Text style={[iosText.largeTitle, { color: c.label, marginTop: 4 }]} accessibilityRole="header">
            Заказ №{order.id}
          </Text>
          <View style={styles.headRow}>
            {/* «Выполнен» gets the big banner below instead of the small pill */}
            {order.status === "exported" ? null : (
              <View style={[styles.status, { backgroundColor: s.bg }]}>
                <Ionicons name={s.icon} size={22} color={s.fg} />
                <Text style={[styles.statusText, { color: s.fg }]}>{order.service?.phase === "checking" ? "В работе у менеджера" : s.label}</Text>
              </View>
            )}
            <Text style={[iosText.subhead, { color: c.secondary }]}>от {dateLong(order.createdAt)}</Text>
          </View>
        </View>
        {split ? null : <View>
          <OrderTabs pos={pos} chat={chat} dark={dark} unread={unread} select={selectTab} locked={voiceOpen || !!uploading} />
        </View>}
        <View style={styles.wrap}>
          {chat && !split ? chatList : <>
          {order.angiopharmAccess && canRequest ? <OrderAngiopharmCard orderId={order.id} /> : null}
          {order.status === "exported" ? <OrderDone /> : null}
          {order.status !== "cancelled" ? <OrderPromotionCard participation={order.promotionParticipation} orderId={order.id} /> : null}
          {order.service && !needsConfirm && !["paused", "done", "cancelled"].includes(order.service.phase) ? <OrderServiceCard service={order.service} onChat={() => selectTab(true)} /> : null}
          {order.status === "no_contact" ? <View style={[panel, { gap: 6 }]}>
            <Text style={[iosText.headline, { color: c.label }]}>Ожидаем связи с вами</Text>
            <Text style={[iosText.subhead, { color: c.secondary }]}>Обработка заказа приостановлена. Напишите менеджеру в чате заказа, чтобы продолжить.</Text>
          </View> : null}

          {needsConfirm ? (
            <View style={[panel, { gap: 10 }]}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                <Ionicons name="alert-circle-outline" size={20} color="#c2410c" />
                <Text style={[iosText.subhead, { color: c.label, flex: 1 }]}>
                  Заказ собран — проверьте его. Всё, что менеджер добавил, изменил или удалил, отмечено у товаров ниже. Подтвердите заказ: без этого он не будет оформлен. Если что-то не так — напишите менеджеру в чат.
                </Text>
              </View>
              <GradientButton title="Подтвердить заказ" icon="checkmark-done" loading={busy === "confirm"} onPress={confirm} />
              <Pressable accessibilityRole="button" accessibilityLabel="Перейти в чат заказа" onPress={() => selectTab(true)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, minHeight: 44 }}>
                <Ionicons name="chatbubble-ellipses-outline" size={19} color={colors.brand} />
                <Text style={{ fontWeight: "600", fontSize: 15, color: colors.brand }}>Написать менеджеру</Text>
              </Pressable>
            </View>
          ) : null}

          {/* the manager collects the order: he calls about the payment and the delivery */}
          {!order.service && !needsConfirm && (order.status === "assembly" || order.status === "consultation" || order.status === "payment") ? (
            // a bright card: the customer must not miss it
            <LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.contactCard}>
              <View style={styles.contactIcon}>
                <Ionicons name="call" size={26} color={colors.brand} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.contactTitle}>Менеджер свяжется с вами</Text>
                <Text style={styles.contactText}>Договоримся об оплате и доставке. Держите телефон рядом.</Text>
              </View>
            </LinearGradient>
          ) : null}

          {!editing && customer ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: reviewFor === orderId }} onPress={() => setReviewFor(v => v === orderId ? null : orderId)} style={{ flexDirection: "row", gap: 8, alignItems: "center", minHeight: 48, marginTop: 10 }}>
              <Ionicons name="star-outline" size={20} color={colors.brand} />
              <Text style={{ color: colors.brand, fontWeight: "600", flex: 1 }}>{reviewFor === orderId ? "Скрыть отзыв" : "Оценить оформление заказа"}</Text>
            </Pressable>
            {reviewFor === orderId ? <OrderReviewCard key={`${customer.id}:${orderId}`} orderId={orderId} /> : null}
          </> : null}

          {/* items */}
          <View style={panel}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={[styles.h, { color: c.label }]}>{editing ? "Изменение заказа" : "Товары в заказе"}</Text>
              {order.editable && !editing ? (
                <Pressable onPress={startEdit} hitSlop={8} accessibilityRole="button" style={styles.editLink}>
                  <Ionicons name="create-outline" size={18} color={colors.brand} />
                  <Text style={{ color: colors.brand, fontSize: 16, fontWeight: "600" }}>Изменить</Text>
                </Pressable>
              ) : null}
            </View>
            {!editing && !order.editable && order.editBlockedReason ? (
              <Text style={[iosText.footnote, { color: c.secondary, marginBottom: 4 }]}>{order.editBlockedReason}</Text>
            ) : null}
            {editing ? (
              <Text style={[iosText.footnote, { color: c.secondary, marginBottom: 4 }]}>
                Измените количество, уберите лишнее или добавьте товары. Менеджер увидит изменения.
              </Text>
            ) : null}
            {order.items.map((it, i) => {
              const img = it.variantImageUrl ? imageUrl(it.variantImageUrl) : imageUrl(it.imagePath, 160);
              const gone = editing && removed.has(it.id);
              const q = editing ? qty[it.id] ?? it.quantity : it.quantity;
              return (
                <Pressable
                  key={it.id}
                  disabled={editing}
                  onPress={() => {
                    tap();
                    router.push(`/product/${it.productId}`);
                  }}
                  accessibilityRole={editing ? undefined : "button"}
                  accessibilityLabel={it.productName}
                  style={({ pressed }) => [styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }, pressed && { opacity: 0.7 }, gone && { opacity: 0.45 }]}
                >
                  <View style={[styles.photo, editing && styles.photoSmall, { backgroundColor: dark ? "#fff" : "#F4F4F7" }]}>
                    {img ? <Image source={{ uri: img }} style={{ width: "88%", height: "88%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={26} color="#AEAEB2" />}
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={{ fontSize: 16, lineHeight: 21, color: c.label, textDecorationLine: gone ? "line-through" : "none" }}>{it.productName}</Text>
                    {it.giftBundleId ? <Text style={{ color: it.giftRole === "gift" ? "#15965b" : colors.brand, fontSize: 13, fontWeight: "700" }}>{it.giftRole === "gift" ? "Подарок · 0 ₽" : "Набор 1+2 · 999 ₽ за три"}</Text> : null}
                    {it.variantName ? <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "600" }}>{it.variantName}</Text> : null}
                    {editing ? (
                      gone ? (
                        <Pressable
                          onPress={() => {
                            tap();
                            setRemoved((r) => {
                              const n = new Set(r);
                              for (const id of expandBundleRemovals(order.items, [it.id])) n.delete(id);
                              return n;
                            });
                          }}
                          accessibilityRole="button"
                          style={styles.restore}
                        >
                          <Ionicons name="arrow-undo-outline" size={16} color={colors.brand} />
                          <Text style={{ color: colors.brand, fontWeight: "600" }}>Вернуть</Text>
                        </Pressable>
                      ) : (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          {it.giftBundleId ? <Text style={{ color: c.label }}>1 шт.</Text> : <Stepper value={q} onChange={(n) => setQty((m) => ({ ...m, [it.id]: n }))} />}
                          <Text style={{ color: c.secondary, fontSize: 14 }}>× {order.hasPendingPrices && it.price <= 0 && !it.giftBundleId ? "Цена не установлена" : money(it.price)}</Text>
                        </View>
                      )
                    ) : (
                      <>
                        <View style={[styles.pricePill, { backgroundColor: dark ? "rgba(139,61,255,0.22)" : "rgba(139,61,255,0.09)" }]}>
                          <Text style={[styles.priceText, order.hasPendingPrices && it.price <= 0 && !it.giftBundleId && { fontSize: 13 }]}>
                            {order.hasPendingPrices && it.price <= 0 && !it.giftBundleId ? "Цена не установлена" : money(it.price)}
                            {it.quantity > 1 ? ` × ${it.quantity}` : ""}
                          </Text>
                        </View>
                        {it.staffChange ? <ManagerBadge ch={it.staffChange} /> : null}
                      </>
                    )}
                  </View>
                  {editing ? (
                    gone ? null : (
                      <Pressable
                        onPress={() => {
                          tap();
                          setRemoved((r) => new Set(expandBundleRemovals(order.items, [...r, it.id])));
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Убрать ${it.productName}`}
                        style={styles.trash}
                      >
                        <Ionicons name="trash-outline" size={22} color="#FF3B30" />
                      </Pressable>
                    )
                  ) : (
                    <Ionicons name="chevron-forward" size={19} color={c.chevron} />
                  )}
                </Pressable>
              );
            })}
            {editing
              ? added.map((l) => {
                  const img = l.variantImageUrl ? imageUrl(l.variantImageUrl) : imageUrl(l.product.images?.[0]?.path, 160);
                  return (
                    <View key={l.key} style={[styles.item, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
                      <View style={[styles.photo, styles.photoSmall, { backgroundColor: dark ? "#fff" : "#F4F4F7" }]}>
                        {img ? <Image source={{ uri: img }} style={{ width: "88%", height: "88%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={26} color="#AEAEB2" />}
                      </View>
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={[styles.badge, { backgroundColor: "rgba(31,138,59,0.12)" }]}>
                          <Text style={[styles.badgeText, { color: "#1f8a3b" }]}>Новый</Text>
                        </View>
                        <Text style={{ fontSize: 16, lineHeight: 21, color: c.label }}>{l.product.name}</Text>
                        {l.variantName ? <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "600" }}>{l.variantName}</Text> : null}
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          <Stepper value={l.quantity} onChange={(n) => editStore.setQty(l.key, n)} />
                          <Text style={{ color: c.secondary, fontSize: 14 }}>× {money(priceFor(l.product, priceType))}</Text>
                        </View>
                      </View>
                      <Pressable
                        onPress={() => {
                          tap();
                          editStore.remove(l.key);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Убрать ${l.product.name}`}
                        style={styles.trash}
                      >
                        <Ionicons name="trash-outline" size={22} color="#FF3B30" />
                      </Pressable>
                    </View>
                  );
                })
              : null}
            {editing ? (
              <Pressable
                onPress={() => {
                  tap();
                  router.push(`/order-add?order=${order.id}`);
                }}
                accessibilityRole="button"
                style={[styles.addRow, { borderColor: dark ? "rgba(200,160,255,0.35)" : "rgba(139,61,255,0.35)" }]}
              >
                <Ionicons name="add-circle-outline" size={22} color={colors.brand} />
                <Text style={{ color: colors.brand, fontSize: 16, fontWeight: "600" }}>Добавить товары</Text>
              </Pressable>
            ) : null}
            {editing ? (
              <View style={[styles.totalRow, { borderTopColor: c.separator, marginTop: 12 }]}>
                <Text style={[iosText.headline, { color: c.label }]}>Будет</Text>
                <Text style={styles.total}>{money(draftTotal)}</Text>
              </View>
            ) : null}
            {editing ? (
              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <Pressable
                  onPress={() => {
                    tap();
                    stopEdit();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.outline, { backgroundColor: c.cell, opacity: pressed ? 0.8 : 1 }]}
                >
                  <Text style={styles.outlineText}>Отмена</Text>
                </Pressable>
                <GradientButton title="Сохранить" icon="checkmark" loading={busy === "save"} onPress={saveEdit} />
              </View>
            ) : null}
            {editing ? null : (
            <>
            {order.promoCode && order.discount ? (
              <View style={[styles.totalRow, { borderTopColor: c.separator }]}>
                <Text style={[iosText.subhead, { color: "#1f8a3b", flex: 1 }]} numberOfLines={1}>
                  Промокод {order.promoCode}
                </Text>
                <Text style={[iosText.subhead, { color: "#1f8a3b" }]}>−{money(order.discount)}</Text>
              </View>
            ) : null}
            {order.bonusesApplied ? (
              <View style={[styles.totalRow, { borderTopColor: c.separator }]}>
                <Text style={[iosText.subhead, { color: colors.brand, flex: 1 }]}>{order.status === "cancelled" ? "В заказе было списано бонусов" : "Списано бонусов"}</Text>
                <Text style={[iosText.subhead, { color: colors.brand }]}>−{money(order.bonusesApplied)}</Text>
              </View>
            ) : null}
            <View style={[styles.totalRow, { borderTopColor: c.separator }]}>
              <Text style={[iosText.headline, { color: c.label }]}>{order.hasPendingPrices ? "Сумма" : "Итого"}</Text>
              <Text style={styles.total}>{order.hasPendingPrices && order.total <= 0 ? "Уточняется" : money(order.total)}</Text>
            </View>
            {order.hasPendingPrices ? <Text style={{ color: c.secondary, marginTop: 8 }}>Предварительная сумма · цены уточняются в 1С</Text> : null}
            {order.bonusesCollected && order.status !== "cancelled" ? (
              <Text style={[iosText.footnote, { color: c.secondary, marginTop: 6 }]}>
                {order.status === "exported" ? "Начислено" : "Начислится после выполнения"}: {order.bonusesCollected.toLocaleString("ru-RU")} бонусов
              </Text>
            ) : null}
            </>
            )}
          </View>

          {/* lines taken out of the order — by the manager or by the customer */}
          {!editing && order.removedItems && order.removedItems.length > 0 ? <RemovedBlock items={order.removedItems} /> : null}

          {order.deliveryType ? (
            <View style={panel}>
              <Text style={[iosText.footnote, { color: c.secondary }]}>{order.deliveryType === "pickup" ? "Заберу в магазине" : "Доставка"}</Text>
              {order.deliveryType === "pickup" ? (
                <Pressable onPress={() => Linking.openURL(SHOP_MAP_URL).catch(() => {})} accessibilityRole="link" accessibilityLabel={`${SHOP_ADDRESS}, открыть на карте`}>
                  <Text style={{ color: colors.brand, fontSize: 16, marginTop: 4, textDecorationLine: "underline" }}>{SHOP_ADDRESS}</Text>
                </Pressable>
              ) : (
                <Text style={{ color: c.label, fontSize: 16, marginTop: 4 }}>{order.deliveryAddress || "Адрес уточнит менеджер"}</Text>
              )}
            </View>
          ) : null}

          {order.comment ? (
            <View style={panel}>
              <Text style={[iosText.footnote, { color: c.secondary }]}>Комментарий</Text>
              <Text style={{ color: c.label, fontSize: 16, marginTop: 4 }}>{order.comment}</Text>
            </View>
          ) : null}

          {/* actions — existing logic (hidden while the order is being changed) */}
          {editing ? null : (
          <View style={styles.actions}>
            <GradientButton title="Повторить" icon="refresh" loading={repeating} onPress={repeatOrder} />
            <Pressable
              onPress={async () => {
                tap();
                // the invoice as a PDF. Website: the same browser with the login cookie. Phones: the site gives
                // a 7-day link that works on its own — to open, or to send (WhatsApp, Telegram, mail…)
                if (Platform.OS === "web") {
                  WebBrowser.openBrowserAsync(`${BASE_URL}/api/orders/${order.id}/invoice-pdf`);
                  return;
                }
                try {
                  const r = await api.invoiceLink(order.id);
                  const link = BASE_URL + (r.pdf ?? r.url);
                  Alert.alert(`Счёт №${order.id}`, "PDF-файл со списком товаров и суммой", [
                    { text: "Открыть", onPress: () => void WebBrowser.openBrowserAsync(link) },
                    { text: "Поделиться", onPress: () => void Share.share(Platform.OS === "ios" ? { url: link } : { message: `Счёт №${order.id}: ${link}` }) },
                    { text: "Отмена", style: "cancel" },
                  ]);
                } catch (e) {
                  Alert.alert("Счёт не открылся", e instanceof Error ? e.message : "Попробуйте ещё раз");
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Счёт"
              style={({ pressed }) => [styles.outline, { backgroundColor: c.cell, opacity: pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="document-text-outline" size={22} color={colors.brand} />
              <Text style={styles.outlineText}>Счёт</Text>
            </Pressable>
          </View>
          )}
          {order.status === "pending" && !editing ? (
            <Pressable onPress={cancel} disabled={busy === "cancel"} style={styles.cancel} accessibilityRole="button">
              {busy === "cancel" ? <ActivityIndicator color="#FF3B30" /> : <Text style={[iosText.body, { color: "#FF3B30" }]}>Отменить заказ</Text>}
            </Pressable>
          ) : null}

          </>}
        </View>
      </ScrollView>
      {split ? (
        <View style={[styles.chatCol, { backgroundColor: c.cell }, !dark && styles.shadow]}>
          <View style={styles.chatColHead}>{chatHead}</View>
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={64}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              if (nearBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
            }}
          >
            {chatList}
          </ScrollView>
          {composer}
        </View>
      ) : null}
      </View>
      {!split && chat ? composer : null}

      <Sheet compact open={attachOpen} onClose={() => setAttachOpen(false)} title="Отправить менеджеру" backgroundColor={c.cell}>
        <View style={{ paddingHorizontal: 14, gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {([
              ["library", "images-outline", "Галерея", "Фото или видео из галереи"],
              ["camera", "camera-outline", "Камера", "Снять фото или видео"],
              ["file", "document-text-outline", "Файл", "Файл (PDF, документ, таблица)"],
            ] as const).map(([value, icon, label, description]) => (
              <Pressable key={value} onPress={() => attach(value)} accessibilityRole="button" accessibilityLabel={description}
                style={{ flex: 1, minHeight: 72, paddingVertical: 10, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: dark ? "#432460" : "#F2E9FF" }}>
                <Ionicons name={icon} size={25} color={dark ? "#D5B4FF" : "#7722DB"} />
                <Text style={{ color: c.label, fontSize: 13, fontWeight: "600", textAlign: "center" }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {canRequest && (
            <Pressable onPress={() => attach("product")} accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}>
              <Text style={{ color: dark ? "#D5B4FF" : "#7722DB", fontWeight: "600", textAlign: "center" }}>Добавить товар из каталога</Text>
            </Pressable>
          )}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

/** − n + for the order edit. */
function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  return (
    <View style={[styles.stepper, { backgroundColor: dark ? "#352044" : "#F2F2F7" }]}>
      <Pressable
        onPress={() => {
          tap();
          onChange(Math.max(1, value - 1));
        }}
        disabled={value <= 1}
        hitSlop={6}
        accessibilityLabel="Меньше"
        style={[styles.stepBtn, { opacity: value <= 1 ? 0.35 : 1 }]}
      >
        <Ionicons name="remove" size={20} color={c.label} />
      </Pressable>
      <Text style={{ minWidth: 28, textAlign: "center", fontSize: 16, fontWeight: "700", color: c.label }}>{value}</Text>
      <Pressable
        onPress={() => {
          tap();
          onChange(value + 1);
        }}
        hitSlop={6}
        accessibilityLabel="Больше"
        style={styles.stepBtn}
      >
        <Ionicons name="add" size={20} color={colors.brand} />
      </Pressable>
    </View>
  );
}

/** «Добавлено менеджером» / «Изменено менеджером · было 2 шт.» under a line. */
function ManagerBadge({ ch }: { ch: LineChange }) {
  const was: string[] = [];
  if (ch.oldQuantity != null) was.push(`${ch.oldQuantity} шт.`);
  if (ch.oldPrice != null) was.push(money(ch.oldPrice));
  if (ch.oldVariant) was.push(ch.oldVariant);
  const added = ch.kind === "added";
  return (
    <View style={[styles.badge, { backgroundColor: added ? "rgba(31,138,59,0.12)" : "rgba(234,88,12,0.12)" }]}>
      <Ionicons name={added ? "add-circle-outline" : "create-outline"} size={14} color={added ? "#1f8a3b" : "#C2410C"} />
      <Text style={[styles.badgeText, { color: added ? "#1f8a3b" : "#C2410C" }]}>
        {added ? "Добавлено менеджером" : `Изменено менеджером${was.length ? ` · было ${was.join(", ")}` : ""}`}
      </Text>
    </View>
  );
}

/** «Удалено из заказа»: what the manager (or the customer) took out. */
function RemovedBlock({ items }: { items: RemovedOrderItem[] }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  return (
    <View style={[styles.panel, { backgroundColor: c.cell }, !dark && styles.shadow]}>
      <Text style={[styles.h, { color: c.label, fontSize: 18 }]}>Удалено из заказа</Text>
      {items.map((r, i) => {
        const img = r.imagePath ? imageUrl(r.imagePath, 160) : null;
        return (
          <View key={i} style={[styles.item, { paddingVertical: 10 }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator }]}>
            <View style={[styles.photo, styles.photoSmall, { backgroundColor: dark ? "#fff" : "#F4F4F7", opacity: 0.5 }]}>
              {img ? <Image source={{ uri: img }} style={{ width: "88%", height: "88%" }} contentFit="contain" /> : <Ionicons name="image-outline" size={22} color="#AEAEB2" />}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontSize: 15, lineHeight: 20, color: c.secondary, textDecorationLine: "line-through" }}>
                {r.productName}
                {r.variantName ? ` · ${r.variantName}` : ""}
              </Text>
              {r.quantity != null ? (
                <Text style={{ fontSize: 13, color: c.secondary }}>
                  {r.quantity} шт.{r.price != null ? ` × ${money(r.price)}` : ""}
                </Text>
              ) : null}
              <View style={[styles.badge, { backgroundColor: r.by === "staff" ? "rgba(255,59,48,0.1)" : "rgba(118,118,128,0.12)" }]}>
                <Ionicons name="trash-outline" size={13} color={r.by === "staff" ? "#D70015" : c.secondary} />
                <Text style={[styles.badgeText, { color: r.by === "staff" ? "#D70015" : c.secondary }]}>
                  {r.by === "staff" ? "Удалено менеджером" : "Удалено вами"}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function GradientButton({ title, icon, onPress, loading }: { title: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; loading?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (loading) return;
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [{ flex: 1, opacity: pressed ? 0.9 : 1 }]}
    >
      <LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.cta}>
        {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name={icon} size={22} color="#fff" />}
        <Text style={styles.ctaText} numberOfLines={1}>
          {title}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

const styles = themed(() => ({
  contactCard: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 22, padding: 18, marginTop: 14, boxShadow: "0 8px 22px rgba(139,61,255,0.35)" },
  contactIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  contactTitle: { color: "#fff", fontSize: 19, fontWeight: "800" },
  contactText: { color: "rgba(255,255,255,0.95)", fontSize: 16, lineHeight: 21, fontWeight: "500" },
  wrap: { width: "100%", maxWidth: 640, alignSelf: "center" },
  shadow: { boxShadow: "0 4px 18px rgba(31,41,55,0.07)" },
  headRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 8 },
  status: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, maxWidth: "100%" },
  statusText: { fontSize: 17, fontWeight: "600", flexShrink: 1 },
  panel: { borderRadius: 22, padding: 16, marginTop: 14 },
  h: { fontSize: 21, fontWeight: "700", marginBottom: 4 },
  item: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  photo: { width: 92, height: 92, borderRadius: 16, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  photoSmall: { width: 64, height: 64, borderRadius: 12 },
  editLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12.5, fontWeight: "600", flexShrink: 1 },
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: 20, paddingHorizontal: 4, height: 38 },
  stepBtn: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  trash: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  restore: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingVertical: 4 },
  addRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", marginTop: 10 },
  pricePill: { alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
  priceText: { color: colors.brand, fontSize: 16, fontWeight: "600" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 2 },
  total: { color: PINK, fontSize: 22, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 12, marginTop: 16 },
  cta: { height: 54, borderRadius: 27, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 12, boxShadow: "0 8px 20px rgba(139,61,255,0.3)" },
  ctaText: { color: "#fff", fontSize: 17, fontWeight: "600", flexShrink: 1 },
  outline: { flex: 1, height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  outlineText: { color: colors.brand, fontSize: 17, fontWeight: "600" },
  cancel: { alignSelf: "center", paddingVertical: 12, paddingHorizontal: 16, marginTop: 4 },
  chatHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  bubble: { maxWidth: "84%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, marginTop: 8 },
  mine: { alignSelf: "flex-end", borderBottomRightRadius: 6 },
  theirs: { alignSelf: "flex-start", borderBottomLeftRadius: 6 },
  from: { color: PINK, fontWeight: "600", fontSize: 12, marginBottom: 2 },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6, marginTop: 3 },
  time: { fontSize: 12 },
  composer: { paddingTop: 10, paddingHorizontal: 16 },
  // computer: order in the middle, its chat as a column on the right
  splitRow: { flex: 1, flexDirection: "row", gap: 16, paddingRight: 4, paddingBottom: 16 },
  chatCol: { width: 380, borderRadius: 22, overflow: "hidden" },
  chatColHead: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  composerShadow: { boxShadow: "0 -4px 18px rgba(31,41,55,0.07)" },
  input: { flex: 1, minHeight: 48, maxHeight: 130, borderRadius: 24, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13, fontSize: 16 },
  attach: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  video: { width: 210, height: 140, borderRadius: 12, backgroundColor: "#1b1030", alignItems: "center", justifyContent: "center", gap: 4 },
  videoText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  file: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 240 },
  fileIcon: { width: 44, height: 44, borderRadius: 10, backgroundColor: "rgba(139,61,255,0.16)", alignItems: "center", justifyContent: "center" },
  fileExt: { color: colors.brand, fontSize: 11, fontWeight: "800" },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", boxShadow: "0 6px 14px rgba(139,61,255,0.35)" },
}));
