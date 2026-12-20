import { useState } from "react";
import { Animated } from "react-native";

/** Keep a single animation driver for the component lifetime, including on web. */
export function useAnimatedValue(initial: number) {
  const [value] = useState(() => new Animated.Value(initial));
  return value;
}
