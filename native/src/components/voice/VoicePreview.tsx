import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { voiceTime } from "./types";

export function VoicePreview({ playing, current, duration, color, onToggle }: { playing: boolean; current: number; duration: number; color: string; onToggle: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Приостановить голосовое сообщение" : "Воспроизвести голосовое сообщение"} onPress={onToggle} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 0 }}>
    <Ionicons name={playing ? "pause-circle" : "play-circle"} size={30} color={color} />
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <View style={{ height: 3, backgroundColor: "rgba(128,128,128,0.2)", borderRadius: 3, overflow: "hidden" }}><View style={{ height: 3, width: `${duration > 0 ? Math.min(100, current / duration * 100) : 0}%`, backgroundColor: color }} /></View>
      <Text numberOfLines={1} style={{ color, fontSize: 11, fontVariant: ["tabular-nums"] }}>{voiceTime(current)} / {voiceTime(duration)}</Text>
    </View>
  </Pressable>;
}
