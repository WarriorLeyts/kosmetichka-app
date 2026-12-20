import { NavButton } from "@/components/auth/NavButton.web";
import { useState } from "react";
import { router } from "@/router";
import { Ionicons } from "@expo/vector-icons";
import { AuthShell } from "./AuthShell.web";
import type { FrameProps } from "./RegistrationFrame";

export function RegistrationFrame({ children, types, priceType, choose }: FrameProps) {
  const [details, setDetails] = useState(false);
  if (details) return (
    <AuthShell key="details" variant="details" back={() => setDetails(false)}>
      <h1>Регистрация</h1>
      <NavButton type="button" className="change-kind" onClick={() => setDetails(false)}>
        {types.find(t => t.value === priceType)?.label} · Изменить
      </NavButton>
      <div className="registration-fields">{children}</div>
    </AuthShell>
  );
  return (
    <AuthShell key="choose" variant="choose">
      <section className="auth-panel">
        <h1>Регистрация</h1>
        <p>Выберите тип покупателя</p>
        {types.map(t => (
          <NavButton type="button" key={t.value} className="login-field kind-option"
            onClick={() => { choose(t.value); setDetails(true); }}>
            <Ionicons name={t.icon} size={22} color="inherit" />
            <span><strong>{t.label}</strong><small>{t.desc}</small></span>
            <Ionicons name="chevron-forward" color="inherit" size={18} />
          </NavButton>
        ))}
      </section>
      <div className="login-register">Уже есть аккаунт? <NavButton type="button" onClick={() => router.dismissTo("/login")}>Войти</NavButton></div>
    </AuthShell>
  );
}
