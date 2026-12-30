import { ResumeUpdates } from "@/components/AppUpdateInfo";
import { useAnimatedValue } from "@/useAnimatedValue";
import { CartFlights } from "@/components/CartFlight";
import { loadProofDraft } from "@/proofs/storage";
import { AssortmentPicker } from "@/components/AssortmentPicker";
import "@/webAlert";
import "@/webIOS";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { Animated, AppState, Platform, StyleSheet, Text, View } from "react-native";
import { useReduceMotion } from "@/useReduceMotion";
import { disabled } from "@/debugFlags";
import { router } from "@/router";
import { Stack, usePathname, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { useAuth } from "@/store/auth";
import { startCartSync } from "@/cartSync";
import { startFavoritesSync } from "@/favoritesSync";
import { onLiveHint, startLive, stopLive } from "@/live";
import { installCrashReporter, reportError, setCrashScreen } from "@/crash";
import { listenPush, registerPush } from "@/push";
import { useNotifications } from "@/store/notifications";
import { ErrorScreen } from "@/components/ErrorScreen";
import { colors, useTheme } from "@/theme";
import { PageLayout } from "@/components/PageBackdrop";
import { AnimatedSplash } from "@/components/AnimatedSplash";
import { DesktopHeader } from "@/components/DesktopHeader";
import { PromoStrip } from "@/components/promo/PromoStrip";
import { startPromo, usePromo } from "@/promo";
import { InstallPrompt } from "@/components/InstallPrompt";
import { StorageNotice } from "@/components/StorageNotice";
import { stormWatch } from "@/stormWatch";
import { useDesktop } from "@/useDesktop";
import { titleForPath, usePageTitle } from "@/pageTitle";
import { WinterFrame } from "@/components/WinterDecor";

installCrashReporter();

/** A screen crashed while rendering: report it and offer «Повторить» instead of a blank app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, true);
  }, [error]);
  return <ErrorScreen onRetry={retry} />;
}

// In Expo Go don't hold the splash: Expo Go shows its own developer-menu intro right after
// the app loads, and a splash kept on screen at that moment pushes that intro under the app
// (it then blocks all taps). In the real app (APK) the splash waits for the login check as before.
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
if (!inExpoGo) SplashScreen.preventAutoHideAsync().catch(() => {});

// diagnostics for the Expo Go build only: is JS alive, do touches reach it, any hidden errors
if (inExpoGo) {
  let n = 0;
  setInterval(() => console.log(`[kos] alive ${++n}`), 3000);
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, f?: boolean) => void; setGlobalHandler: (h: (e: unknown, f?: boolean) => void) => void } };
  const prev = g.ErrorUtils?.getGlobalHandler();
  g.ErrorUtils?.setGlobalHandler((e, fatal) => {
    console.log(`[kos] ERROR ${fatal ? "fatal " : ""}${e instanceof Error ? e.message + " " + e.stack : String(e)}`);
    prev?.(e, fatal);
  });
}

/** Debug build «app» off: a single button counter — checks that taps work in Expo Go at all. */
function TouchTest() {
  const [n, setN] = useState(0);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" }}>
      <Pressable onPress={() => setN((x) => x + 1)} style={{ backgroundColor: "#8b3dff", padding: 30, borderRadius: 20 }}>
        <Text style={{ color: "#fff", fontSize: 28 }}>TAP TEST {n}</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  if (disabled("app")) return <TouchTest />;
  return <AppRoot />;
}

function AppRoot() {
  // push: listen for taps from the start; register this phone once signed in
  const customerId = useAuth((s) => s.customer?.id);
  useEffect(() => {
    listenPush();
  }, []);
  useEffect(() => {
    if (!customerId) return;
    // after the launch animation, so the system permission dialog doesn't cover it
    const t = setTimeout(
      () =>
        registerPush({
          promoAsked: (yes) => {
            const c = useAuth.getState().customer;
            if (c && yes) useAuth.getState().setCustomer({ ...c, pushPromo: true });
          },
        }),
      4000
    );
    useNotifications.getState().refresh();
    // live hints: an order changed → the open order / list reloads at once; a new notification → the bell
    startLive();
    const offLive = onLiveHint((h) => {
      if (h.t === "order") useNotifications.getState().bump();
      if (h.t === "notify") useNotifications.getState().refresh();
    });
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") useNotifications.getState().refresh();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
      offLive();
      stopLive();
    };
  }, [customerId]);

  const desktop = useDesktop();
  const refresh = useAuth((s) => s.refresh);
  const loading = useAuth((s) => s.loading);
  const proofResumeChecked = useRef(false);
  useEffect(() => {
    if (loading || proofResumeChecked.current) return;
    proofResumeChecked.current = true;
    void loadProofDraft().then(draft => {
      const id = useAuth.getState().customer?.id;
      if (draft && (id === draft.customerId || !id && draft.registration)) router.replace("/proofs");
    }).catch(() => {});
  }, [loading, customerId]);
  // re-mount the whole UI when the theme changes so every screen re-reads the palette
  const mode = useTheme((s) => s.mode);
  // the promotion's colour (admin panel → Акция) also re-mounts it (src/promo.ts)
  const accentKey = usePromo((s) => s.accentKey);
  // website: the page under the app (behind the iPhone status bar / home indicator, bounce) in the theme's colour, not white
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.style.backgroundColor = colors.bg;
    if (document.body) document.body.style.backgroundColor = colors.bg;
  }, [mode, accentKey]);
  // Inter is the Android stand-in for Apple's SF Pro in iOS-style screens (iPhone uses the system font)
  useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  useEffect(() => {
    refresh();
  }, [refresh]);
  // one cart and one list of favourites for the account on the site and in the apps (src/cartSync.ts, src/favoritesSync.ts)
  useEffect(() => {
    startCartSync();
    startFavoritesSync();
    startPromo();
  }, []);
  // the whole app mounting again and again (a loop) is reported with the theme / size (src/stormWatch.ts)
  useEffect(() => {
    stormWatch("root-mount", () => ({ mode: useTheme.getState().mode, desktop }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    stormWatch("theme-change", () => ({ mode }));
  }, [mode]);

  // the system splash goes once the account is known and the launch animation has its first frame
  const [splashReady, setSplashReady] = useState(false);
  const onSplashReady = useCallback(() => setSplashReady(true), []);
  useEffect(() => {
    if (!loading && splashReady && !inExpoGo) SplashScreen.hideAsync().catch(() => {});
  }, [loading, splashReady]);

  // Never keep the splash forever if the network is slow
  useEffect(() => {
    if (inExpoGo) return;
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, []);

  return (
    <SafeAreaProvider
      onTouchStart={inExpoGo ? () => console.log("[kos] touch") : undefined}
    >
      <CartFlights>
      {Platform.OS !== "web" && <ResumeUpdates />}
      <StatusBar style={colors.statusBar} />
      <RouteHeader key={`dh-${mode}-${accentKey}`} desktop={desktop} />
      <Stack
        key={`${mode}-${accentKey}`}
        screenLayout={disabled("layout") ? undefined : ({ children, route }) => <PageLayout winterModal={Platform.OS !== "web" && ["filters", "scanner"].includes(route.name)}>{children}</PageLayout>}
        screenOptions={{
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "800", fontSize: 17 },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: mode === "dark" ? "#1C0F2C" : "#FFFFFF" },
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: "Назад",
          // smooth slide between screens
          animation: "slide_from_right",
        }}
      >
        {/* screens with their own top bar: the system header is off here, never toggled from inside
            a screen — on iOS toggling it on a modal re-creates the screen (typing was lost) */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={{ title: "", headerShown: false }} />
        <Stack.Screen name="order/[id]" options={{ title: "Заказ", headerShown: false }} />
        <Stack.Screen name="order-success" options={{ title: "Спасибо за заказ!", headerShown: false }} />
        <Stack.Screen name="filters" options={{ title: "Фильтры", presentation: "modal" }} />
        <Stack.Screen name="scanner" options={{ title: "Сканер штрихкода", presentation: "fullScreenModal", headerShown: false }} />
        <Stack.Screen name="login" options={{ title: "Вход", presentation: "modal", headerShown: false }} />
        <Stack.Screen name="register" options={{ title: "Регистрация", headerShown: false }} />
        <Stack.Screen name="proofs" options={{ title: "Отправка заявки", headerShown: false }} />
        <Stack.Screen name="signup-survey" options={{ title: "Ещё 2 вопроса", headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="forgot" options={{ title: "Восстановление пароля", headerShown: false }} />
        <Stack.Screen name="perfume-offer" options={{ title: "1+2 в подарок", headerShown: false }} />
        <Stack.Screen name="loyalty-order" options={{ title: "Оформить карту", headerShown: false }} />
        <Stack.Screen name="loyalty-add" options={{ title: "Добавить карту", headerShown: false }} />
        <Stack.Screen name="wholesale-request" options={{ title: "Заявка на опт", headerShown: false }} />
        <Stack.Screen name="wait-request" options={{ title: "Сообщить о поступлении", headerShown: false }} />
        <Stack.Screen name="request-product" options={{ title: "Пожелание о товаре", headerShown: false }} />
        <Stack.Screen name="waitlist" options={{ title: "Лист ожидания", headerShown: false }} />
        <Stack.Screen name="angiopharm" options={{ title: "Ангиофарм", headerShown: false }} />
        <Stack.Screen name="order-add" options={{ title: "Добавить в заказ", headerShown: false }} />
        <Stack.Screen name="favorites" options={{ title: "Избранное", headerShown: false }} />
        <Stack.Screen name="edit-profile" options={{ title: "Мои данные", headerShown: false }} />
        <Stack.Screen name="info" options={{ title: "", headerShown: false }} />
        <Stack.Screen name="notifications" options={{ title: "Уведомления", headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ title: "Удалить аккаунт", headerShown: false }} />
      </Stack>
      <RouteWinter />
      <AssortmentPicker />
      <ThemeFade mode={mode} />
      <StorageNotice />
      {inExpoGo || desktop ? null : <AnimatedSplash onReady={onSplashReady} />}
      {/* website on a phone: «установите приложение» */}
      {Platform.OS === "web" ? <RouteInstall /> : null}
      </CartFlights>
    </SafeAreaProvider>
  );
}

/**
 * Smooth theme switch: the UI re-mounts with the new palette under a layer of the old background,
 * which fades out in ~220 ms (no movement, no size changes; instant with «reduce motion»).
 */
function ThemeFade({ mode }: { mode: string }) {
  const reduce = useReduceMotion();
  const prev = useRef({ mode, bg: colors.bg });
  const op = useAnimatedValue(0);
  // the layer exists only while it fades; it can never stay on screen
  const [fade, setFade] = useState<string | null>(null);
  // layout effect: the old-colour layer is in place before the re-mounted screens are painted
  useLayoutEffect(() => {
    if (prev.current.mode === mode) return;
    const old = prev.current.bg;
    prev.current = { mode, bg: colors.bg };
    if (reduce) return;
    op.setValue(1);
    setFade(old);
    // JS driver: the layer re-renders while fading, a native-driven value would be reset by that re-render
    Animated.timing(op, { toValue: 0, duration: 220, useNativeDriver: false }).start(() => setFade(null));
    const t = setTimeout(() => setFade(null), 800); // safety net
    return () => clearTimeout(t);
  }, [mode, reduce, op]);
  if (!fade) return null;
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fade, opacity: op, pointerEvents: "none" }]} />;
}

// Subscribe only the route-specific UI. Changing tabs shouldn't rebuild the root stack.
function isAuthPage(pathname: string) {
  return ["/login", "/register", "/forgot"].includes(pathname);
}

function RouteHeader({ desktop }: { desktop: boolean }) {
  const pathname = usePathname();
  const webAuth = isAuthPage(pathname);
  usePageTitle(titleForPath(pathname));
  useEffect(() => {
    setCrashScreen(pathname);
  }, [pathname]);
  return <>
    {!webAuth && desktop && pathname !== "/" && !pathname.startsWith("/catalog") ? <PromoStrip /> : null}
    {!webAuth && desktop ? <DesktopHeader /> : null}
  </>;
}

function RouteWinter() {
  const path = usePathname();
  return isAuthPage(path) ? null : <WinterFrame active={Platform.OS === "web" || !["/filters", "/scanner"].includes(path)} />;
}

function RouteInstall() {
  const path = usePathname();
  return isAuthPage(path) ? null : <InstallPrompt />;
}
