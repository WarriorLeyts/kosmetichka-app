import { useEffect } from "react";
import { ActivityIndicator, Alert, AppState, Linking, Modal, Pressable, Text, View } from "react-native";
import { nativeBuildVersion } from "expo-application";
import { runtimeVersion } from "expo-updates";
import { File } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import { startActivityAsync } from "expo-intent-launcher";
import { sha256 } from "js-sha256";
import { create } from "zustand";
import { requiredApk, type ApkRelease } from "@/apkRelease";
import { colors } from "@/theme";
import { Section, Row } from "./iosui/List";

const base = "https://github.com/WarriorLeyts/kosmetichka-app/releases/download/team-android-latest/";
const apkUrl = base + "kosmetichka-team.apk";
const useUpdate = create<{ release: ApkRelease | null; progress: string }>(() => ({ release: null, progress: "" }));
const set = useUpdate.setState;

async function verify(uri: string, expected: string) {
  const file = new File(uri);
  const size = file.size;
  if (!size) throw new Error("Empty APK");
  const handle = file.open();
  const hash = sha256.create();
  try {
    for (let left = size; left > 0;) {
      const bytes = handle.readBytes(Math.min(512 * 1024, left));
      if (!bytes.length) throw new Error("Incomplete APK");
      hash.update(bytes);
      left -= bytes.length;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (hash.hex() !== expected) throw new Error("APK changed");
  } finally { handle.close(); }
}

let cancelDownload: (() => void) | null = null;

async function install() {
  const { release, progress } = useUpdate.getState();
  if (!release || progress || !FS.cacheDirectory) return;
  let cancelled = false;
  const uri = FS.cacheDirectory + "kosmetichka-team.apk";
  try {
    const download = FS.createDownloadResumable(apkUrl, uri, {}, ({ totalBytesWritten: n, totalBytesExpectedToWrite: size }) => {
      if (size > 0) set({ progress: "Загрузка обновления · " + Math.floor(n * 100 / size) + "%" });
    });
    cancelDownload = () => {
      cancelled = true;
      void download.cancelAsync().catch(() => {});
    };
    set({ progress: "Скачиваем обновление…" });
    const file = await download.downloadAsync();
    cancelDownload = null;
    if (cancelled) throw new Error("Cancelled");
    if (file?.status !== 200) throw new Error("Download failed");
    set({ progress: "Проверяем файл…" });
    await verify(uri, release.sha256);
  } catch {
    cancelDownload = null;
    await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
    set({ progress: "" });
    if (cancelled) return;
    Alert.alert("Не удалось скачать или проверить APK", "Проверьте интернет и повторите попытку в разделе «Ещё».");
    return;
  }
  set({ progress: "" });
  try {
    await startActivityAsync("android.intent.action.VIEW", {
      data: await FS.getContentUriAsync(uri), flags: 1, type: "application/vnd.android.package-archive",
    });
  } catch {
    Alert.alert("Не удалось открыть установщик", "Можно скачать APK через браузер.", [
      { text: "Отмена", style: "cancel" },
      { text: "Скачать APK", onPress: () => { void Linking.openURL(apkUrl).catch(() => Alert.alert("Не удалось открыть ссылку")); } },
    ]);
  }
}

export function TeamUpdate() {
  const progress = useUpdate(s => s.progress);
  useEffect(() => {
    if (__DEV__ || !runtimeVersion || !nativeBuildVersion) return;
    let active = true;
    let last = 0;
    let prompted = "";
    async function check() {
      if (AppState.currentState !== "active" || Date.now() - last < 15 * 60_000 || useUpdate.getState().progress) return;
      last = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(base + "team-update.json", { signal: controller.signal, credentials: "omit" });
        if (!response.ok) return;
        const release = requiredApk(await response.json(), runtimeVersion, nativeBuildVersion);
        if (!active) return;
        set({ release });
        if (!release || prompted === release.runtimeVersion || AppState.currentState !== "active") return;
        prompted = release.runtimeVersion;
        Alert.alert("Обновление Косметичка Team", "Для версии 1.0." + release.build + " нужно скачать APK. Установку подтвердите в Android. Если отложите, кнопка останется в разделе «Ещё».", [
          { text: "Позже", style: "cancel" }, { text: "Установить обновление", onPress: install },
        ]);
      } catch {
        // Offline staff must still be able to work.
      } finally { clearTimeout(timer); }
    }
    void check();
    const sub = AppState.addEventListener("change", state => { if (state === "active") void check(); });
    return () => { active = false; sub.remove(); };
  }, []);
  return progress ? <Modal visible transparent animationType="fade" onRequestClose={() => cancelDownload?.()}>
    <View style={{ flex: 1, backgroundColor: "#160a2466", alignItems: "center", justifyContent: "center" }}>
      <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 26, gap: 14 }}>
        <ActivityIndicator color={colors.violet} />
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{progress}</Text>
        {cancelDownload && <Pressable accessibilityRole="button" onPress={() => cancelDownload?.()} style={{ padding: 12 }}>
          <Text style={{ textAlign: "center", color: colors.text }}>Отменить</Text>
        </Pressable>}
      </View>
    </View>
  </Modal> : null;
}

export function TeamUpdateRow() {
  const release = useUpdate(s => s.release);
  return release ? <Section header="Приложение">
    <Row icon="download" iconBg={colors.violet} title="Установить обновление" subtitle={"Косметичка Team · 1.0." + release.build} onPress={install} />
  </Section> : null;
}
