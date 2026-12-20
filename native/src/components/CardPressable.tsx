import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, Pressable, type PressableProps } from "react-native";
import { useReduceMotion } from "../useReduceMotion";

type Props = Omit<PressableProps, "children" | "onPressIn" | "onPressOut"> & {
  children: ReactNode;
  iconOnly?: boolean;
};

/** Animate the contents only. The touch target and surrounding layout stay unchanged. */
export function CardPressable({ children, iconOnly, ...props }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduce = useReduceMotion();
  const started = useRef(0);

  useEffect(() => {
    if (reduce || props.disabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [scale, reduce, props.disabled]);

  function pressIn() {
    if (reduce || props.disabled) return;
    started.current = Date.now();
    Animated.timing(scale, {
      toValue: iconOnly ? 0.84 : 0.96, duration: 70, easing: Easing.out(Easing.quad),
      useNativeDriver: true, isInteraction: false,
    }).start();
  }

  function pressOut() {
    if (reduce || props.disabled) return;
    // Keep fast taps visible without delaying the actual action.
    const delay = Math.max(0, 70 - (Date.now() - started.current));
    if (delay > 0) scale.setValue(iconOnly ? 0.84 : 0.96);
    Animated.spring(scale, {
      toValue: 1, stiffness: 420, damping: 24, mass: 0.65, delay,
      useNativeDriver: true, isInteraction: false,
    }).start();
  }

  return (
    <Pressable {...props} onPressIn={pressIn} onPressOut={pressOut}>
      <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </Pressable>
  );
}
