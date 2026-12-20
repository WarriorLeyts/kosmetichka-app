import { useEffect, useRef, useState, type FormEvent } from "react";
import { router } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { Wordmark } from "@/components/Wordmark";
import { useAuth } from "@/store/auth";
import { useTheme } from "@/theme";
import "./login.css";

function Waves({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const focused = useIsFocused();
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !focused) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = -Infinity;
    const draw = (time: number) => {
      if (!reduce.matches) frame = requestAnimationFrame(draw);
      if (time - last < 32) return;
      last = time;
      const a = time * Math.PI / 5000;
      const { sin } = Math;
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      ctx.clearRect(0, 0, 360, 330);
      ctx.globalCompositeOperation = dark ? "screen" : "source-over";
      // Three translucent ribbons, each drawn from the same curves as the preview.
      for (let k = 0; k < 3; k++) {
        const u = a + k * 1.65;
        const shift = 42 * sin(u);
        const gradient = ctx.createLinearGradient(-45 + shift, 0, 400 + shift, 135);
        ["#8d30ff", "#ff8ccb", "#9546ec", "#ff53a3"].forEach((color, i) => gradient.addColorStop(i / 3, color));
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.2;
        for (let line = 0; line <= 180; line++) {
          const t = line / 180;
          ctx.beginPath();
          ctx.moveTo(-20, 75 + k * 46 + 90 * t + 21 * sin(u));
          ctx.bezierCurveTo(
            100 + 27 * sin(a), 265 - k * 66 - 94 * t + 48 * sin(u - 1.6 + t),
            211 + 26 * sin(u - 1), 5 + k * 130 + 125 * t + 50 * sin(u - 3.1 + t * .7),
            385, 132 - k * 39 + 135 * t + 23 * sin(u - 4.7)
          );
          ctx.globalAlpha = (dark ? .036 : .095) + .47 * (1 - t) ** 24;
          ctx.stroke();
        }
      }
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      last = -Infinity;
      if (!document.hidden) draw(0);
    };
    restart();
    reduce.addEventListener("change", restart);
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", restart);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [dark, focused]);
  return <canvas aria-hidden="true" ref={ref} width={1080} height={990} />;
}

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
    const phone = String(fields.get("phone") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    if (!phone || !password) {
      setError(!phone ? "Введите номер телефона" : "Введите пароль");
      event.currentTarget.querySelector<HTMLInputElement>(phone ? "[name=password]" : "[name=phone]")?.focus();
      return;
    }
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      await login(phone, password);
      leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка входа");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="customer-login" data-dark={dark}>
      <div className="login-content">
        <Waves dark={dark} />
        <button type="button" className="login-back" aria-label="Назад" onClick={leave}>
          <Ionicons name="chevron-back" size={21} color={dark ? "#fff" : "#281330"} />
        </button>
        <div className="login-body">
          <Wordmark size={24} light={dark} winter={false} />
          <form onSubmit={submit} aria-label="Вход" onInput={() => setError("")}>
            <div className="login-field">
              <Ionicons name="phone-portrait-outline" size={19} color={dark ? "#fff" : "#665376"} />
              <input name="phone" type="tel" autoComplete="username" placeholder="Номер телефона" aria-label="Номер телефона" />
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
            <button type="button" onClick={() => router.push("/forgot")}>Забыли пароль?</button>
          </form>
          <div className="login-register">Нет аккаунта? <button type="button" onClick={() => router.push("/register")}>Зарегистрироваться</button></div>
        </div>
      </div>
    </div>
  );
}
