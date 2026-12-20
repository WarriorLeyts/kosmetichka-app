import { NavButton } from "@/components/auth/NavButton.web";
import { useRef, useState, type FormEvent } from "react";
import { router } from "@/router";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell } from "@/components/auth/AuthShell.web";
import { useAuth } from "@/store/auth";
import { useTheme } from "@/theme";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export default function Login() {
  const dark = useTheme(s => s.mode === "dark");
  const login = useAuth(s => s.login);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const fields = new FormData(event.currentTarget);
    const identifier = String(fields.get("identifier") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    if (!identifier || !password) {
      setError(!identifier ? "Введите телефон или электронную почту" : "Введите пароль");
      event.currentTarget.querySelector<HTMLInputElement>(identifier ? "[name=password]" : "[name=identifier]")?.focus();
      return;
    }
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      await login(identifier, password);
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка входа");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <AuthShell back={leave}>
      <form onSubmit={submit} aria-label="Вход" onInput={() => setError("")}>
        <div className="login-field">
          <Ionicons name="person-outline" size={19} color={dark ? "#fff" : "#665376"} />
          <input name="identifier" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" placeholder="Телефон или эл. почта" aria-label="Телефон или электронная почта" />
        </div>
        <div className="login-field">
          <Ionicons name="lock-closed-outline" size={20} color={dark ? "#fff" : "#665376"} />
          <input name="password" type={visible ? "text" : "password"} autoComplete="current-password" placeholder="Пароль" aria-label="Пароль" />
          <button type="button" aria-label={visible ? "Скрыть пароль" : "Показать пароль"} onClick={() => setVisible(v => !v)}>
            <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={21} color={dark ? "#fff" : "#665376"} />
          </button>
        </div>
        {error && <div role="alert">{error}</div>}
        <button type="submit" disabled={loading}>{loading ? "Входим…" : "Войти"}</button>
        <NavButton type="button" onClick={() => router.push("/forgot")}>Забыли пароль?</NavButton>
      </form>
      <div className="login-register">Нет аккаунта? <NavButton type="button" onClick={() => router.push("/register")}>Зарегистрироваться</NavButton></div>
    </AuthShell>
  );
}
