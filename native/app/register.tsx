import { loadProofDraft, saveProofDraft } from "@/proofs/storage";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Animated, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { api, BASE_URL } from "@/api";
import { clearPendingLogout, useAuth } from "@/store/auth";
import { Captcha } from "@/components/Captcha";
import type { CaptchaStatus } from "@/captchaConfig";
import { registrationPhoneError, smsRegistrationPhone } from "@/registrationPhone";
import { tap } from "@/components/ui";
import { TitleBar } from "@/components/iosui/TitleBar";
import { IOSField } from "@/components/iosui/Field";
import { GradientButton, OutlineButton } from "@/components/iosui/Buttons";
import { AuthBackdrop } from "@/components/iosui/AuthBackdrop";
import { useIOS } from "@/ios";
import { useReduceMotion } from "@/useReduceMotion";
import { RETAIL_ENABLED, SITE_RETAIL_DISCOUNT } from "@/siteMode";
import { WholesaleProofForm, WholesaleTerms, type ProofFile, type ShopType } from "@/components/WholesaleProof";

const VIOLET = "#8b1ee6";

// strictly three customer types (no «Скидка» at registration)
const TYPES: { value: string; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: "retail", label: "Розница", desc: "Покупаю для себя", icon: "bag-handle-outline" },
  { value: "wholesale", label: "Опт / Крупный опт", desc: "Для перепродажи", icon: "storefront-outline" },
  // «Крупный опт» is not chosen at sign-up any more (the cart still gives its prices from 50 000 ₽)
];

type Errors = Partial<Record<"name" | "address" | "email" | "password" | "phone" | "smsCode" | "captcha" | "consent" | "shopType" | "proofs", string>>;

/** Fades/slides its children in when mounted (dependent fields, hints). */
function Appear({ children }: { children: ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: reduce ? 0 : 220, useNativeDriver: true }).start();
  }, [v, reduce]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }}>{children}</Animated.View>;
}

/** One customer type card; the selection look changes smoothly. */
function TypeCard({ t, selected, onPress }: { t: (typeof TYPES)[number]; selected: boolean; onPress: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const reduce = useReduceMotion();
  const a = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: selected ? 1 : 0, duration: reduce ? 0 : 200, useNativeDriver: false }).start();
  }, [selected, a, reduce]);
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${t.label}, ${t.desc}`}>
      <Animated.View
        style={[
          styles.type,
          !dark && styles.shadow,
          {
            backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [c.cell, dark ? "#2A1F38" : "#F7EDFC"] }),
            borderColor: a.interpolate({ inputRange: [0, 1], outputRange: [dark ? "#352044" : "#EFEAF5", VIOLET] }),
          },
        ]}
      >
        <Ionicons name={t.icon} size={34} color={VIOLET} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.typeLabel, { color: c.label }]}>{t.label}</Text>
          <Text style={[styles.typeDesc, { color: c.secondary }]}>{t.desc}</Text>
        </View>
        {selected ? (
          <View style={styles.check}>
            <Ionicons name="checkmark" size={18} color="#fff" />
          </View>
        ) : (
          <View style={[styles.radio, { borderColor: dark ? "#5A3D73" : "#C7C7CC" }]} />
        )}
      </Animated.View>
    </Pressable>
  );
}

/** «Как вы узнали о нас?» — «Другое» opens a field for the customer's own answer */
const SOURCES: { value: string; label: string }[] = [
  { value: "Instagram", label: "📸 Instagram" },
  { value: "WhatsApp", label: "💬 WhatsApp" },
  { value: "Друзья, знакомые", label: "👭 Друзья" },
  { value: "Увидел(а) магазин", label: "🏬 Магазин" },
  { value: "2ГИС / Яндекс", label: "🗺 2ГИС/Яндекс" },
  { value: "Другое", label: "Другое" },
];

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[styles.chip, { borderColor: on ? VIOLET : dark ? "#43295A" : "#E4E2EC", backgroundColor: on ? VIOLET : c.bg }]}
    >
      <Text style={{ color: on ? "#fff" : c.label, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function Register() {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const insets = useSafeAreaInsets();
  const refresh = useAuth((s) => s.refresh);
  const [f, setF] = useState({ name: "", companyName: "", address: "", phone: "", email: "", password: "" });
  const [priceType, setPriceType] = useState("wholesale"); // the project's initial state
  // wholesale proof: where the customer resells + photos / videos (sent right after the application)
  const [shopType, setShopType] = useState<ShopType | null>(null);
  const [proofs, setProofs] = useState<ProofFile[]>([]);
  const [preparingProofs, setPreparingProofs] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaStatus, setCaptchaStatus] = useState<CaptchaStatus>("loading");
  const [foreignPhone, setForeignPhone] = useState(false);
  const [emailChallengeId, setEmailChallengeId] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [smsCode, setSmsCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [consent, setConsent] = useState(false);
  // «Как вы узнали о нас?» / «Вы уже заказывали у нас?» — part of the form now (optional)
  const [refSource, setRefSource] = useState<string | null>(null);
  const [refOther, setRefOther] = useState("");
  const [orderedBefore, setOrderedBefore] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<"" | "sms" | "submit">("");
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const smsBusy = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // entered values are kept when the customer type changes (one shared form state)
  // functional updates: browser autofill changes several fields in one go — with `{ ...f }` each
  // change started from the same old form and the last one wiped the others
  const upd = (k: keyof typeof f) => (v: string) => {
    setF((prev) => ({ ...prev, [k]: v }));
    if (k === "phone" || (k === "email" && foreignPhone)) {
      setSmsSent(false); setSmsCode(""); setEmailChallengeId(""); setCooldown(0);
    }
    setErrors((prev) => (prev[k as keyof Errors] ? { ...prev, [k]: undefined } : prev));
  };
  const wholesale = priceType === "wholesale" || priceType === "big_wholesale";

  const sendSms = async () => {
    if (smsBusy.current) return; // a double tap would send two SMS (the second one fails with «wait 60 s»)
    const e: Errors = {};
    if (!captcha) e.captcha = captchaStatus === "failed" ? "Проверка не загрузилась. Нажмите «Повторить» выше." : "Сначала пройдите проверку «Я не робот»";
    const phoneError = registrationPhoneError(f.phone, foreignPhone);
    if (phoneError) e.phone = phoneError;
    if (foreignPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Укажите email для получения кода";
    if (e.captcha || e.phone || e.email) {
      setErrors({ ...errors, ...e });
      return;
    }
    smsBusy.current = true;
    setBusy("sms");
    setError("");
    try {
      if (foreignPhone) {
        const result = await api.sendRegistrationEmail(f.email.trim(), f.phone);
        setEmailChallengeId(result.challengeId);
      } else await api.sendSms(f.phone);
      setSmsSent(true);
      setCooldown(60);
    } catch (err) {
      setErrors({ ...errors, [foreignPhone ? "email" : "phone"]: err instanceof Error ? err.message : "Не удалось отправить код" });
    } finally {
      smsBusy.current = false;
      setBusy("");
    }
  };

  const submit = async () => {
    if (submitting.current || preparingProofs) return;
    const pending = await loadProofDraft().catch(() => null);
    if (submitting.current) return;
    if (pending?.registration) { router.replace({ pathname: "/proofs", params: { registration: "1" } }); return; } // no double submit
    const e: Errors = {};
    if (!f.name.trim()) e.name = "Укажите имя";
    // wholesale: the shop's address is required (orders are sent there)
    if (wholesale && f.address.trim().length < 5) e.address = "Укажите адрес магазина";
    if (wholesale && !shopType) e.shopType = "Выберите, где вы продаёте";
    if (wholesale && proofs.length === 0) e.proofs = "Добавьте хотя бы одно фото или видео";
    if (!f.email.trim()) e.email = "Укажите email";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Проверьте email";
    if (f.password.length < 6) e.password = "Пароль должен быть не короче 6 символов";
    const phoneError = registrationPhoneError(f.phone, foreignPhone);
    if (phoneError) e.phone = phoneError;
    if (!captcha) e.captcha = "Отметьте «Я не робот»";
    if (!smsSent) e.smsCode = foreignPhone ? "Получите код на почту" : "Получите код по SMS";
    else if (smsCode.trim().length !== 6) e.smsCode = foreignPhone ? "Введите 6 цифр из письма" : "Введите код из SMS";
    if (!consent) e.consent = "Нужно согласие с документами";
    setErrors(e);
    if (Object.keys(e).length) {
      setError("Проверьте выделенные поля");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    submitting.current = true;
    setBusy("submit");
    setError("");
    try {
      const r = await api.register({
        ...f,
        address: wholesale ? f.address.trim() : undefined,
        captchaToken: captcha ?? "",
        smsCode: foreignPhone ? "" : smsCode.trim(),
        ...(foreignPhone ? { foreignPhone: true, emailCode: smsCode.trim(), emailChallengeId } : {}),
        priceType,
        ...(wholesale ? { proofCount: proofs.length } : {}),
        ...(wholesale && shopType ? { shopType } : {}),
        ...(RETAIL_ENABLED ? {} : { source: "site" as const }),
        ...(refSource ? { referralSource: refSource === "Другое" && refOther.trim() ? `Другое: ${refOther.trim()}` : refSource } : {}),
        ...(orderedBefore !== null ? { orderedBefore } : {}),
      });
      if (wholesale) {
        if (!r.proofToken || !r.proofCustomerId) throw new Error("Аккаунт создан, но не удалось открыть загрузку фото. Напишите в поддержку.");
        if (r.autoLogin) await clearPendingLogout();
        const durable = await saveProofDraft({ customerId: r.proofCustomerId, token: r.proofToken, registration: true, autoLogin: r.autoLogin, message: r.message, files: proofs, createdAt: Date.now(), login: f.email.trim() });
        if (!durable) Alert.alert("Не закрывайте приложение", "Не удалось сохранить незавершённую загрузку на устройстве. Отправьте фото сейчас.");
        router.replace({ pathname: "/proofs", params: { registration: "1" } });
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (r.autoLogin) {
        await clearPendingLogout();
        await refresh();
        // the two survey questions were answered in the form — straight to the catalog
        router.replace("/catalog");
      } else {
        // wholesale: account waits for the manager — no wholesale prices until approved (server side)
        Alert.alert("Заявка отправлена", r.message, [{ text: "Понятно", onPress: () => router.replace("/") }]);
      }
    } catch (err) {
      const text = err instanceof Error ? err.message : "Ошибка регистрации";
      const m = text.toLowerCase();
      if (m.includes("email")) setErrors({ email: text });
      else if (m.includes("код") || m.includes("sms")) setErrors({ smsCode: text });
      else if (m.includes("телефон")) setErrors({ phone: text });
      else if (m.includes("капч")) setErrors({ captcha: text });
      setError(text);
      // the captcha token is single-use (the site resets it too) — ask for a new one
      setCaptcha(null);
      setCaptchaKey((k) => k + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      submitting.current = false;
      setBusy("");
    }
  };

  const panel = [styles.panel, { backgroundColor: c.cell }, !dark && styles.shadow];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior="padding">
      <AuthBackdrop />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: 18, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.wrap}>
          <TitleBar title="Регистрация" />

          <Text style={[styles.h1, { color: c.label }]}>Кто вы?</Text>
          <View style={{ gap: 12 }}>
            {/* retail signs up on the website too now (SITE_RETAIL_DISCOUNT: card → discount prices) */}
            {TYPES.filter((t) => RETAIL_ENABLED || SITE_RETAIL_DISCOUNT || t.value !== "retail").map((t) => (
              <TypeCard
                key={t.value}
                t={t}
                selected={priceType === t.value}
                onPress={() => {
                  tap();
                  setPriceType(t.value);
                }}
              />
            ))}
          </View>
          {wholesale ? (
            <Appear>
              <WholesaleTerms />
            </Appear>
          ) : null}

          <View style={[panel, { marginTop: 16 }]}>
            <IOSField label="Имя" placeholder="Имя и фамилия" value={f.name} onChangeText={upd("name")} autoComplete="name" error={errors.name} />
            {wholesale ? (
              <Appear>
                <IOSField label="Компания" placeholder="ООО «Название» или ИП" value={f.companyName} onChangeText={upd("companyName")} />
                <IOSField
                  label="Адрес магазина"
                  placeholder="Город, улица, дом"
                  value={f.address}
                  onChangeText={upd("address")}
                  autoComplete="street-address"
                  error={errors.address}
                />
                <WholesaleProofForm
                  shopType={shopType}
                  setShopType={(t) => {
                    setShopType(t);
                    setErrors((p) => ({ ...p, shopType: undefined }));
                  }}
                  disabled={busy === "submit"}
                  onPreparing={setPreparingProofs}
                  files={proofs}
                  setFiles={(fl) => {
                    setProofs(fl);
                    setErrors((p) => ({ ...p, proofs: undefined }));
                  }}
                  errors={errors}
                />
              </Appear>
            ) : null}
            <IOSField
              label="Email"
              placeholder="mail@example.com"
              value={f.email}
              onChangeText={upd("email")}
              editable={!busy}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              error={errors.email}
            />
            <IOSField
              label="Пароль"
              placeholder="Минимум 6 символов"
              password
              value={f.password}
              onChangeText={upd("password")}
              autoCapitalize="none"
              autoComplete="new-password"
              error={errors.password}
            />
            <IOSField
              label="Телефон"
              placeholder={foreignPhone ? "+995 555 123 456" : "+7 900 000 00 00"}
              value={f.phone}
              onChangeText={upd("phone")}
              editable={!busy}
              keyboardType="phone-pad"
              autoComplete="tel"
              error={errors.phone}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="Иностранный номер"
              accessibilityState={{ checked: foreignPhone, disabled: !!busy }}
              disabled={!!busy}
              onPress={() => {
                setForeignPhone(!foreignPhone); setSmsSent(false); setSmsCode(""); setEmailChallengeId(""); setCooldown(0); setErrors({}); setError("");
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}
            >
              <Ionicons name={foreignPhone ? "checkbox" : "square-outline"} size={24} color={VIOLET} />
              <Text style={{ color: c.label, fontSize: 16 }}>Иностранный номер</Text>
            </Pressable>
            {foreignPhone ? <Text style={[styles.sub, { color: c.secondary, marginBottom: 16 }]}>Код подтверждения придёт на вашу электронную почту. Телефон нужен для связи в WhatsApp — укажите его с кодом страны.</Text> : null}
            {foreignPhone && smsRegistrationPhone(f.phone) ? <View style={{ marginBottom: 14, gap: 8 }}>
              <Text style={{ color: c.secondary }}>Этот номер можно подтвердить по SMS. Снимите отметку «Иностранный номер».</Text>
              <OutlineButton title="Подтвердить номер по SMS" disabled={!!busy} onPress={() => { setForeignPhone(false); setSmsSent(false); setSmsCode(""); setEmailChallengeId(""); setCooldown(0); setErrors({}); setError(""); }} />
            </View> : null}
            {/* real Yandex SmartCaptcha (same key as the site) */}
            <Captcha
              key={captchaKey}
              onStatusChange={(status) => {
                setCaptchaStatus(status);
                if (status !== "failed") setErrors((previous) => ({ ...previous, captcha: undefined }));
              }}
              onToken={(t) => {
                setCaptcha(t);
                if (errors.captcha) setErrors({ ...errors, captcha: undefined });
              }}
              onExpired={() => setCaptcha(null)}
            />
            {errors.captcha ? <Text style={[styles.err, { marginTop: -8, marginBottom: 10 }]}>{errors.captcha}</Text> : null}
          </View>

          {/* phone confirmation (existing SMS flow) */}
          <View style={[panel, { marginTop: 16 }]}>
            <Text style={[styles.h2, { color: c.label }]}>{foreignPhone ? "Подтверждение почты" : "Подтверждение телефона"}</Text>
            <Text style={[styles.sub, { color: c.secondary }]}>{foreignPhone ? "На ваш email будет отправлен код подтверждения" : "На ваш номер будет отправлен код из SMS"}</Text>
            <View style={styles.smsRow}>
              <View style={{ flex: 1 }}>
                <IOSField
                  label={foreignPhone ? "Код из письма" : "Код из SMS"}
                  placeholder={foreignPhone ? "6 цифр из письма" : "Код из SMS"}
                  value={smsCode}
                  onChangeText={(v) => {
                    setSmsCode(v);
                    if (errors.smsCode) setErrors({ ...errors, smsCode: undefined });
                  }}
                  keyboardType="number-pad"
                  autoComplete="sms-otp"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  error={errors.smsCode}
                />
              </View>
              <OutlineButton
                title={cooldown > 0 ? `Ещё раз · ${cooldown} с` : smsSent ? "Ещё раз" : "Получить код"}
                loading={busy === "sms"}
                disabled={cooldown > 0 || !!busy}
                onPress={sendSms}
                style={{ marginTop: 29, minWidth: 140 }}
              />
            </View>
            {smsSent ? <Text style={[styles.sub, { color: "#1f8a3b", marginTop: -6, marginBottom: 10 }]}>Код отправлен на {foreignPhone ? f.email : f.phone}</Text> : null}
          </View>

          {/* two short questions (optional) — staff see the answers on the customer's card in Team */}
          <View style={[panel, { marginTop: 16, paddingBottom: 16 }]}>
            <Text style={[styles.h2, { color: c.label }]}>Как вы узнали о нас?</Text>
            <View style={[styles.grid, { marginTop: 10 }]} accessibilityRole="radiogroup">
              {SOURCES.map((s) => (
                <View key={s.value} style={styles.cell}>
                  <Chip on={refSource === s.value} label={s.label} onPress={() => setRefSource(refSource === s.value ? null : s.value)} />
                </View>
              ))}
            </View>
            {refSource === "Другое" ? (
              <View style={{ marginTop: 10 }}>
                <IOSField label="Откуда?" value={refOther} onChangeText={setRefOther} maxLength={100} placeholder="Например, реклама в Telegram" />
              </View>
            ) : null}
            <Text style={[styles.h2, { color: c.label, marginTop: 18 }]}>Вы уже заказывали у нас?</Text>
            <View style={[styles.qrow, { marginTop: 10 }]} accessibilityRole="radiogroup">
              <View style={{ flex: 1 }}>
                <Chip on={orderedBefore === true} label="Да" onPress={() => setOrderedBefore(orderedBefore === true ? null : true)} />
              </View>
              <View style={{ flex: 1 }}>
                <Chip on={orderedBefore === false} label="Нет, впервые" onPress={() => setOrderedBefore(orderedBefore === false ? null : false)} />
              </View>
            </View>
          </View>

          {/* consent; documents open separately */}
          <Pressable
            onPress={() => {
              tap();
              setConsent(!consent);
              if (errors.consent) setErrors({ ...errors, consent: undefined });
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            style={styles.consent}
          >
            <View style={[styles.box, { borderColor: errors.consent ? "#FF3B30" : consent ? VIOLET : dark ? "#5A3D73" : "#C7C7CC" }, consent && { backgroundColor: VIOLET }]}>
              {consent ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
            </View>
            <Text style={[styles.consentText, { color: c.label }]}>
              Согласен с{" "}
              <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${BASE_URL}/privacy`)}>
                политикой конфиденциальности
              </Text>{" "}
              и{" "}
              <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${BASE_URL}/agreement`)}>
                пользовательским соглашением
              </Text>
            </Text>
          </Pressable>

          {error ? (
            <Appear key={error}>
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#FF3B30" />
                <Text style={[styles.err, { flex: 1 }]}>{error}</Text>
              </View>
            </Appear>
          ) : null}

          <GradientButton
            title={busy === "submit" ? wholesale ? "Отправляем заявку…" : "Создаём аккаунт…" : wholesale ? "Отправить заявку" : "Зарегистрироваться"}
            loading={busy === "submit" || preparingProofs}
            onPress={submit}
            style={{ marginTop: 6 }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: 560, alignSelf: "center" },
  h1: { fontSize: 32, fontWeight: "800", marginTop: 6, marginBottom: 14 },
  h2: { fontSize: 20, fontWeight: "700" },
  sub: { fontSize: 15, marginTop: 4, marginBottom: 12 },
  panel: { borderRadius: 22, padding: 16, paddingBottom: 6 },
  shadow: { boxShadow: "0 4px 18px rgba(80,40,140,0.06)" },
  type: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 18, paddingVertical: 16, minHeight: 84 },
  typeLabel: { fontSize: 20, fontWeight: "600" },
  typeDesc: { fontSize: 15, marginTop: 3 },
  radio: { width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  check: { width: 30, height: 30, borderRadius: 15, backgroundColor: VIOLET, alignItems: "center", justifyContent: "center" },
  hint: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 14, marginTop: 12 },
  hintIcon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: VIOLET, alignItems: "center", justifyContent: "center" },
  hintText: { flex: 1, fontSize: 15, lineHeight: 21 },
  smsRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  consent: { flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: 18, marginBottom: 12 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  consentText: { flex: 1, fontSize: 17, lineHeight: 24 },
  link: { color: VIOLET, textDecorationLine: "underline" },
  err: { color: "#FF3B30", fontSize: 13 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  cell: { width: "50%", padding: 4 },
  qrow: { flexDirection: "row", gap: 8 },
  chip: { minHeight: 46, borderRadius: 14, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  errorBox: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: "rgba(255,59,48,0.08)", borderRadius: 12, padding: 12, marginBottom: 10 },
});
