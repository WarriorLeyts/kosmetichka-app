import { release } from "@/otaRelease";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { nativeApplicationVersion } from "expo-application";
import * as Updates from "expo-updates";
import { useEffect, useState } from "react";
import { Alert, AppState, Platform, Text, View } from "react-native";
import { create } from "zustand";
import { checkOta } from "@/otaCheck";
import { Pressable } from "@/components/Pressable";
import { useIOS } from "@/ios";
import { activationForLaunch, readActivation, type Activation } from "@/updateActivation";

const key = "customer-ota-activation-v1";
const started = Date.now();

async function recordLaunch() {
  let prev: Activation | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    prev = readActivation(raw && JSON.parse(raw));
  } catch { /* The active update is still available for this session. */ }
  const current = activationForLaunch(prev, Updates.updateId, Updates.isEmbeddedLaunch, started, release);
  if (current && current !== prev) await AsyncStorage.setItem(key, JSON.stringify(current)).catch(() => {});
  return current;
}

// Capture the launch even when the profile is never opened.
const launch = Platform.OS === "web" ? Promise.resolve(null) : recordLaunch();

const labels = {
  checking: "Проверяем обновления…",
  downloading: "Загружаем обновление…",
  ready: "Обновление готово к установке",
  current: "Новых обновлений по воздуху нет",
  failedLaunch: "Последнее обновление не запустилось",
  checkError: "Не удалось проверить обновления",
  downloadError: "Не удалось загрузить обновление",
  idle: "",
};
const usePhase = create<{ value: keyof typeof labels }>(() => ({ value: "idle" }));
let lastCheck = started;

async function check() {
  const phase = usePhase.getState().value;
  if (!Updates.isEnabled || phase === "checking" || phase === "downloading" || phase === "ready") return;
  lastCheck = Date.now();
  usePhase.setState({ value: "checking" });
  const value = await checkOta(Updates, () => usePhase.setState({ value: "downloading" }));
  usePhase.setState({ value });
}

// Expo checks on cold start. A suspended iPhone app may resume for days without that event.
export function ResumeUpdates() {
  const { isChecking, isDownloading, isUpdatePending } = Updates.useUpdates();
  useEffect(() => {
    if (!Updates.isEnabled || isChecking || isDownloading || isUpdatePending) return;
    const sub = AppState.addEventListener("change", next => {
      if (next === "active" && Date.now() - lastCheck >= 15 * 60_000) void check();
    });
    return () => sub.remove();
  }, [isChecking, isDownloading, isUpdatePending]);
  return null;
}

function applyUpdate() {
  Alert.alert("Перезапустить приложение?", "Сохраните незавершённые изменения перед перезапуском.", [
    { text: "Позже", style: "cancel" },
    { text: "Перезапустить", onPress: () => void Updates.reloadAsync().catch(() =>
      Alert.alert("Полностью закройте приложение и откройте его снова")) },
  ]);
}

export function AppUpdateInfo() {
  const c = useIOS();
  const [activation, setActivation] = useState<Activation | null>();
  useEffect(() => { void launch.then(setActivation); }, []);
  const state = Updates.useUpdates();
  const manual = usePhase(s => s.value);
  const phase = state.isUpdatePending ? "ready" : state.isDownloading ? "downloading" :
    state.isChecking ? "checking" : manual !== "idle" ? manual :
    state.downloadError ? "downloadError" : state.checkError ? "checkError" : "idle";
  const pending = phase === "ready";
  const busy = phase === "checking" || phase === "downloading";
  const status = !Updates.isEnabled ? "Обновления по воздуху отключены" :
    labels[phase] || (Updates.isEmbeddedLaunch ? "Запущена встроенная версия" : "Обновление по воздуху установлено");
  const failed = phase === "failedLaunch" || phase === "checkError" || phase === "downloadError";
  const date = activation && new Date(activation.at).toLocaleString("ru-RU", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <View style={{ marginTop: 22, padding: 16, borderRadius: 18, gap: 7, backgroundColor: c.cell }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "600", color: c.label }}>Обновление приложения</Text>
      <Text style={{ color: c.label }}>Версия приложения · {nativeApplicationVersion ?? "—"}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: failed ? "#E55656" : pending ? "#9747FF" : Updates.isEmbeddedLaunch ? "#86868B" : "#22B573" }} />
        <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: c.label }}>{status}</Text>
      </View>
      {activation ? <>
        <Text style={{ color: c.label, fontWeight: "600" }}>
          {Updates.isEmbeddedLaunch ? "Последнее обновление по воздуху" : "Обновление по воздуху"}
          {activation.number ? " №" + activation.number : " · " + activation.id.slice(0, 8).toUpperCase()}
        </Text>
        <Text style={{ color: c.secondary }}>Установлено · {date}</Text>
        {activation.notes ? <Text style={{ color: c.label, lineHeight: 20 }}><Text style={{ fontWeight: "600" }}>Что изменилось</Text>{"\n"}{activation.notes}</Text> : null}
      </> : <Text style={{ color: c.secondary }}>
        {activation === undefined ? "Проверяем дату…" : "Обновлений по воздуху пока не зафиксировано"}
      </Text>}
      {Updates.isEnabled && <Pressable accessibilityRole="button" disabled={busy}
        onPress={pending ? applyUpdate : check}
        style={{ marginTop: 6, minHeight: 46, justifyContent: "center", alignItems: "center", borderRadius: 14, backgroundColor: "#7825DB", opacity: busy ? 0.6 : 1 }}>
        <Text style={{ color: "white", fontWeight: "600" }}>{pending ? "Установить и перезапустить" : busy ? status : "Проверить обновления"}</Text>
      </Pressable>}
    </View>
  );
}
