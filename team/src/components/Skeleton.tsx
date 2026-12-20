import { Fragment, type ReactNode } from "react";
import { bar, Box, Frame, grid } from "./SkeletonParts";

export type SkeletonProps = {
  kind: "count"
    | "catalog"
    | "strip"
    | "brands"
    | "chat"
    | "form"
    | "order"
    | "product"
    | "bundle"
    | "dashboard"
    | "orders"
    | "customers"
    | "customer"
    | "picker"
    | "pick"
    | "reviews"
    | "history"
    | "loyalty"
    | "stats"
    | "stories"
    | "users"
    | "demand"
    | "export"
    | "quote"
    | "category"
    | "photo";
  columns?: number;
  inset?: boolean;
  more?: boolean;
};

function repeat(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, i) => <Fragment key={i}>{render(i)}</Fragment>);
}

function lines(i = 0) {
  return <Box variant="lines">{bar(i % 2 ? "70%" : "87%", 15)}{bar(i % 2 ? "48%" : "60%", 11)}</Box>;
}

function row(i: number, size = 48, round = false) {
  return <Box variant="row">{bar(size, size, round ? size : 12)}{lines(i)}{bar("17%", 17)}</Box>;
}

function card(body: ReactNode) {
  return <Box variant="card">{body}</Box>;
}

function order(i: number) {
  return card(<>
    <Box variant="row">{bar("37%", 19)}{bar("29%", 25, 16, true)}</Box>
    {lines(i)}
    <Box variant="row">{bar("38%", 12)}{bar("24%", 20)}</Box>
  </>);
}

function product(i: number) {
  return <Box variant="card" style={{ padding: 10, gap: 8 }}>
    <Box style={{ aspectRatio: 1.1, maxHeight: 205 }}>{bar("100%", "100%", 14)}</Box>
    {bar("46%", 10)}{lines(i)}{bar("60%", 20, 12)}
    {bar("100%", 39, 15, true)}
  </Box>;
}

function layout({ kind, columns = 2, more }: SkeletonProps): ReactNode {
  switch (kind) {
    case "count": return bar("75%", 15, 7);
    case "catalog": return grid(columns, repeat(columns * (more ? 1 : 2), product));
    case "strip": return <Box variant="strip">{repeat(6, product)}</Box>;
    case "brands": return card(repeat(6, i => <Box variant="row">{bar(22,22,7)}{bar(i % 2 ? "48%" : "66%")}{bar(28,12)}</Box>));
    case "chat": return repeat(4, i => <Box style={{ width: i % 2 ? "59%" : "74%", alignSelf: i % 2 ? "flex-end" : "flex-start" }}>{card(lines(i))}</Box>);
    case "form": return card(repeat(4, i => <>{bar(i % 2 ? "31%" : "45%", 12)}{bar("100%", 48, 16)}</>));
    case "order": return <>{order(0)}{bar("49%", 21)}{repeat(3, i => card(row(i, 68)))}</>;
    case "product": return <>
      <Box style={{ width: "86%", maxWidth: 410, aspectRatio: 1, alignSelf: "center" }}>{bar("100%","100%",26)}</Box>
      {card(lines())}{bar("92%", 23)}{bar("55%", 23)}{bar("38%", 27, 16)}
      {grid(4, repeat(4, () => bar("100%", 62, 16, true)))}
      {lines(1)}
    </>;
    case "bundle": return repeat(3, i => card(<>{row(i, 63)}{bar("100%", 38, 19, true)}</>));
    case "dashboard": return <>
      {grid(2, repeat(4, () => card(<>{bar("58%", 13)}{bar("74%", 27)}</>)))}
      {bar("63%", 22)}{bar("83%", 12)}
      {grid(2, repeat(6, () => card(<>{bar("36%", 23)}{bar("71%", 14)}</>)))}
    </>;
    case "orders": return grid(columns, repeat(columns * (more ? 1 : 3), order));
    case "customers": return grid(columns, repeat(columns * (more ? 1 : 4), i => card(<>{row(i, 44, true)}{bar("51%", 21, 12, true)}</>)));
    case "customer": return <>{card(<>{row(1, 60, true)}{lines()}{bar("100%", 42, 18, true)}</>)}{layout({kind:"form"})}</>;
    case "picker": return repeat(3, i => card(<>{lines(i)}{bar("100%", 44, 18, true)}</>));
    case "pick": return <>{card(lines())}{repeat(2, i => card(<>{row(i, 83)}{bar("72%", 26)}{grid(3,repeat(3, () => bar("100%", 42, 14, true)))}</>))}</>;
    case "reviews": return repeat(3, i => card(<>{lines(i)}{bar("36%", 19, 9, true)}{lines(i+1)}</>));
    case "history": return repeat(4, i => card(lines(i)));
    case "loyalty": return <>{bar("100%", 120, 22, true)}{lines()}</>;
    case "stats": return <>{grid(2,repeat(4, () => card(lines())))}{card(repeat(5, i => <>{bar("45%",11)}{bar(`${90-i*13}%`,16,8,true)}</>))}</>;
    case "stories": return repeat(3, i => card(row(i, 75)));
    case "users": return repeat(5, i => card(row(i, 44, true)));
    case "category": return repeat(4, i => card(row(i, 78)));
    case "quote": return card(<Box variant="row">{bar("28%", 19)}{bar("35%", 26, 10, true)}</Box>);
    case "export": return <>{card(<>{lines()}{bar("100%", 47, 19, true)}</>)}{repeat(2, order)}</>;
    case "demand": return repeat(4, i => card(<>{row(i, 65)}{grid(2,repeat(2, () => lines(i)))}</>));
    case "photo": return bar("100%", "100%", 12);
  }
}

export function Skeleton(props: SkeletonProps) {
  return <Frame kind={props.kind} inset={props.inset}>{layout(props)}</Frame>;
}
