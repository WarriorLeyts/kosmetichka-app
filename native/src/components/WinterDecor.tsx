import { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useIOS } from "@/ios";
import { useReduceMotion } from "@/useReduceMotion";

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
  const color = dark ? "#e4d8ff" : "#b59cde";
  return <View testID="winter-header" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.header, { top, height: compact ? 76 : 96 }]}>
    <Image source={require("../../assets/winter/frost-corner.webp")} contentFit="fill"
      style={[styles.frost, { opacity: dark ? 0.62 : 0.8 }, compact && { width: 140, height: 72 }]} />
    <Image source={require("../../assets/winter/frost-corner.webp")} contentFit="fill"
      style={[styles.frost, styles.rightFrost, { opacity: dark ? 0.62 : 0.8 }, compact && { width: 140, height: 72 }]} />
    {moving ? <View testID="winter-header-motion" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[0, 1, 2, 3, 4, 5].map(i => {
        const phase = i / 6;
        const p = Animated.modulo(Animated.add(progress, phase), 1);
        return <Animated.View key={i} style={{ position: "absolute", left: `${24 + i * 10}%`, top: compact ? 0 : 2,
          opacity: p.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 0.6, 0.5, 0] }),
          transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-3, compact ? 16 : 25] }) },
            { translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-3, 3, -3] }) },
            { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}>
          <Ionicons name="snow-outline" size={i % 2 ? 7 : 9} color={color} />
        </Animated.View>;
      })}
      {[false, true].map(right => <Animated.View key={String(right)} style={{ position: "absolute", top: 3,
        ...(right ? { right: 7 } : { left: 7 }), width: 70, height: 42,
        opacity: progress.interpolate({ inputRange: [0, 0.3, 0.45, 0.6, 1], outputRange: [0, 0, 0.45, 0, 0] }),
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [right ? 15 : -15, right ? -15 : 15] }) }] }}>
        <LinearGradient colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.65)", "rgba(255,255,255,0)"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>)}
    </View> : null}
  </View>;
}

export function WinterWordmarkSnow({ size }: { size: number }) {
  return <View testID="winter-wordmark-snow" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={StyleSheet.absoluteFill}>
    {[0, 26, 79].map((left, i) => <View key={left} style={{ position: "absolute", left: `${left}%`, top: size * (i === 1 ? 0.58 : 0.56),
      width: size * (i === 1 ? 0.72 : 0.9), height: size * 0.23, borderRadius: size * 0.15,
      backgroundColor: "#fff", transform: [{ rotate: i === 1 ? "4deg" : "-5deg" }],
      boxShadow: "0 1px 2px rgba(151,115,208,0.32)" }}>
      <View style={{ position: "absolute", left: size * 0.1, top: -size * 0.08, width: size * 0.4, height: size * 0.19,
        borderRadius: size * 0.12, backgroundColor: "#fff" }} />
    </View>)}
  </View>;
}

/** Outside the bar's clipping view; the snow cannot hide icons or the cart/order counters. */
export function WinterNavSnow({ width }: { width: number }) {
  const moving = useWinterMotion();
  const progress = useSnowCycle(moving);
  return <View testID="winter-nav-snow" pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.ridge, { width: width - 28 }]}>
    <View style={styles.snowBase} />
    {Array.from({ length: 14 }, (_, i) => {
      const diameter = (width - 28) * (0.1 + i % 3 * 0.01);
      // Scaled circles make soft ellipses; a short rounded rectangle has a visibly flat top.
      return <View key={i} style={{ position: "absolute", left: `${i * 7}%`, top: 4 + i % 3 - diameter / 2,
        width: diameter, height: diameter, borderRadius: diameter / 2, backgroundColor: "#fff",
        transform: [{ scaleY: (9 + i % 3 * 2) / diameter }] }} />;
    })}
    {moving ? <Animated.View testID="winter-nav-motion" style={{ position: "absolute", top: -5, left: 0, opacity: progress.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: [0, 0.65, 0.65, 0] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [16, Math.max(16, width - 60)] }) }, { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-2, 3] }) }] }}>
      <Ionicons name="snow-outline" size={7} color="#c3a9ed" />
    </Animated.View> : null}
  </View>;
}

export function WinterIconSnow() {
  return <View pointerEvents="none" accessible={false} style={styles.iconSnow} />;
}

const styles = StyleSheet.create({
  header: { position: "absolute", left: 0, right: 0, overflow: "hidden" },
  frost: { position: "absolute", left: 0, top: 0, width: "36%", maxWidth: 150, height: 91 },
  rightFrost: { left: undefined, right: 0, transform: [{ scaleX: -1 }] },
  ridge: { position: "absolute", left: 14, top: -1, height: 14 },
  snowBase: { position: "absolute", top: 7, left: 0, right: 0, height: 3, borderRadius: 6, backgroundColor: "#fff", boxShadow: "0 2px 3px rgba(149,119,197,0.16)" },
  iconSnow: { position: "absolute", top: 0, left: 4, width: 15, height: 4, borderRadius: 4, backgroundColor: "#fff", boxShadow: "0 1px 1px rgba(143,101,197,0.4)" },
});
