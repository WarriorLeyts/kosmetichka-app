import { useAnimatedValue } from "@/useAnimatedValue";
import { navigateAfterPress } from "@/pressNavigation";
import { memo, useEffect, useRef } from "react";
import { disabled } from "../debugFlags";
import { Pressable } from "@/components/Pressable";
import { Animated, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../store/auth";
import { useOrderUpdates } from "../unread";
import { useIOS } from "../ios";
import { useDesktop } from "../useDesktop";
import { tap } from "./ui";
import { colors, brandGradients } from "@/theme";
import { useReduceMotion } from "@/useReduceMotion";
import { WinterIconSnow, WinterNavSnow, useWinterMotion } from "./WinterDecor";

type IconName = keyof typeof Ionicons.glyphMap;

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: "Главная", icon: "home-outline", active: "home" },
  catalog: { label: "Каталог", icon: "grid-outline", active: "grid" },
  orders: { label: "Покупки", icon: "bag-check-outline", active: "bag-check" },
  profile: { label: "Профиль", icon: "person-outline", active: "person" },
};

/** Order tab violet — buttons, chips */
export const VIOLET_ACTION = brandGradients.button;
/** Active tab capsule — same violet as the buttons */
const CAPSULE = brandGradients.capsule;
const INACTIVE = "#515B89";

const BAR_HEIGHT = 64;

/** Space a tab screen must leave at the bottom so content scrolls fully above the floating bar. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  // website on a computer: no bottom bar, only breathing room under the content
  const desktop = useDesktop();
  if (desktop) return 32;
  return BAR_HEIGHT + Math.max(insets.bottom, 10) + 18;
}

/** Floating translucent bottom bar; the violet capsule slides smoothly to the selected tab. */
export function PrepareTabs({ state, navigation }: BottomTabBarProps) {
  const signedIn = useAuth((s) => !!s.customer);
  // Prepare one tab per idle period. Never delay a real tap to wait for this.
  const prepared = useRef(new Set<string>());
  const active = state.routes[state.index]?.name;
  useEffect(() => {
    prepared.current.add(active);
    const connection = Platform.OS === "web" && typeof navigator !== "undefined"
      ? (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
      : undefined;
    const skipCatalog = connection?.saveData || connection?.effectiveType?.includes("2g");
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = [...(skipCatalog ? [] : ["catalog"]), ...(signedIn ? ["profile", "orders"] : [])]
        .find(name => !prepared.current.has(name) && state.routes.some(r => r.name === name));
      if (!next) return;
      timer = setTimeout(() => {
        const prepare = () => {
          if (!navigation.isFocused() || (typeof document !== "undefined" && document.hidden)) return;
          prepared.current.add(next);
          navigation.preload(next);
          schedule();
        };
        // Safari versions without requestIdleCallback still get staggered preparation.
        if (typeof requestIdleCallback === "function") idle = requestIdleCallback(prepare);
        else prepare();
      }, 750);
    };
    schedule();
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [navigation, signedIn, active, state.routes]);
  return null;
}

// Two synchronized native timing curves. The leading edge moves first,
// then the trailing edge catches up and settles with a small overshoot.
function pillSpring(t: number) {
  return t >= 1 ? 1 : 1 - Math.exp(-7 * t) * (Math.cos(6.7 * t) + (7 / 6.7) * Math.sin(6.7 * t));
}

function pillTail(t: number) {
  return pillSpring(Math.max(0, (t - 0.26) / 0.74));
}

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const signedIn = useAuth((s) => !!s.customer);
  // orders with a new manager message or a changed stage
  const orderNews = useOrderUpdates(signedIn);
  const routes = state.routes.filter((r) => TABS[r.name]);
  const activeIdx = routes.findIndex((r) => r.key === state.routes[state.index]?.key);
  const pos = useAnimatedValue(Math.max(0, activeIdx));
  // bar width from the screen size (measuring it with onLayout + state looped the layout on RN 0.88 and froze taps)
  const { width: screenW } = useWindowDimensions();
  const barW = screenW - 20; // wrap: left 10, right 10
  const reduce = useReduceMotion();
  const moving = useWinterMotion();
  const glint = useAnimatedValue(0);

  useEffect(() => {
    if (!moving) { glint.stopAnimation(); glint.setValue(0); }
    return () => glint.stopAnimation();
  }, [moving, glint]);

  const tail = useAnimatedValue(Math.max(0, activeIdx));
  const previous = useRef(activeIdx);
  useEffect(() => {
    const from = previous.current;
    previous.current = activeIdx;
    if (activeIdx < 0) return;
    if (reduce || from < 0 || from === activeIdx) {
      pos.setValue(activeIdx);
      tail.setValue(activeIdx);
      return;
    }
    const driver = { toValue: activeIdx, duration: 450, useNativeDriver: true, isInteraction: false };
    const motion = Animated.parallel([
      Animated.timing(pos, { ...driver, easing: t => pillSpring(t / 0.74) }),
      Animated.timing(tail, { ...driver, easing: pillTail }),
    ]);
    motion.start();
    return () => motion.stop();
  }, [activeIdx, reduce, pos, tail]);

  const PAD = 6;
  const itemW = (barW - PAD * 2 - 2) / routes.length;
  const pillW = Math.min(72, itemW * 0.87);
  const x = (value: Animated.Value) => value.interpolate({
    inputRange: [-0.04, routes.length - 0.96],
    outputRange: [-0.04 * itemW, (routes.length - 0.96) * itemW],
    extrapolate: "clamp",
  });
  const frontX = x(pos);
  const backX = x(tail);
  const center = Animated.multiply(Animated.add(frontX, backX), 0.5);
  const distance = Animated.subtract(frontX, backX).interpolate({
    inputRange: [-1, 0, 1], outputRange: [1, 0, 1],
  });

  return (
    <View style={[styles.wrap, { pointerEvents: "box-none" }, { bottom: Math.max(insets.bottom, 10) }]}>
      <View style={[styles.bar, { borderColor: dark ? "rgba(255,255,255,0.08)" : "rgba(81,91,137,0.08)" }]}>
        {disabled("blur") ? null : <BlurView
          intensity={70}
          tint={c.blurTint}
          experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
          style={StyleSheet.absoluteFill}
        />}
        <LinearGradient colors={dark ? ["rgba(67,40,88,0.96)", "rgba(34,19,53,0.96)"] : ["rgba(255,255,255,0.96)", "rgba(238,230,251,0.96)"]}
          start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />

        {/* Two round ends joined by a stretchable strip keep the corners circular. */}
        {activeIdx >= 0 && itemW > 0 && !disabled("capsule") ? (
          <View pointerEvents="none" style={[styles.capsule, { left: PAD + (itemW - pillW) / 2, width: pillW }]}>
            <Animated.View style={[styles.pillShadow, { transform: [{ translateX: center }, { scaleX: Animated.add(1, Animated.divide(distance, pillW)) }] }]} />
            {[backX, frontX].map((translateX, i) => (
              <Animated.View key={i} style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
                <LinearGradient colors={CAPSULE} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.capsuleFill} />
              </Animated.View>
            ))}
            <Animated.View style={[styles.bridge, { transform: [{ translateX: center }, { scaleX: Animated.add(1, Animated.divide(distance, 8)) }] }]}>
              <LinearGradient colors={CAPSULE} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <Animated.View style={[styles.capsuleFill, { backgroundColor: "#e4d7ff", opacity: glint, transform: [{ translateX: frontX }] }]} />
          </View>
        ) : null}

        {routes.map((route, i) => {
          const t = TABS[route.name];
          const focused = i === activeIdx;
          const onPress = () => {
            tap();
            if (moving) {
              glint.stopAnimation();
              glint.setValue(0);
              Animated.sequence([
                Animated.timing(glint, { toValue: 0.22, duration: 130, useNativeDriver: true, isInteraction: false }),
                Animated.timing(glint, { toValue: 0, duration: 420, useNativeDriver: true, isInteraction: false }),
              ]).start();
            }
            const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigateAfterPress(() => navigation.navigate(route.name));
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t.label}
              style={styles.item}
            >
              {disabled("fade") ? (
                <View style={styles.content}>
                  <Ionicons name={focused ? t.active : t.icon} size={25} color={focused ? colors.brand : INACTIVE} />
                </View>
              ) : null}
              {disabled("fade") ? null : (
                <TabFaces name={route.name} i={i} pos={pos} visible={activeIdx >= 0}
                  dark={dark} n={route.name === "orders" ? orderNews : 0} />
              )}
            </Pressable>
          );
        })}
      </View>
      <WinterNavSnow width={barW} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 10, right: 10 },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: 35,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    borderWidth: 1,
    boxShadow: disabled("shadow") ? undefined : "0 8px 26px rgba(60,40,140,0.12)",
  },
  capsule: { position: "absolute", top: 8, bottom: 8 },
  capsuleFill: { flex: 1, borderRadius: 24 },
  bridge: { position: "absolute", top: 0, height: "100%", width: 8, left: "50%", marginLeft: -4 },
  pillShadow: { ...StyleSheet.absoluteFillObject, borderRadius: 24, backgroundColor: "#7924DB",
    boxShadow: disabled("shadow") ? undefined : "0 4px 8px rgba(89,26,145,0.32)" },
  item: { flex: 1, height: BAR_HEIGHT - 12, alignItems: "center", justifyContent: "center" },
  content: { alignItems: "center", justifyContent: "center", gap: 3 },
  badge: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#e82c87",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
});

// Keep the interpolation nodes and both icon layers mounted as the capsule moves.
const TabFaces = memo(function TabFaces({ name, i, pos, visible, dark, n }: {
  name: string; i: number; pos: Animated.Value; visible: boolean; dark: boolean; n: number;
}) {
  const t = TABS[name];
  // active look fades in as the capsule arrives
  const on = !visible ? 0 : pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" });
  const off = !visible ? 1 : pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [1, 0, 1], extrapolate: "clamp" });
  const badge =
    n > 0 ? (
      <View style={styles.badge}>
        <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{n > 99 ? "99+" : n}</Text>
      </View>
    ) : null;
  return <>
    <Animated.View style={[styles.content, { opacity: off }]}>
      <View>
        <Ionicons name={t.icon} size={25} color={dark ? "#C3AECF" : INACTIVE} />
        {name === "index" ? <WinterIconSnow /> : null}
        {badge}
      </View>
    </Animated.View>
    <Animated.View style={[styles.content, StyleSheet.absoluteFill, { opacity: on }]}>
      <View>
        <Ionicons name={t.active} size={25} color="#fff" />
        {name === "index" ? <WinterIconSnow /> : null}
        {badge}
      </View>
    </Animated.View>
  </>;
});
