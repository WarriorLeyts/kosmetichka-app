import { useRef, useState } from "react";
import { Text, View, type GestureResponderEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "@/components/Pressable";
import { BAR_COUNT, voiceTime } from "./types";

type Props = {
  playing: boolean; current: number; duration: number; color: string;
  waveform?: unknown; onToggle: () => void; onSeek: (seconds: number) => void;
};

export function VoiceWave({ playing, current, duration, color, waveform, onToggle, onSeek }: Props) {
  const width = useRef(0);
  const [drag, setDrag] = useState<number | null>(null);
  const length = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const time = Math.max(0, Math.min(length, drag ?? (current || 0)));
  const fraction = length ? time / length : 0;
  const bars = Array.isArray(waveform) && waveform.length === BAR_COUNT ? waveform : null;
  const at = (e: GestureResponderEvent) => length * Math.max(0, Math.min(1, e.nativeEvent.locationX / Math.max(1, width.current)));
  const seek = (seconds: number) => onSeek(Math.max(0, Math.min(length, seconds)));
  const accent = color === "#fff" ? "#BDEEFF" : "#329AF5";
  return (
    <View style={{ width: 238, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Приостановить голосовое сообщение" : "Воспроизвести голосовое сообщение"}
        onPress={onToggle} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={playing ? "pause" : "play"} size={30} color={color} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, marginRight: 5 }}>
        <View accessible accessibilityRole="adjustable" accessibilityLabel="Перемотка голосового сообщения"
          accessibilityValue={{ min: 0, max: Math.ceil(length), now: Math.floor(time), text: voiceTime(time) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={e => seek(time + (e.nativeEvent.actionName === "increment" ? 5 : -5))}
          onLayout={e => { width.current = e.nativeEvent.layout.width; }}
          onStartShouldSetResponder={() => length > 0}
          onResponderGrant={e => setDrag(at(e))}
          onResponderMove={e => setDrag(at(e))}
          onResponderRelease={e => { seek(at(e)); setDrag(null); }}
          onResponderTerminate={() => setDrag(null)}
          style={{ height: 44, justifyContent: "center" }}>
          <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center" }}>
            {Array.from({ length: BAR_COUNT }, (_, i) => {
              const value = bars?.[i];
              const played = i < fraction * BAR_COUNT;
              return <View key={i} style={{ flex: 1, alignItems: "center" }}>
                <View style={{ width: "65%", maxWidth: 3.5, borderRadius: 2,
                  height: Number.isInteger(value) && value >= 3 && value <= 25 ? value : 19,
                  backgroundColor: played ? accent : color, opacity: played ? 1 : 0.44 }} />
              </View>;
            })}
            <View style={{ position: "absolute", left: `${fraction * 100}%`, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: accent }} />
          </View>
        </View>
        {/* Share the chat's metadata row with the timestamp on the right. */}
        <Text pointerEvents="none" style={{ position: "absolute", top: 45, left: 0, color, opacity: 0.76, fontSize: 12, fontVariant: ["tabular-nums"] }}>
          {voiceTime(time || (playing || drag !== null ? 0 : length))}
        </Text>
      </View>
    </View>
  );
}
