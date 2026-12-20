import { createElement, useEffect, useRef, useState } from "react";
import { voiceTime } from "./types";
import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { VoicePreview } from "./VoicePreview";

export function VoicePlayer({ uri, duration = 0, color = "#222", compact = false }: { uri: string; duration?: number; color?: string; compact?: boolean }) {
  const media = useRef<HTMLAudioElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false), [current, setCurrent] = useState(0), [length, setLength] = useState(duration);
  useEffect(() => { const audio = media.current; return () => { audio?.pause(); audio?.removeAttribute("src"); }; }, [uri, attempt]);
  return (
    <View style={{ ...(compact ? { minWidth: 0 } : { width: 230, maxWidth: "100%" }), gap: 5 }}>
      {compact ? <VoicePreview playing={playing} current={current} duration={length} color={color} onToggle={() => {
        const audio = media.current;
        if (!audio) return;
        if (audio.paused) { setFailed(false); void audio.play().catch(() => setFailed(true)); } else audio.pause();
      }} /> : <Text style={{ color, fontSize: 12 }}>Голосовое сообщение{duration > 0 ? ` · ${voiceTime(duration)}` : ""}</Text>}
      {createElement("audio", {
        ref: media,
        key: attempt, src: uri, controls: !compact, preload: compact ? "metadata" : "none", "aria-label": "Голосовое сообщение",
        style: compact ? { display: "none" } : { width: "100%", height: 42 },
        onPlay: (e: { currentTarget: HTMLAudioElement }) => { setPlaying(true); document.querySelectorAll("audio").forEach((a) => { if (a !== e.currentTarget) a.pause(); }); },
        onPause: () => setPlaying(false), onEnded: () => setPlaying(false),
        onTimeUpdate: (e: { currentTarget: HTMLAudioElement }) => setCurrent(e.currentTarget.currentTime),
        onLoadedMetadata: (e: { currentTarget: HTMLAudioElement }) => { const n = e.currentTarget.duration; if (Number.isFinite(n) && n > 0) setLength(n); },
        onError: () => setFailed(true),
      })}
      {failed ? <Pressable accessibilityRole="button" onPress={() => { setFailed(false); setAttempt((n) => n + 1); }}><Text style={{ color, fontSize: 12 }}>Не удалось воспроизвести. Повторить</Text></Pressable> : null}
    </View>
  );
}
