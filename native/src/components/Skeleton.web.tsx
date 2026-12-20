import { Fragment } from "react";
import type { ReactNode } from "react";
import { useTheme } from "@/theme";
import type { SkeletonProps } from "./Skeleton";
import "./skeleton.css";

function bar(width: string | number = "100%", height: string | number = 14, radius = 9, accent = false) {
  return <span className="ks-block" style={{ width, height, borderRadius: radius, backgroundColor: accent ? "var(--accent)" : undefined }} />;
}

function repeat(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, i) => <Fragment key={i}>{render(i)}</Fragment>);
}

function grid(columns: number, items: ReactNode) {
  return <div className="ks-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>{items}</div>;
}

function lines(i = 0) {
  return <div className="ks-lines">{bar(i % 2 ? "70%" : "87%", 15)}{bar(i % 2 ? "48%" : "60%", 11)}</div>;
}

function row(i: number, size = 48, round = false) {
  return <div className="ks-row">{bar(size, size, round ? size : 12)}{lines(i)}{bar("17%", 17)}</div>;
}

function card(body: ReactNode) {
  return <div className="ks-card">{body}</div>;
}

function order(i: number) {
  return card(<>
    <div className="ks-row">{bar("37%", 19)}{bar("29%", 25, 16, true)}</div>
    {lines(i)}
    <div className="ks-row">{bar("38%", 12)}{bar("24%", 20)}</div>
  </>);
}

function product(i: number) {
  return <div className="ks-card" style={{ padding: 10, gap: 8 }}>
    <div style={{ aspectRatio: "1.1", maxHeight: 205 }}>{bar("100%", "100%", 14)}</div>
    {bar("46%", 10)}{lines(i)}{bar("60%", 20, 12)}
    {bar("100%", 39, 15, true)}
    {bar("100%", 38, 19, true)}
  </div>;
}

function layout({ kind, columns = 2, more }: SkeletonProps): ReactNode {
  switch (kind) {
    case "count": return bar("75%", 15, 7);
    case "catalog": return grid(columns, repeat(columns * (more ? 1 : 2), product));
    case "strip": return <div className="ks-strip">{repeat(6, product)}</div>;
    case "brands": return card(repeat(6, i => <div className="ks-row">{bar(22,22,7)}{bar(i % 2 ? "48%" : "66%")}{bar(28,12)}</div>));
    case "chat": return repeat(4, i => <div style={{ width: i % 2 ? "59%" : "74%", alignSelf: i % 2 ? "flex-end" : "flex-start" }}>{card(lines(i))}</div>);
    case "form": return card(repeat(4, i => <>{bar(i % 2 ? "31%" : "45%", 12)}{bar("100%", 48, 16)}</>));
    case "order": return <>{order(0)}{bar("49%", 21)}{repeat(3, i => card(row(i, 68)))}</>;
    case "product": return <>
      <div style={{ width: "min(86%,410px)", aspectRatio: "1", alignSelf: "center" }}>{bar("100%","100%",26)}</div>
      {card(lines())}{bar("92%", 23)}{bar("55%", 23)}{bar("38%", 27, 16)}
      {grid(2, repeat(2, () => bar("100%", 62, 16, true)))}
      {lines(1)}
    </>;
    case "bundle": return repeat(3, i => card(<>{row(i, 63)}{bar("100%", 38, 19, true)}</>));
    case "home": return <>
      <div style={{ aspectRatio: "2.3", maxHeight: 300 }}>{bar("100%", "100%", 24)}</div>
      {grid(4, repeat(8, () => bar("100%", 76, 18)))}
      {bar("55%", 23)}{layout({ kind: "strip" })}
    </>;
    case "orders": return repeat(more ? 1 : 3, () => card(<>
      <div className="ks-row">{bar("46%", 19)}{bar("28%", 23, 16, true)}</div>
      {bar("37%", 12)}{grid(4, repeat(4, () => bar("100%", 61, 13)))}
      <div className="ks-row">{bar("27%", 13)}{bar("32%", 21)}</div>
    </>));
    case "alerts": return repeat(more ? 1 : 5, i => card(row(i, 38, true)));
    case "waitlist": return repeat(4, i => card(row(i, 80)));
    case "review": return <>{bar("60%",18)}{grid(5, repeat(5, () => bar(32,32,16)))}{bar("100%",62,16)}</>;
    case "roles": return grid(2,repeat(2, () => bar("100%",68,18)));
    case "options": return grid(3,repeat(3, () => bar("100%",38,18)));
    case "marquee": return grid(4,repeat(4, () => bar("100%",48,12)));
    case "summary": return card(lines());
    case "loyalty": return <div style={{ aspectRatio: "0.66", maxWidth: 420, width: "100%", alignSelf: "center" }}>{bar("100%", "100%", 22, true)}</div>;
    case "photo": return bar("100%", "100%", 12);
  }
}

export function Skeleton(props: SkeletonProps) {
  const dark = useTheme(s => s.mode === "dark");
  return (
    <div className="ks-loading" data-dark={dark} data-kind={props.kind} role="status" aria-label="Загрузка данных"
      style={{ padding: props.inset ? 16 : 0, height: props.kind === "photo" ? "100%" : undefined }}>
      {layout(props)}
    </div>
  );
}
