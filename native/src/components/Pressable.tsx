import { forwardRef, useEffect, useRef } from "react";
import { Animated, Easing, Pressable as Control, type PressableProps, type View } from "react-native";
import { useReduceMotion } from "../useReduceMotion";

// Keep the original callback style (including hover) separate from the animated transform.
const Surface = forwardRef<View, PressableProps & { base?: PressableProps["style"] }>(
  function Surface({ base, style, ...props }, ref) {
    return <Control {...props} ref={ref} style={state => [
      typeof base === "function" ? base(state) : base,
      typeof style === "function" ? style(state) : style,
    ]} />;
  },
);
const MotionSurface = Animated.createAnimatedComponent(Surface);
const feedback = { useNativeDriver: true, isInteraction: false };

export const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const start = useRef<number | null>(null);
  const inactive = reduce || props.disabled || props.accessibilityState?.disabled || props.accessibilityState?.busy;
  useEffect(() => {
    if (inactive) {
      start.current = null;
      scale.setValue(1);
    }
    return () => scale.stopAnimation();
  }, [inactive, scale]);

  // Leave invisible modal backdrops and passive gesture shields alone.
  if (props.children == null || (!props.onPress && !props.onLongPress)) return <Control {...props} ref={ref} />;
  return (
    <MotionSurface {...props} ref={ref} base={props.style} style={{ transform: [{ scale }] }}
      onPressIn={event => {
        if (!inactive) {
          start.current = Date.now();
          Animated.timing(scale, { ...feedback, toValue: 0.96, duration: 90, easing: Easing.bezier(0, 0, 0.58, 1) }).start();
        }
        props.onPressIn?.(event);
      }}
      onPressOut={event => {
        if (!inactive && start.current !== null) {
          // A fast tap still gets feedback without delaying onPress.
          const delay = Math.max(0, 105 - (Date.now() - start.current));
          start.current = null;
          if (delay) scale.setValue(0.96);
          Animated.timing(scale, { ...feedback, toValue: 1, duration: 290, delay, easing: Easing.bezier(0.2, 0.8, 0.25, 1.35) }).start();
        }
        props.onPressOut?.(event);
      }}
    />
  );
});
