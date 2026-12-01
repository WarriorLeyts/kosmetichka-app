import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "@/api";
import { useAuth } from "@/store/auth";
import { TitleBar } from "@/components/iosui/TitleBar";
import { GradientButton, OutlineButton } from "@/components/iosui/Buttons";
import { WholesaleProofForm } from "@/components/WholesaleProof";
import { clearProofDraft, loadProofDraft, removeProofFile, saveProofDraft, type ProofDraft, type ProofFile } from "@/proofs/storage";
import { useIOS } from "@/ios";
import { IOSField } from "@/components/iosui/Field";

export default function Proofs() {
  const c = useIOS(), insets = useSafeAreaInsets();
  const customerId = useAuth(s => s.customer?.id);
  const [draft, setDraft] = useState<ProofDraft | null>(null), [files, setFiles] = useState<ProofFile[]>([]);
  const [received, setReceived] = useState(0), [error, setError] = useState(""), [progress, setProgress] = useState("");
  const [statusKnown, setStatusKnown] = useState(false), [needsResume, setNeedsResume] = useState(false);
  const [login, setLogin] = useState(""), [password, setPassword] = useState(""), [resuming, setResuming] = useState(false), [discardOpen, setDiscardOpen] = useState(false);
  const [busy, setBusy] = useState(false), [preparing, setPreparing] = useState(false), [ready, setReady] = useState(false), [completed, setCompleted] = useState(false);
  const [sentDraft, setSentDraft] = useState<Pick<ProofDraft, "registration" | "autoLogin"> | null>(null);
  const sending = useRef(false), controller = useRef<AbortController | null>(null), mounted = useRef(true), current = useRef<ProofDraft | null>(null);
  const autoStarted = useRef<string | null>(null);
  const autoUpload = useRef<() => void>(() => {});
  const generation = useRef(0);
  const persist = async (next: ProofDraft) => { current.current = next; setDraft(next); await saveProofDraft(next); };
  const load = useCallback(async (preferred?: ProofDraft) => {
    const mine = ++generation.current;
    try {
      const customer = useAuth.getState().customer;
      if (customer?.id !== customerId) return;
      setReady(false);
      setStatusKnown(false); setNeedsResume(false);
      autoStarted.current = null;
      const stored = preferred ?? await loadProofDraft();
      if (!mounted.current || mine !== generation.current || useAuth.getState().customer?.id !== customerId) return;
      const active = stored && (customer?.id === stored.customerId || !customer && stored.registration) ? stored : null;
      let next = active ?? (customer ? { customerId: customer.id, token: null, registration: false, autoLogin: true, message: "", files: [], createdAt: Date.now() } : null);
      if (!next) throw new Error("Не удалось найти незавершённую загрузку. Войдите в аккаунт или напишите в поддержку.");
      current.current = next; setDraft(next);
      if (next.login) setLogin(next.login);
      let status;
      try { status = await api.proofStatus(next.token); }
      catch (e) {
        // An expired upload pass must not override a valid login to the same account.
        if (!(e instanceof ApiError) || e.status !== 401 || !next.token || customer?.id !== next.customerId) throw e;
        status = await api.proofStatus(null);
        next = { ...next, token: null };
      }
      if (!mounted.current || mine !== generation.current || useAuth.getState().customer?.id !== customerId) return;
      const savedIds = new Set(status.files.map(f => f.uploadId));
      const remaining = next.files.filter(f => !savedIds.has(f.id));
      setReceived(status.files.length); setStatusKnown(true); setFiles(remaining);
      for (const sent of next.files.filter(f => savedIds.has(f.id))) await removeProofFile(sent);
      if (active) await saveProofDraft({ ...next, files: remaining });
      current.current = { ...next, files: remaining }; setDraft(current.current);
      setError(next.registration && !remaining.length && !status.files.length ? "Выберите фото или видео, чтобы завершить отправку заявки." : ""); setReady(true);
    } catch (e) {
      if (mounted.current && mine === generation.current) {
        const expired = e instanceof ApiError && e.status === 401;
        setNeedsResume(expired);
        setError(expired ? "Доступ к сохранённой загрузке истёк. Подтвердите, что это ваша заявка, чтобы продолжить отправку." : e instanceof Error ? e.message : "Не удалось проверить загрузку");
      }
    }
  }, [customerId]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; controller.current?.abort(); }; }, [load]);

  const resume = async () => {
    const saved = current.current;
    if (!saved || resuming || sending.current) return;
    const mine = generation.current;
    setResuming(true); setError("");
    try {
      const result = await api.resumeProofs(saved.customerId, login.trim(), password);
      if (!mounted.current || mine !== generation.current) return;
      if (result.proofCustomerId !== saved.customerId) throw new Error("Не удалось подтвердить владельца заявки");
      const next = { ...saved, token: result.proofToken, login: login.trim() };
      await persist(next); setPassword("");
      await load(next);
    } catch (e) { if (mounted.current && mine === generation.current) setError(e instanceof Error ? e.message : "Не удалось восстановить отправку"); }
    finally { if (mounted.current) setResuming(false); }
  };
  const startNewRegistration = async () => {
    if (resuming || sending.current) return;
    setResuming(true);
    try {
      const saved = current.current;
      await clearProofDraft();
      ++generation.current; controller.current?.abort();
      if (saved) for (const file of saved.files) await removeProofFile(file);
      current.current = null;
      router.replace("/register");
    } catch { setError("Не удалось удалить черновик с устройства. Попробуйте ещё раз."); }
    finally { if (mounted.current) setResuming(false); }
  };

  const changeFiles = (selected: ProofFile[]) => {
    if (sending.current || !current.current) return;
    setFiles(selected); void persist({ ...current.current, files: selected }).catch(() => setError("Не удалось сохранить загрузку на устройстве. Не закрывайте экран до завершения отправки."));
  };
  const finish = async (discardFailed: boolean) => {
    const currentDraft = current.current; if (!currentDraft) return;
    await api.completeProofs(currentDraft.token, discardFailed);
    await clearProofDraft();
    for (const file of currentDraft.files) await removeProofFile(file);
    current.current = null; setFiles([]); setSentDraft({ registration: currentDraft.registration, autoLogin: currentDraft.autoLogin }); setCompleted(true); setProgress("");
    if (currentDraft.registration && currentDraft.autoLogin) { await useAuth.getState().refresh(); }
  };
  const upload = async () => {
    if (sending.current || !ready || !current.current || !files.length) return;
    const owner = useAuth.getState().customer?.id;
    if (owner ? owner !== current.current.customerId : !current.current.registration) return;
    const mine = generation.current, token = current.current.token, ctl = new AbortController();
    sending.current = true; setBusy(true); setError(""); controller.current = ctl;
    const batch = [...files];
    try {
      for (let i = 0; i < batch.length; i++) {
        if (ctl.signal.aborted || mine !== generation.current) return;
        setProgress(`Файл ${i + 1} из ${batch.length} · 0%`);
        await api.uploadProof(batch[i], token, { signal: ctl.signal, onProgress: p => { if (mounted.current && mine === generation.current) setProgress(p === 100 ? "Сохраняем файл на сервере…" : `Файл ${i + 1} из ${batch.length} · ${p}%`); } });
        if (!mounted.current || mine !== generation.current) return;
        const next: ProofDraft = { ...current.current!, files: current.current!.files.filter(f => f.id !== batch[i].id) };
        current.current = next; await saveProofDraft(next); await removeProofFile(batch[i]);
        if (mounted.current) { setFiles(next.files); setDraft(next); setReceived(n => n + 1); }
      }
      if (mounted.current && mine === generation.current) await finish(false);
    } catch (e) { if (mounted.current && mine === generation.current) setError(e instanceof Error ? e.message : "Файл не загрузился. Повторите отправку."); }
    finally { sending.current = false; if (mounted.current) { setBusy(false); setProgress(""); } }
  };
  const finishReceived = async (discardFailed: boolean) => {
    if (!received || sending.current || preparing) return;
    sending.current = true; setBusy(true);
    try { await finish(discardFailed); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось завершить загрузку"); }
    finally { sending.current = false; setBusy(false); }
  };
  // Register already saved the selected files. Send them on arrival/resume; only failures need a tap.
  // One automatic attempt per load avoids a retry loop on a bad connection. Upload IDs make reloads safe.
  autoUpload.current = () => { if (files.length) void upload(); else void finishReceived(false); };
  useEffect(() => {
    const d = current.current;
    if (!ready || completed || sending.current || !d?.registration || (!d.files.length && !received)) return;
    const key = `${d.customerId}:${d.createdAt}`;
    if (autoStarted.current === key) return;
    autoStarted.current = key;
    autoUpload.current();
  }, [ready, busy, completed, files.length, received, draft?.customerId, draft?.createdAt]);
  const completeReceived = () => {
    if (!received || sending.current) return;
    if (preparing) return;
    if (files.length) Alert.alert("Завершить с полученными файлами?", `Менеджер получит ${received} файлов. Неотправленных: ${files.length}.`, [{ text: "Продолжить загрузку", style: "cancel" }, { text: "Завершить", onPress: () => void finishReceived(true) }]);
    else void finishReceived(true);
  };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 18, paddingBottom: insets.bottom + 32, gap: 16 }} keyboardShouldPersistTaps="handled">
    <TitleBar title={(completed ? sentDraft?.registration : draft?.registration) ? "Отправка заявки" : "Фото и видео магазина"} />
    {completed ? <>
      <Text style={{ color: c.label, fontSize: 22, fontWeight: "700" }}>{sentDraft?.registration ? "Заявка отправлена" : "Файлы получены"}</Text>
      <Text style={{ color: c.secondary }}>{sentDraft?.registration && !sentDraft.autoLogin ? "Заявка передана менеджеру вместе с фото и видео. Он проверит её и свяжется с вами." : "Менеджер сможет посмотреть фото и видео в вашей карточке."}</Text>
      <GradientButton title={sentDraft?.autoLogin ? "Перейти в каталог" : "На главную"} onPress={() => router.replace(sentDraft?.autoLogin ? "/catalog" : "/")} />
    </> : <>
      <Text style={{ color: c.label, fontSize: 18, fontWeight: "700" }}>{needsResume ? "Сохранённая заявка" : draft?.registration ? error ? "Нужно повторить отправку" : "Отправляем фото и видео…" : "Добавьте фото или видео"}</Text>
      <Text style={{ color: c.secondary }}>{draft?.registration ? "Фото и видео отправляются автоматически вместе с заявкой. Дождитесь окончания отправки. При сбое выбранные файлы сохранятся для повторной попытки." : "Подойдут фотографии или видео магазина либо онлайн-заказов. Большие фотографии сжимаются перед отправкой."}</Text>
      <Text accessibilityLiveRegion="polite" style={{ color: c.label, fontWeight: "600" }}>{statusKnown ? `Получено сервером: ${received} файлов` : error ? "Получение файлов пока не удалось проверить" : "Проверяем полученные файлы…"}</Text>
      {error ? <Text accessibilityRole="alert" style={{ color: "#E5484D" }}>{error}</Text> : null}
      {error ? <Pressable onPress={() => router.push("/info")} accessibilityRole="button"><Text style={{ color: "#8b3dff", fontWeight: "600" }}>Связаться с поддержкой</Text></Pressable> : null}
      {needsResume ? <View>
        <Text style={{ color: c.secondary, marginBottom: 14 }}>Введите телефон или email и пароль, указанные в этой заявке. Сохранённые файлы отправятся автоматически.</Text>
        <IOSField label="Телефон или email заявки" value={login} onChangeText={setLogin} autoCapitalize="none" autoCorrect={false} editable={!resuming} />
        <IOSField label="Пароль от заявки" value={password} onChangeText={setPassword} password editable={!resuming} />
        <GradientButton title="Продолжить отправку" onPress={() => void resume()} loading={resuming} disabled={!login.trim() || !password} />
        <Pressable onPress={() => setDiscardOpen(true)} disabled={resuming} accessibilityRole="button" style={{ paddingVertical: 18 }}><Text style={{ color: "#8b3dff", textAlign: "center", fontWeight: "600" }}>Это другая заявка — начать регистрацию</Text></Pressable>
        {discardOpen ? <View style={{ backgroundColor: c.cell, borderRadius: 16, padding: 16, gap: 12 }}>
          <Text style={{ color: c.label, fontWeight: "700" }}>Удалить сохранённый черновик с устройства?</Text>
          <Text style={{ color: c.secondary }}>Фото и видео из черновика нужно будет выбрать заново. Уже созданный аккаунт и полученные сервером файлы сохранятся.</Text>
          <OutlineButton title="Оставить черновик" onPress={() => setDiscardOpen(false)} disabled={resuming} />
          <GradientButton title="Удалить черновик" onPress={() => void startNewRegistration()} loading={resuming} />
        </View> : null}
      </View> : !ready ? <OutlineButton title="Проверить загрузку" onPress={() => void load()} /> : null}
      {ready && received < 10 && (!draft?.registration || !!error) ? <WholesaleProofForm shopType={null} setShopType={() => {}} hideShopType maxFiles={Math.max(0, 10 - received)} files={files} setFiles={changeFiles} errors={{}} disabled={busy} onPreparing={setPreparing} /> : null}
      {busy ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><ActivityIndicator color="#8b3dff" /><Text accessibilityLiveRegion="polite" style={{ color: c.label }}>{progress || "Завершаем отправку…"}</Text></View> : null}
      {files.length && (!draft?.registration || !!error) ? <GradientButton title={busy ? progress || "Отправляем…" : error ? "Повторить отправку" : `Отправить файлы · ${files.length}`} disabled={!ready || preparing} loading={busy} onPress={() => void upload()} /> : null}
      {received > 0 && !busy ? <OutlineButton title={files.length ? `Завершить с загруженными файлами · ${received}` : "Завершить отправку"} onPress={completeReceived} /> : null}
      {draft?.registration && !busy && !!error ? <Pressable onPress={() => router.replace("/")} accessibilityRole="button"><Text style={{ color: c.secondary, textAlign: "center", padding: 12 }}>Продолжить загрузку позже</Text></Pressable> : null}
    </>}
  </ScrollView></KeyboardAvoidingView>;
}
