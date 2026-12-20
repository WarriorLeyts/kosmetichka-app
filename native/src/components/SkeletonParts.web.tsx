import type { ReactNode } from "react";
import { useTheme } from "@/theme";
import type { BoxProps, FrameProps } from "./SkeletonParts";
import "./skeleton.css";

export function Frame({ kind, inset, children }: FrameProps) {
  const dark = useTheme(s => s.mode === "dark");
  return (
    <div className="ks-loading" data-dark={dark} data-kind={kind} role="status" aria-label="Загрузка данных"
      style={{ padding: inset ? 16 : 0, height: kind === "photo" ? "100%" : undefined }}>
      {children}
    </div>
  );
}

export function Box({ variant, style, children }: BoxProps) {
  return <div className={variant && `ks-${variant}`} style={style}>{children}</div>;
}

export function bar(width: string | number = "100%", height: string | number = 14, radius = 9, accent = false) {
  return <span className="ks-block" style={{ width, height, borderRadius: radius, backgroundColor: accent ? "var(--accent)" : undefined }} />;
}

export function grid(columns: number, items: ReactNode) {
  return <div className="ks-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>{items}</div>;
}
