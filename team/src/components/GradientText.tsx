import { brandFill } from "@/brandFill";
import { Text, TextStyle } from "react-native";
import { disabled } from "../debugFlags";
import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";

/**
 * Text filled with a gradient — the site's `bg-gradient-to-r ... bg-clip-text text-transparent`.
 * Default colors match the order tabs.
 */
export const BRAND_GRADIENT = brandFill;

export function GradientText({
  children,
  style,
  colors = brandFill,
}: {
  children: string | number;
  style?: TextStyle | TextStyle[];
  colors?: readonly [string, string, ...string[]];
}) {
  if (disabled("mask")) return <Text style={[style as TextStyle, { color: colors[0] }]}>{children}</Text>;
  return (
    <MaskedView style={{ alignSelf: "flex-start" }} maskElement={<Text style={style}>{children}</Text>}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
        <Text style={[style as TextStyle, { opacity: 0 }]}>{children}</Text>
      </LinearGradient>
    </MaskedView>
  );
}
