import { useRef, useState } from "react";
import { View } from "react-native";
import * as Haptics from "expo-haptics";
import { router } from "@/router";
import { useAuth } from "@/store/auth";
import { AuthShell, AuthField, AuthAction, AuthError } from "@/components/auth/AuthShell";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export default function Login() {
  const login = useAuth(s => s.login);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  async function submit() {
    if (busy.current) return;
    if (!identifier.trim() || !password) {
      setError(!identifier.trim() ? "Введите телефон или электронную почту" : "Введите пароль");
      return;
    }
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      await login(identifier.trim(), password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка входа");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return <AuthShell back={leave} footer={<AuthAction prefix="Нет аккаунта?" label="Зарегистрироваться" onPress={() => router.push("/register")} />}>
    <View style={{ gap: 12 }}>
      <AuthField icon="person-outline" autoComplete="username" keyboardType="email-address" placeholder="Телефон или эл. почта"
        value={identifier} onChangeText={v => { setIdentifier(v); setError(""); }} />
      <AuthField icon="lock-closed-outline" secureTextEntry autoComplete="current-password" placeholder="Пароль"
        value={password} onChangeText={v => { setPassword(v); setError(""); }} returnKeyType="go" onSubmitEditing={submit} />
    </View>
    <AuthError message={error} />
    <AuthAction primary label={loading ? "Входим…" : "Войти"} disabled={loading} onPress={submit} />
    <AuthAction label="Забыли пароль?" onPress={() => router.push("/forgot")} />
  </AuthShell>;
}
