import { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useIOS } from "@/ios";
import { useReduceMotion } from "@/useReduceMotion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesktop } from "@/useDesktop";

function isForeground() {
  return AppState.currentState !== "background" && AppState.currentState !== "inactive"
    && (typeof document === "undefined" || !document.hidden);
}

/** Decorative motion never runs in the background or over an unfocused home screen. */
export function useWinterMotion(enabled = true) {
  const reduce = useReduceMotion();
  const [foreground, setForeground] = useState(isForeground);
  useEffect(() => {
    const update = () => setForeground(isForeground());
    const sub = AppState.addEventListener("change", update);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", update);
    update();
    return () => {
      sub.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return enabled && foreground && !reduce;
}

function useSnowCycle(running: boolean) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!running) return;
    progress.setValue(0);
    const loop = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 12_000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
    return () => { loop.stop(); progress.stopAnimation(); };
  }, [progress, running]);
  return progress;
}

/** Frost is an image, not a view over the controls: every ornament ignores touches and accessibility. */
export function WinterHeader({ active = true, top = 0, compact = false }: { active?: boolean; top?: number; compact?: boolean }) {
  const dark = useIOS().blurTint === "dark";
  const moving = useWinterMotion(active);
  const progress = useSnowCycle(moving);
  const color = dark ? "#e9ddff" : "#9c79c9";
  return <View testID="winter-header" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.header, { top, height: compact ? 76 : 102 }]}>
    <Image source={require("../../assets/winter/crystal-corner.webp")} contentFit="fill"
      style={[styles.frost, compact && { width: 140, height: 72 }]} />
    <Image source={require("../../assets/winter/crystal-corner.webp")} contentFit="fill"
      style={[styles.frost, styles.rightFrost, compact && { width: 140, height: 72 }]} />
    {moving ? <View testID="winter-header-motion" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[0, 1, 2, 3, 4, 5].map(i => {
        const phase = i / 6;
        const p = Animated.modulo(Animated.add(progress, phase), 1);
        return <Animated.View key={i} style={{ position: "absolute", left: `${24 + i * 10}%`, top: compact ? 0 : 2,
          opacity: p.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 0.85, 0.65, 0] }),
          transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-5, compact ? 14 : 21] }) },
            { translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-3, 3, -3] }) },
            { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}>
          <Ionicons name="snow-outline" size={i % 2 ? 10 : 12} color={color} />
        </Animated.View>;
      })}
    </View> : null}
  </View>;
}

export function WinterWordmarkSnow({ size }: { size: number }) {
  return <View testID="winter-wordmark-snow" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={StyleSheet.absoluteFill}>
    {[0, 26, 79].map((left, i) => <Image key={left} source={require("../../assets/winter/letter-snow.webp")} contentFit="fill"
      style={{ position: "absolute", left: `${left}%`, top: size * 0.38,
        width: size * (i === 1 ? 0.85 : 1), height: size * 0.42,
        transform: [{ rotate: i === 1 ? "4deg" : "-5deg" }] }} />)}
  </View>;
}

/** Outside the bar's clipping view; the snow cannot hide icons or the cart/order counters. */
export function WinterNavSnow({ width }: { width: number }) {
  const moving = useWinterMotion();
  const progress = useSnowCycle(moving);
  return <View testID="winter-nav-snow" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.ridge, { width: width - 10 }]}>
    <Image source={require("../../assets/winter/powder-ridge.webp")} contentFit="fill" style={StyleSheet.absoluteFill} />
    {moving ? <View testID="winter-nav-motion" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[0, 1, 2].map(i => {
        const p = Animated.modulo(Animated.add(progress, i / 3), 1);
        return <Animated.View key={i} style={{ position: "absolute", left: `${18 + i * 31}%`, top: -4,
          opacity: p.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: [0, 0.8, 0.7, 0] }),
          transform: [{ translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-4, 4, -4] }) },
            { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-5, 9] }) }] }}>
          <Ionicons name="snow-outline" size={i === 1 ? 10 : 8} color="#b99ce1" />
        </Animated.View>;
      })}
    </View> : null}
  </View>;
}

export function WinterIconSnow() {
  return <Image pointerEvents="none" accessible={false} source={require("../../assets/winter/letter-snow.webp")} contentFit="fill" style={styles.iconSnow} />;
}

/** Fixed narrow frost edges; the page scrolls freely and every control keeps receiving touches. */
export function WinterSides({ top = 0, bottom = 0 }: { top?: number; bottom?: number }) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const width = Math.min(24, Math.max(18, screenWidth * 0.05));
  const tileHeight = width * (1672 / 124);
  const tiles = Math.ceil(Math.max(0, screenHeight - top - bottom) / tileHeight) + 1;
  return <View testID="winter-side-frost" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ position: "absolute", top, bottom, left: 0, right: 0, overflow: "hidden" }}>
    {[false, true].map(right => <View key={String(right)} testID={right ? "winter-frost-right" : "winter-frost-left"}
      style={{ position: "absolute", top: 0, bottom: 0, width, ...(right ? { right: 0 } : { left: 0 }) }}>
      {Array.from({ length: tiles }, (_, i) => <Image key={i} source={require("../../assets/winter/side-frost.webp")} contentFit="fill"
        style={{ position: "absolute", left: 0, top: i * (tileHeight - 1), width, height: tileHeight,
          transform: [{ scaleX: right ? -1 : 1 }, { scaleY: i % 2 ? -1 : 1 }] }} />)}
    </View>)}
  </View>;
}

/** One viewport layer: the corners and the sides share an origin and never scroll with a page. */
export function WinterFrame({ active = true, safeTop = true }: { active?: boolean; safeTop?: boolean }) {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  return <View testID="winter-frame" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, { top: safeTop ? insets.top : 0, zIndex: 50, overflow: "hidden" }, Platform.OS === "web" && { position: "fixed" as never }]}>
    {Platform.OS !== "web" && <WinterSides />}
    <WinterHeader active={active} compact={desktop} />
  </View>;
}

const styles = StyleSheet.create({
  header: { position: "absolute", left: 0, right: 0, overflow: "hidden" },
  frost: { position: "absolute", left: 0, top: 0, width: "38%", maxWidth: 158, height: 103 },
  rightFrost: { left: undefined, right: 0, transform: [{ scaleX: -1 }] },
  ridge: { position: "absolute", left: 5, top: -15, height: 26 },
  iconSnow: { position: "absolute", top: -3, left: 2, width: 19, height: 7 },
});
