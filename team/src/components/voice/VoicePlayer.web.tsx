import { createElement, useEffect, useRef, useState } from "react";
import { useVoiceRate } from "./voiceRate";
import { VoiceWave } from "./VoiceWave";
import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { VoicePreview } from "./VoicePreview";

export function VoicePlayer({ uri, waveform, duration = 0, color = "#222", compact = false }: { uri: string; waveform?: unknown; duration?: number; color?: string; compact?: boolean }) {
  const media = useRef<HTMLAudioElement | null>(null);
  const pending = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false), [current, setCurrent] = useState(0), [length, setLength] = useState(duration);
  useEffect(() => { const audio = media.current; return () => { audio?.pause(); audio?.removeAttribute("src"); }; }, [uri, attempt]);
  const rate = useVoiceRate();
  useEffect(() => {
    const audio = media.current;
    if (!audio || compact) return;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    audio.preservesPitch = true;
  }, [rate, compact, attempt, uri]);
  const toggle = () => {
    const audio = media.current;
    if (!audio) return;
    if (audio.paused) { setFailed(false); void audio.play().catch(() => setFailed(true)); } else audio.pause();
  };
  const seek = (seconds: number) => {
    const audio = media.current;
    if (!audio) return;
    setCurrent(seconds);
    if (!audio.readyState) {
      pending.current = seconds;
      audio.preload = "metadata";
      if (audio.networkState !== 2) audio.load();
      return;
    }
    try { audio.currentTime = seconds; } catch { setFailed(true); }
  };
  return (
    <View style={{ minWidth: 0, maxWidth: "100%" }}>
      {compact ? <VoicePreview playing={playing} current={current} duration={length} color={color} onToggle={toggle} />
        : <VoiceWave rate={rate} advancing={playing} media={media} waveform={waveform} playing={playing} current={current} duration={length} color={color} onToggle={toggle} onSeek={seek} />}
      {createElement("audio", {
        ref: media,
        key: uri + attempt, src: uri, controls: false, preload: compact || !duration ? "metadata" : "none", "aria-label": "Голосовое сообщение",
        style: { display: "none" },
        onPlay: (e: { currentTarget: HTMLAudioElement }) => { setPlaying(true); document.querySelectorAll("audio").forEach((a) => { if (a !== e.currentTarget) a.pause(); }); },
        onPause: () => setPlaying(false), onEnded: () => { setPlaying(false); setCurrent(0); },
        onTimeUpdate: (e: { currentTarget: HTMLAudioElement }) => { if (pending.current === null) setCurrent(e.currentTarget.ended ? 0 : e.currentTarget.currentTime); },
        onLoadedMetadata: (e: { currentTarget: HTMLAudioElement }) => {
          const n = e.currentTarget.duration;
          if (Number.isFinite(n) && n > 0) setLength(n);
          if (pending.current !== null) {
            const seconds = pending.current;
            pending.current = null;
            seek(seconds);
          }
        },
        onError: () => setFailed(true),
      })}
      {failed ? <Pressable style={{ marginTop: compact ? 4 : 18 }} accessibilityRole="button" onPress={() => { setFailed(false); setAttempt((n) => n + 1); }}><Text style={{ color, fontSize: 12 }}>Не удалось воспроизвести. Повторить</Text></Pressable> : null}
    </View>
  );
}
