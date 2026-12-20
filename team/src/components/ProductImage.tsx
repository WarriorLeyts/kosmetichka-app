import { Image, type ImageProps } from "expo-image";
import { useState } from "react";
import { Platform, View } from "react-native";
import { Skeleton } from "./Skeleton";

export function ProductImage(props: ImageProps & { source: { uri?: string } }) {
  const [settled, setSettled] = useState("");
  const uri = props.source.uri;
  if (!uri || Platform.OS !== "web") return <Image {...props} />;
  return <View style={props.style as object}>
    <Image {...props} style={{ width: "100%", height: "100%" }}
      onLoadEnd={() => { setSettled(uri); props.onLoadEnd?.(); }} />
    {settled !== uri && <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}><Skeleton kind="photo" /></View>}
  </View>;
}
