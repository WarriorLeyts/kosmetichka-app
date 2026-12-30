import AsyncStorage from "@react-native-async-storage/async-storage";
import { nativeApplicationVersion } from "expo-application";
import * as Updates from "expo-updates";
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { useIOS } from "@/ios";
import { activationForLaunch, type Activation } from "@/updateActivation";

const key = "customer-ota-activation-v1";
const started = Date.now();

async function recordLaunch() {
  let prev: Activation | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    const saved = raw && JSON.parse(raw);
    if (typeof saved?.id === "string" && Number.isFinite(saved.at) && saved.at > 0) prev = saved;
  } catch { /* The active update is still available for this session. */ }
  const current = activationForLaunch(prev, Updates.updateId, Updates.isEmbeddedLaunch, started);
  if (current && current !== prev) await AsyncStorage.setItem(key, JSON.stringify(current)).catch(() => {});
  return current;
}

// Capture the launch even when the profile is never opened.
const launch = Platform.OS === "web" ? Promise.resolve(null) : recordLaunch();

export function AppUpdateInfo() {
  const c = useIOS();
  const [activation, setActivation] = useState<Activation | null>();
  useEffect(() => { void launch.then(setActivation); }, []);
  const state = Updates.useUpdates();
  const pending = state.isUpdatePending;
  const status = !Updates.isEnabled ? "Обновления по воздуху отключены"
    : pending ? "Обновление загружено. Перезапустите приложение"
    : state.isDownloading ? "Загружаем обновление…"
    : state.isChecking ? "Проверяем обновления…"
    : Updates.isEmbeddedLaunch ? "Запущена встроенная версия"
    : "Обновление по воздуху установлено";
  const date = activation && new Date(activation.at).toLocaleString("ru-RU", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <View style={{ marginTop: 22, padding: 16, borderRadius: 18, gap: 7, backgroundColor: c.cell }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "600", color: c.label }}>Обновление приложения</Text>
      <Text style={{ color: c.label }}>Версия приложения · {nativeApplicationVersion ?? "—"}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: pending ? "#9747FF" : Updates.isEmbeddedLaunch ? "#86868B" : "#22B573" }} />
        <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: c.label }}>{status}</Text>
      </View>
      <Text style={{ color: c.secondary }}>{date ? "Последнее обновление по воздуху · " + date :
        activation === undefined ? "Проверяем дату…" : "Обновлений по воздуху пока не зафиксировано"}</Text>
    </View>
  );
}
