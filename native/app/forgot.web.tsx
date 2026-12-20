import { NavButton } from "@/components/auth/NavButton.web";
import { useRef, useState, type FormEvent } from "react";
import { router } from "@/router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/api";
import { useTheme } from "@/theme";
import { AuthShell } from "@/components/auth/AuthShell.web";

export default function Forgot() {
  const dark = useTheme(s => s.mode === "dark");
  const [status, setStatus] = useState<"idle" | "pending" | "sent">("idle");
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Проверьте адрес электронной почты");
      return;
    }
    busy.current = true;
    setError("");
    setStatus("pending");
    try {
      await api.forgotPassword(email);
      setStatus("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отправить письмо. Попробуйте ещё раз.");
      setStatus("idle");
    } finally {
      busy.current = false;
    }
  }

  return (
    <AuthShell variant="forgot">
      <form noValidate onSubmit={submit} onInput={() => setError("")}>
        {status === "sent" ? (
          <div role="status">
            <h1>Проверьте почту</h1>
            <p>Если этот адрес зарегистрирован, мы отправили ссылку для смены пароля. Проверьте также папку «Спам».</p>
            <button type="button" onClick={() => setStatus("idle")}>Указать другой адрес</button>
          </div>
        ) : (
          <>
            <h1>Забыли пароль?</h1>
            <p>Пришлём ссылку для смены пароля на почту, указанную при регистрации.</p>
            <div className="login-field">
              <Ionicons name="mail-outline" color={dark ? "#fff" : "#665376"} size={20} />
              <input name="email" type="email" autoComplete="email" placeholder="Электронная почта" aria-label="Электронная почта" disabled={status === "pending"} />
            </div>
            {error && <div role="alert">{error}</div>}
            <button type="submit" disabled={status === "pending"}>{status === "pending" ? "Отправляем…" : "Отправить ссылку"}</button>
          </>
        )}
      </form>
      <div className="login-register"><NavButton type="button" onClick={() => router.dismissTo("/login")}>Вернуться ко входу</NavButton></div>
    </AuthShell>
  );
}
