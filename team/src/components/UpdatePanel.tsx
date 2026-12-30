import { release } from "@/otaRelease";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { nativeApplicationVersion, nativeBuildVersion } from "expo-application";
import * as Updates from "expo-updates";
import { useEffect } from "react";
import { Alert, AppState, Platform, Text, View } from "react-native";
import { create } from "zustand";
import { requiredApk, type ApkRelease } from "@/apkRelease";
import { activationForLaunch, readActivation, updateStatus, type Activation } from "@/updateStatus";
import { useIOS } from "@/ios";
import { Row, Section } from "./iosui/List";

const key = "team-ota-activation-v1";
const started = Date.now();
const android = Platform.OS === "android";
export const releaseBase = "https://github.com/WarriorLeyts/kosmetichka-app/releases/download/team-" + (android ? "android" : "ios") + "-latest/";
type State = {
  activation?: Activation | null;
  release: ApkRelease | null;
  native: "idle" | "checking" | "ok" | "failed";
  manual: "idle" | "checking" | "downloading" | "failed" | "ok";
};
export const useRelease = create<State>(() => ({ release: null, native: "idle", manual: "idle" }));
const set = useRelease.setState;

async function recordLaunch() {
  let prev: Activation | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    prev = readActivation(raw && JSON.parse(raw));
  } catch { /* Still show this session's active update. */ }
  const activation = activationForLaunch(prev, Updates.updateId, Updates.isEmbeddedLaunch, started, release);
  set({ activation });
  if (activation && activation !== prev) await AsyncStorage.setItem(key, JSON.stringify(activation)).catch(() => {});
}

async function checkNative() {
  if (useRelease.getState().native === "checking") return;
  set({ native: "checking" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(releaseBase + "team-update.json", { signal: controller.signal, credentials: "omit", cache: "no-store" });
    if (!res.ok) throw new Error("Missing release");
    const data = await res.json();
    if (data?.applicationId !== "ru.kosmetichkaopt.team" || !Number.isSafeInteger(data.build) ||
        !/^[1-9]\d*$/.test(data.runtimeVersion) || !/^[a-f0-9]{64}$/.test(data.sha256)) throw new Error("Invalid release");
    set({ native: "ok", release: requiredApk(data, Updates.runtimeVersion, nativeBuildVersion) });
  } catch { set({ native: "failed" }); }
  finally { clearTimeout(timer); }
}

let recorded = false;
export function useUpdateStartup() {
  useEffect(() => {
    if (!recorded) {
      recorded = true;
      void recordLaunch();
    }
    if (__DEV__ || !Updates.runtimeVersion || !nativeBuildVersion) return;
    let last = 0;
    const check = () => {
      if (AppState.currentState !== "active" || Date.now() - last < 900000) return;
      last = Date.now();
      void checkNative();
    };
    check();
    const sub = AppState.addEventListener("change", check);
    return () => sub.remove();
  }, []);
}

async function check() {
  const { manual } = useRelease.getState();
  if (manual === "checking" || manual === "downloading") return;
  set({ manual: "checking" });
  try {
    const [result] = await Promise.all([Updates.checkForUpdateAsync(), checkNative()]);
    if (!useRelease.getState().release && (result.isAvailable || result.isRollBackToEmbedded)) {
      set({ manual: "downloading" });
      await Updates.fetchUpdateAsync();
    }
    set({ manual: "ok" });
  } catch { set({ manual: "failed" }); }
}

function restart() {
  Alert.alert("Перезапустить Team?", "Сохраните изменения перед перезапуском.", [
    { text: "Отмена", style: "cancel" },
    { text: "Перезапустить", onPress: () => void Updates.reloadAsync().catch(() => Alert.alert("Закройте и снова откройте Team")) },
  ]);
}

export function UpdatePanel({ install }: { install: () => void }) {
  const c = useIOS();
  const u = Updates.useUpdates();
  const { activation, release, manual, native } = useRelease();
  const [title, color, action] = updateStatus({
    build: release?.build ?? null, pending: u.isUpdatePending,
    checking: u.isChecking || manual === "checking" || native === "checking",
    downloading: u.isDownloading || manual === "downloading",
    failed: native === "failed" || manual === "failed" || !!u.checkError || !!u.downloadError,
    available: u.isUpdateAvailable, enabled: Updates.isEnabled,
    checked: native === "ok" && (!!u.lastCheckForUpdateTimeSinceRestart || manual === "ok"),
  });
  const date = activation && new Date(activation.at).toLocaleString("ru-RU", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <Section header="Обновление приложения">
      <View style={{ padding: 16, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: c.label, fontWeight: "600", fontSize: 17 }}>{title}</Text>
        </View>
        <Text style={{ color: c.secondary }}>Версия приложения · {nativeApplicationVersion ?? "—"}</Text>
        {Updates.isEmbeddedLaunch && <Text style={{ color: c.secondary }}>Запущена встроенная версия</Text>}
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
      </View>
      {action === "install" && <Row icon="download" title="Установить обновление" onPress={install} />}
      {action === "restart" && <Row icon="refresh" title="Перезапустить" onPress={restart} />}
      {(action === "check" || action === "download") && <Row icon="cloud-download"
        title={action === "check" ? "Проверить обновления" : "Загрузить обновление"} onPress={check} />}
    </Section>
  );
}
