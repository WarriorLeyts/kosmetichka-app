import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useVoiceRate } from "./voiceRate";
import { VoiceWave } from "./VoiceWave";
import { VoicePreview } from "./VoicePreview";
// Compare JS references only. Expo releases the native player before our cleanup,
// so even reading player.id during unmount can throw on iOS.
let active: ReturnType<typeof useAudioPlayer> | null = null;
export function stopVoicePlayback() { active?.pause(); active = null; }

export function VoicePlayer({ uri, waveform, duration = 0, color = "#222", compact = false }: { uri: string; waveform?: unknown; duration?: number; color?: string; compact?: boolean }) {
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const rate = useVoiceRate();
  useEffect(() => {
    if (status.isLoaded && !compact) player.setPlaybackRate(rate);
  }, [player, status.isLoaded, compact, rate]);
  const loaded = useRef(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    return () => { if (active === player) active = null; };
  }, [player]);
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    if (!status.isLoaded || pending === null) return;
    let live = true;
    player.seekTo(pending).catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setPending(null); });
    return () => { live = false; };
  }, [pending, status.isLoaded, player]);
  const seek = (seconds: number) => {
    try {
      if (!loaded.current) { player.replace(uri); loaded.current = true; }
      setPending(seconds);
    } catch { setError(true); }
  };
  const toggle = async () => {
    try {
      setError(false);
      if (status.playing) { player.pause(); return; }
      stopVoicePlayback();
      active = player;
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (active !== player) return;
      if (!loaded.current) { player.replace(uri); loaded.current = true; }
      if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) await player.seekTo(0);
      if (active === player) {
        if (!compact) player.setPlaybackRate(rate);
        player.play();
      }
    } catch { loaded.current = false; setError(true); }
  };
  const length = Number.isFinite(status.duration) && status.duration > 0 ? status.duration : duration;
  if (compact) return <View style={{ minWidth: 0 }}>
    <VoicePreview playing={status.playing} current={status.currentTime} duration={length} color={color} onToggle={() => void toggle()} />
    {error ? <Text style={{ color, fontSize: 12 }}>Не удалось воспроизвести. Нажмите ещё раз.</Text> : null}
  </View>;
  return (
    <View style={{ maxWidth: "100%" }}>
      <VoiceWave rate={rate} advancing={status.playing && !status.isBuffering && pending === null} waveform={waveform} playing={status.playing} current={pending ?? (status.didJustFinish ? 0 : status.currentTime)}
        duration={length} color={color} onSeek={seek} onToggle={() => void toggle()} />
      {error ? <Text style={{ color, marginTop: 18, fontSize: 12 }}>Не удалось воспроизвести. Нажмите ещё раз.</Text> : null}
    </View>
  );
}
