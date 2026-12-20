import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, AppState, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { useReduceMotion } from "@/useReduceMotion";

type Size = number | `${number}%`;
export type BlockProps = { width: Size; height: Size; radius: number; accent: boolean };
export type FrameProps = { kind: string; inset?: boolean; children: ReactNode };
export type BoxProps = {
  variant?: "card" | "row" | "lines" | "strip";
  children: ReactNode;
  style?: { padding?: number; gap?: number; width?: Size; maxWidth?: number; aspectRatio?: number; maxHeight?: number; alignSelf?: "center" | "flex-start" | "flex-end" };
};

// All visible blocks share a single native animation. Never hold FlatList's interaction queue.
const progress = new Animated.Value(0);
let users = 0;
let loop: Animated.CompositeAnimation | undefined;
function startClock() {
  const update = () => {
    loop?.stop();
    loop = undefined;
    if (!users || AppState.currentState === "background" || AppState.currentState === "inactive") return;
    progress.setValue(0);
    loop = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1550, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
  };
  const listener = AppState.addEventListener("change", update);
  update();
  return () => { listener.remove(); loop?.stop(); loop = undefined; };
}
let releaseClock: (() => void) | undefined;

export function Frame({ kind, inset, children }: FrameProps) {
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) return;
    if (++users === 1) releaseClock = startClock();
    return () => {
      if (--users === 0) { releaseClock?.(); releaseClock = undefined; }
    };
  }, [reduce]);
  return (
    <View pointerEvents="none" accessible={kind !== "photo" && kind !== "count"}
      accessibilityLabel="Загрузка данных" accessibilityState={{ busy: true }}
      style={{ width: "100%", height: kind === "photo" ? "100%" : undefined, gap: 12, padding: inset ? 16 : 0, overflow: "hidden" }}>
      {children}
    </View>
  );
}

function Block({ width, height, radius, accent }: BlockProps) {
  const dark = useTheme(s => s.mode === "dark");
  const reduce = useReduceMotion();
  const [size, setSize] = useState(0);
  const x = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [-size, size] }), [size]);
  const backgroundColor = dark ? (accent ? "#624585" : "#49365e") : (accent ? "#e0d1f6" : "#eae4f2");
  return (
    <View onLayout={reduce ? undefined : e => setSize(e.nativeEvent.layout.width)}
      style={{ width, height, borderRadius: radius, backgroundColor, overflow: "hidden" }}>
      {!reduce && size > 0 && (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: x }] }]}>
          <LinearGradient style={StyleSheet.absoluteFill}
            colors={dark ? ["#80649b00", "#80649b", "#80649b00"] : ["#ffffff00", "#ffffffed", "#ffffff00"]}
            start={{ x: 0.22, y: 0.42 }} end={{ x: 0.78, y: 0.58 }} />
        </Animated.View>
      )}
    </View>
  );
}

export function bar(width: Size = "100%", height: Size = 14, radius = 9, accent = false) {
  return <Block width={width} height={height} radius={radius} accent={accent} />;
}

export function Box({ variant, style, children }: BoxProps) {
  const dark = useTheme(s => s.mode === "dark");
  if (variant === "strip") {
    return <View style={{ flexDirection: "row", overflow: "hidden", gap: 10 }}>
      {Children.map(children, item => <View style={{ width: 180 }}>{item}</View>)}
    </View>;
  }
  return <View style={[
    variant === "row" && { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
    variant === "lines" && { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 9 },
    variant === "card" && { backgroundColor: dark ? "#301f41" : "#ffffffeb", padding: 14, gap: 12, borderRadius: 20 },
    style,
  ]}>{children}</View>;
}

export function grid(columns: number, items: ReactNode) {
  const cells = Children.toArray(items);
  return <View style={{ gap: 10 }}>
    {Array.from({ length: Math.ceil(cells.length / columns) }, (_, i) => (
      <View key={i} style={{ flexDirection: "row", gap: 10 }}>
        {cells.slice(i * columns, (i + 1) * columns).map((cell, j) => <View key={j} style={{ flex: 1 }}>{cell}</View>)}
      </View>
    ))}
  </View>;
}
