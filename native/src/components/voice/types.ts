export const MAX_VOICE_SECONDS = 300;
export type VoiceFile = { uri: string; name: string; mime: string; waveform?: number[]; duration: number };
export type VoicePhase = "idle" | "starting" | "recording" | "stopping" | "ready";
export function voiceTime(seconds: number) {
  const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

export const BAR_COUNT = 36;

// Peak envelope, fixed-size regardless of the recording length.
export function voiceEnvelope(samples: number[]) {
  const peak = samples.reduce((max, v) => Math.max(max, v), 0);
  if (!peak) return undefined;
  return Array.from({ length: BAR_COUNT }, (_, i) => {
    const start = Math.floor(i * samples.length / BAR_COUNT);
    const end = Math.max(start + 1, Math.floor((i + 1) * samples.length / BAR_COUNT));
    const level = Math.max(...samples.slice(start, end));
    return 3 + Math.round(22 * Math.sqrt(level / peak));
  });
}
