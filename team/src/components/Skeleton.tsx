import { ActivityIndicator } from "react-native";
import { colors } from "@/theme";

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
  webOnly?: boolean;
};

/** The web build resolves Skeleton.web.tsx. Keep native loading indicators. */
export function Skeleton({ webOnly }: SkeletonProps) {
  return webOnly ? null : <ActivityIndicator accessibilityLabel="Загрузка" color={colors.violet} style={{ marginVertical: 16 }} />;
}
