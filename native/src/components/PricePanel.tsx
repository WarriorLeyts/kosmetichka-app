import { View, type ViewProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { night } from "../nightPrices";

export function PricePanel({ dark, ...props }: ViewProps & { dark: boolean }) {
  return dark
    ? <LinearGradient {...props} colors={night.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
    : <View {...props} />;
}
