import { useAnimatedValue } from "@/useAnimatedValue";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { useNavigation, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCartStore } from "../store/cart";
import { useReduceMotion } from "../useReduceMotion";
import { SafeImage } from "./SafeImage";

type Target = { bag: RefObject<View | null>; scale: Animated.Value };
type Flight = { key: number; uri?: string | null; x: number; y: number; dx: number; dy: number; size: number; target: Target };
type Host = { targets: Set<Target>; launch?: Launch };
type Launch = (photo: View, uri?: string | null) => void;
const Flights = createContext<Host>({ targets: new Set() });

// Only a successful local cart change starts a flight. Sync, hydration and removals never do.
export function increaseCart(id: number, change: () => void, fly?: () => void) {
  const count = () => useCartStore.getState().items.reduce((n, item) => item.id === id ? n + item.quantity : n, 0);
  const before = count();
  change();
  if (count() <= before) return false;
  fly?.();
  return true;
}

export function useCartFlight(uri?: string | null) {
  const photo = useRef<View>(null);
  const host = useContext(Flights);
  const navigation = useNavigation();
  const fly = useCallback(() => {
    const source = photo.current;
    if (!source || !navigation.isFocused()) return;
    // Wait for the new cart total to lay out before locating the bag.
    requestAnimationFrame(() => {
      if (source === photo.current && navigation.isFocused()) host.launch?.(source, uri);
    });
  }, [host, navigation, uri]);
  return { photo, fly };
}

export function useCartTarget() {
  const host = useContext(Flights);
  const bag = useRef<View>(null);
  const scale = useAnimatedValue(1);
  useLayoutEffect(() => {
    const target = { bag, scale };
    host.targets.add(target);
    return () => { host.targets.delete(target); scale.stopAnimation(); };
  }, [host, scale]);
  return { bag, scale };
}

export function CartFlights({ children }: { children: ReactNode }) {
  const host = useRef<Host>({ targets: new Set() }).current;
  const path = usePathname();
  const { width, height } = useWindowDimensions();
  const reduce = useReduceMotion();
  return <Flights.Provider value={host}>
    {children}
    {!reduce && <Layer key={`${path}:${width}:${height}`} />}
  </Flights.Provider>;
}

function Layer() {
  const host = useContext(Flights);
  const root = useRef<View>(null);
  const seq = useRef(0);
  const [active, setActive] = useState<Flight[]>([]);
  useLayoutEffect(() => {
    host.launch = (source, uri) => {
      // The top stack screen owns the most recently mounted cart.
      const target = Array.from(host.targets).pop();
      if (!target) return;
      root.current?.measureInWindow((left, top, width, height) => {
        source.measureInWindow((sx, sy, sw, sh) => {
          target.bag.current?.measureInWindow((bx, by, bw, bh) => {
            if (!root.current || !sw || !sh || !bw || !bh || !width || !height) return;
            const size = Math.min(112, width * 0.3, sw, sh);
            const x = Math.max(size / 2, Math.min(width - size / 2, sx + sw / 2 - left));
            const y = Math.max(size / 2, Math.min(height - size / 2, sy + sh / 2 - top));
            const flight = { key: ++seq.current, target, uri, size, x, y, dx: bx + bw / 2 - left - x, dy: by + bh / 2 - top - y };
            setActive(prev => [...prev.slice(-3), flight]);
          });
        });
      });
    };
    return () => { host.launch = undefined; };
  }, [host]);
  const finish = useCallback((key: number) => setActive(prev => prev.filter(f => f.key !== key)), []);
  return <View ref={root} collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, { zIndex: 100, overflow: "hidden" }]}>
    {active.map(f => <FlyingPhoto key={f.key} flight={f} finish={finish} />)}
  </View>;
}

function FlyingPhoto({ flight, finish }: { flight: Flight; finish: (key: number) => void }) {
  const { x, y, size, uri, dx, dy, target, key } = flight;
  const t = useAnimatedValue(0);
  const burst = useAnimatedValue(0);
  useEffect(() => {
    const motion = Animated.timing(t, { toValue: 1, duration: 840, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    motion.start(({ finished }) => {
      if (!finished) return;
      if (!target.bag.current) { finish(key); return; }
      Animated.timing(burst, { toValue: 1, duration: 360, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false })
        .start(result => { if (result.finished) finish(key); });
      target.scale.setValue(1.16);
      Animated.spring(target.scale, { toValue: 1, stiffness: 350, damping: 14, mass: 0.6, useNativeDriver: true, isInteraction: false }).start();
    });
    return () => { motion.stop(); burst.stopAnimation(); };
  }, [t, burst, finish, key, target]);

  // A short dip and tilt, then accelerate on an arc towards the actual bag icon.
  const bend = Math.min(36, x - size / 2);
  const frames = Array.from({ length: 33 }, (_, i) => i / 32);
  const curve = (fn: (u: number, p: number) => number) => t.interpolate({
    inputRange: frames, outputRange: frames.map(u => fn(u, Math.max(0, (u - 0.2) / 0.8))),
  });
  return <>
    <Animated.View testID="cart-flight" pointerEvents="none" style={[styles.tile, {
    width: size, height: size, left: x - size / 2, top: y - size / 2,
    opacity: t.interpolate({ inputRange: [0, 0.07, 0.88, 1], outputRange: [0, 1, 1, 0] }),
    transform: [
      { translateX: curve((_, p) => dx * p * p - bend * Math.sin(Math.PI * p)) },
      { translateY: curve((u, p) => dy * p * p + 21 * Math.sin(Math.PI * Math.min(1, u / 0.32)) - Math.min(68, y * 0.35) * Math.sin(Math.PI * p)) },
      { rotate: t.interpolate({ inputRange: [0, 0.24, 0.72, 1], outputRange: ["0deg", "-16deg", "14deg", "0deg"] }) },
      { scale: curve((u, p) => 1 + 0.16 * Math.sin(Math.PI * Math.min(1, u / 0.32)) - 0.96 * p ** 1.5) },
    ],
  }]}>
    {uri ? <SafeImage uri={uri} style={{ width: "84%", height: "84%" }} contentFit="contain" transition={0} /> :
      <Ionicons name="bag-handle-outline" size={40} color="#7925d6" />}
    </Animated.View>
    {Array.from({ length: 8 }, (_, i) => {
      const angle = (i + 0.5) * Math.PI / 4;
      const distance = i % 2 ? 40 : 32;
      return <Animated.View key={i} style={{
        position: "absolute", left: x + dx - 2, top: y + dy - 2, width: 5, height: 5, borderRadius: 3,
        backgroundColor: i % 2 ? "#f343ad" : "#963cff",
        opacity: burst.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0, 1, 0] }),
        transform: [
          { translateX: Animated.multiply(burst, distance * Math.cos(angle)) },
          { translateY: Animated.multiply(burst, distance * Math.sin(angle)) },
        ],
      }} />;
    })}
  </>;
}
const styles = StyleSheet.create({
  tile: { position: "absolute", backgroundColor: "#fff", borderRadius: 23, alignItems: "center",
    justifyContent: "center", boxShadow: "0 9px 24px rgba(99,24,181,0.26)", borderColor: "#ead9fe", borderWidth: 1 },
});
