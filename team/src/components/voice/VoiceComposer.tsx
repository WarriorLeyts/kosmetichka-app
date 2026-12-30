import { brandFill } from "@/brandFill";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { VoicePlayer } from "./VoicePlayer";
import { useVoiceRecording } from "./useVoiceRecording";
import { voiceTime, voiceEnvelope, type VoiceFile } from "./types";

/** One tap records in the chat input; stopping opens a local preview, never sends automatically. */
export function VoiceComposer({ onClose, onSend, dark = false }: { onClose: () => void; onSend: (file: VoiceFile) => Promise<void>; dark?: boolean }) {
  const { phase, file, elapsed, level, error, start, stop } = useVoiceRecording();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [bars, setBars] = useState<number[]>(() => Array(18).fill(3));
  const samples = useRef<number[]>([]);
  const sendingRef = useRef(false), alive = useRef(true), close = useRef(onClose);
  close.current = onClose;
  const color = dark ? "#FAF7FD" : "#201729", accent = dark ? "#D5B5FF" : "#8b3dff";
  useEffect(() => { alive.current = true; void start(); return () => { alive.current = false; }; }, [start]);
  useFocusEffect(useCallback(() => () => { if (!sendingRef.current) close.current(); }, []));
  useEffect(() => {
    if (phase === "recording" && Number.isFinite(level)) samples.current.push(Math.max(0, level));
    if (phase === "recording") setBars(previous => [...previous.slice(1), 3 + Math.min(1, Math.sqrt(Math.max(0, level))) * 23]);
  }, [phase, elapsed, level]);
  const send = async () => {
    if (phase !== "ready" || !file || sendingRef.current) return;
    sendingRef.current = true; setSending(true); setSendError("");
    try { await onSend({ ...file, waveform: voiceEnvelope(samples.current) }); if (alive.current) onClose(); }
    catch (e) { if (alive.current) setSendError(e instanceof Error ? e.message : "Не отправлено. Попробуйте ещё раз."); }
    finally { sendingRef.current = false; if (alive.current) setSending(false); }
  };
  const status = phase === "recording" ? "Идёт запись · до 5 минут" : phase === "ready" ? "Прослушайте перед отправкой" : phase === "starting" ? "Включаем микрофон…" : phase === "stopping" ? "Сохраняем запись…" : "Запись не началась";
  return <View testID="inline-voice-composer" style={styles.container}>
    <Text accessibilityLiveRegion="polite" style={[styles.status, { color: phase === "recording" ? dark ? "#FF85BA" : "#BD1767" : color }]}>{status}</Text>
    <View style={[styles.row, { backgroundColor: dark ? "#352044" : "#F3EBFC" }]}>
      <Pressable onPress={() => { if (!sendingRef.current) onClose(); }} disabled={sending} accessibilityRole="button" accessibilityLabel="Удалить голосовую запись" accessibilityState={{ disabled: sending }} style={[styles.round, { opacity: sending ? 0.5 : 1 }]}><Ionicons name="trash-outline" size={23} color={accent} /></Pressable>
      {phase === "ready" && file ? <View pointerEvents={sending ? "none" : "auto"} style={styles.preview}><VoicePlayer compact uri={file.uri} duration={file.duration} color={accent} /></View> : <View style={styles.recording}>
        {phase === "starting" || phase === "stopping" ? <ActivityIndicator color={accent} /> : <View style={styles.dot} />}
        <Text accessibilityLabel={`Длительность записи ${voiceTime(elapsed)}`} style={[styles.time, { color }]}>{voiceTime(elapsed)}</Text>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wave}>{bars.map((height, i) => <View key={i} style={{ flex: 1, maxWidth: 4, height, borderRadius: 2, backgroundColor: accent }} />)}</View>
      </View>}
      {phase === "recording" || phase === "ready" || phase === "idle" ? <Pressable onPress={phase === "recording" ? () => void stop() : phase === "ready" ? () => void send() : () => void start()} disabled={sending} accessibilityRole="button" accessibilityLabel={phase === "recording" ? "Остановить запись" : phase === "ready" ? "Отправить голосовое сообщение" : "Повторить запись"} accessibilityState={{ disabled: sending, busy: sending }} style={{ opacity: sending ? 0.6 : 1 }}>
        <LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.primary}>
          {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name={phase === "recording" ? "stop" : phase === "ready" ? "paper-plane-outline" : "mic-outline"} size={18} color="#fff" />}
          <Text style={styles.white}>{sending ? "…" : phase === "recording" ? "Стоп" : phase === "ready" ? "Отправить" : "Повторить"}</Text>
        </LinearGradient>
      </Pressable> : null}
    </View>
    {error || sendError ? <Text accessibilityRole="alert" style={{ color: dark ? "#FFB4B4" : "#B42318", fontSize: 13, lineHeight: 18 }}>{error || sendError}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, gap: 7 },
  status: { fontSize: 12, lineHeight: 17, textAlign: "center" },
  row: { minHeight: 58, borderRadius: 26, padding: 6, flexDirection: "row", alignItems: "center", gap: 4 },
  round: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22 },
  recording: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#E82C87" },
  time: { fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  wave: { flex: 1, minWidth: 12, height: 30, flexDirection: "row", alignItems: "center", justifyContent: "space-evenly", overflow: "hidden", gap: 2 },
  preview: { flex: 1, minWidth: 0 },
  primary: { minHeight: 44, borderRadius: 22, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  white: { color: "#fff", fontWeight: "600", fontSize: 13 },
});
