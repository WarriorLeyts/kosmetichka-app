import { useRef, useState } from "react";
import { router } from "@/router";
import { api } from "@/api";
import { AuthShell, AuthField, AuthAction, AuthError } from "@/components/auth/AuthShell";

export default function Forgot() {
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "sent">("idle");
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function submit() {
    if (busy.current) return;
    const email = address.trim().toLowerCase();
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

  const sent = status === "sent";
  return <AuthShell heading={sent ? "Проверьте почту" : "Забыли пароль?"}
    subtitle={sent ? "Если этот адрес зарегистрирован, мы отправили ссылку для смены пароля. Проверьте также папку «Спам»." : "Пришлём ссылку для смены пароля на почту, указанную при регистрации."}
    footer={<AuthAction prefix="" label="Вернуться ко входу" onPress={() => router.dismissTo("/login")} />}>
    {sent ? <AuthAction label="Указать другой адрес" onPress={() => { setAddress(""); setStatus("idle"); }} /> : <>
      <AuthField icon="mail-outline" autoComplete="email" placeholder="Электронная почта" keyboardType="email-address"
        value={address} onChangeText={v => { setAddress(v); setError(""); }} editable={status !== "pending"} onSubmitEditing={submit} />
      <AuthError message={error} />
      <AuthAction primary label={status === "pending" ? "Отправляем…" : "Отправить ссылку"} disabled={status === "pending"} onPress={submit} />
    </>}
  </AuthShell>;
}
