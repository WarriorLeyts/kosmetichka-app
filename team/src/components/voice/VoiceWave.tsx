import { cycleVoiceRate } from "./voiceRate";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { Animated, Easing, Text, View, type GestureResponderEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "@/components/Pressable";
import { BAR_COUNT, voiceTime } from "./types";

type Props = {
  rate: number; advancing: boolean; media?: RefObject<HTMLAudioElement | null>;
  playing: boolean; current: number; duration: number; color: string;
  waveform?: unknown; onToggle: () => void; onSeek: (seconds: number) => void;
};

export function VoiceWave({ rate, advancing, media, playing, current, duration, color, waveform, onToggle, onSeek }: Props) {
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const length = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const time = Math.max(0, Math.min(length, drag ?? (current || 0)));
  const [progress] = useState(() => new Animated.Value(0));
  const position = useMemo(() => Animated.multiply(progress, width), [progress, width]);
  const clip = useMemo(() => Animated.subtract(position, width), [position, width]);
  const counter = useMemo(() => Animated.multiply(clip, -1), [clip]);
  const dragging = drag !== null;
  useEffect(() => {
    if (!advancing || dragging || !length) {
      progress.setValue(length ? time / length : 0);
      return;
    }
    if (media) {
      let frame: number;
      const draw = () => {
        if (!media.current) return;
        progress.setValue(Math.min(1, media.current.currentTime / length));
        frame = requestAnimationFrame(draw);
      };
      draw();
      return () => cancelAnimationFrame(frame);
    }
    // Move on the UI thread between Expo status events. Re-target from
    // the current animated position rather than jumping on each callback.
    const ahead = Math.min(length - time, rate * 0.5);
    const animation = Animated.timing(progress, {
      toValue: (time + ahead) / length, duration: 1000 * ahead / rate,
      easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [advancing, dragging, length, media, progress, rate, time]);
  const bars = Array.isArray(waveform) && waveform.length === BAR_COUNT ? waveform : null;
  const drawBars = (backgroundColor: string, opacity: number) => Array.from({ length: BAR_COUNT }, (_, i) => {
    const value = bars?.[i];
    return <View key={i} style={{ flex: 1, alignItems: "center" }}>
      <View style={{ width: "65%", maxWidth: 3.5, borderRadius: 2,
        height: Number.isInteger(value) && value >= 3 && value <= 25 ? value : 19,
        backgroundColor, opacity }} />
    </View>;
  });
  const at = (e: GestureResponderEvent) => length * Math.max(0, Math.min(1, e.nativeEvent.locationX / Math.max(1, width)));
  const seek = (seconds: number) => onSeek(Math.max(0, Math.min(length, seconds)));
  const accent = color === "#fff" ? "#BDEEFF" : "#329AF5";
  return (
    <View style={{ width: 258, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Приостановить голосовое сообщение" : "Воспроизвести голосовое сообщение"}
        onPress={onToggle} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={playing ? "pause" : "play"} size={30} color={color} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, marginRight: 6 }}>
        <View accessible accessibilityRole="adjustable" accessibilityLabel="Перемотка голосового сообщения"
          accessibilityValue={{ min: 0, max: Math.ceil(length), now: Math.floor(time), text: voiceTime(time) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={e => seek(time + (e.nativeEvent.actionName === "increment" ? 5 : -5))}
          onLayout={e => { setWidth(e.nativeEvent.layout.width); }}
          onStartShouldSetResponder={() => length > 0}
          onResponderGrant={e => setDrag(at(e))}
          onResponderMove={e => setDrag(at(e))}
          onResponderRelease={e => { seek(at(e)); setDrag(null); }}
          onResponderTerminate={() => setDrag(null)}
          style={{ height: 44, justifyContent: "center" }}>
          <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center" }}>
            {drawBars(color, 0.44)}
            {width > 0 && (advancing || time > 0) ? (
              <View style={{ position: "absolute", width, height: 26, overflow: "hidden" }}>
                <Animated.View style={{ width, height: 26, overflow: "hidden", transform: [{ translateX: clip }] }}>
                  <Animated.View style={{ flexDirection: "row", alignItems: "center", height: 26, transform: [{ translateX: counter }] }}>
                    {drawBars(accent, 1)}
                  </Animated.View>
                </Animated.View>
              </View>
            ) : null}
            <Animated.View style={{ position: "absolute", left: -6, transform: [{ translateX: position }], width: 12, height: 12, borderRadius: 6, backgroundColor: accent }} />
          </View>
        </View>
        {/* Share the chat's metadata row with the timestamp on the right. */}
        <Text pointerEvents="none" style={{ position: "absolute", top: 45, left: 0, color, opacity: 0.76, fontSize: 12, fontVariant: ["tabular-nums"] }}>
          {voiceTime(time || (playing || drag !== null ? 0 : length))}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Скорость воспроизведения ${rate}×`}
        accessibilityHint="Переключить скорость голосовых сообщений" onPress={cycleVoiceRate}
        style={{ minWidth: 44, height: 44, justifyContent: "center" }}>
        <View style={{ paddingHorizontal: 5, paddingVertical: 4, borderRadius: 14, alignItems: "center",
          backgroundColor: color === "#fff" ? "rgba(0,0,0,0.22)" : "rgba(142,116,188,0.22)" }}>
          <Text numberOfLines={1} style={{ color, fontSize: 13, fontWeight: "700" }}>{rate}×</Text>
        </View>
      </Pressable>
    </View>
  );
}
