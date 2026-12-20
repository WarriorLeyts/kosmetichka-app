import { useRef, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SORT_LABELS, type Sort } from "@/store/catalog";
import { useIOS } from "@/ios";
import { useReduceMotion } from "@/useReduceMotion";
import { Pressable } from "./Pressable";
import { tap } from "./ui";

export function CatalogSort({ value, onChange, summary = false }: {
  value: Sort; onChange: (value: Sort) => void; summary?: boolean;
}) {
  const c = useIOS();
  const reduced = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const anchor = useRef<View>(null);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; maxHeight: number }>();
  const dark = c.blurTint === "dark";
  const accent = dark ? "#d7afff" : "#7220d7";
  const tint = dark ? "#432664" : "#f4ecff";
  const close = () => setPosition(undefined);
  const open = () => {
    tap();
    anchor.current?.measureInWindow((x, y, w, h) => {
      const menuWidth = Math.min(216, width - 24);
      const left = Math.max(12, Math.min(x + w - menuWidth, width - menuWidth - 12));
      const below = height - y - h - insets.bottom - 16;
      const above = y - insets.top - 16;
      const up = below < 188 && above > below;
      const maxHeight = Math.min(188, up ? above : below);
      setPosition({ left, top: up ? y - 6 - maxHeight : y + h + 6, width: menuWidth, maxHeight });
    });
  };
  return (
    <View ref={anchor} collapsable={false} style={summary ? { marginTop: 16 } : { flex: 1.56, minWidth: 0 }}
      onLayout={() => { if (position) close(); }}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Сортировка: ${SORT_LABELS[value]}`}
        accessibilityState={{ expanded: !!position }}
        style={[styles.trigger, { backgroundColor: summary || position ? tint : c.cell }, summary && { borderRadius: 13, justifyContent: "flex-start", paddingHorizontal: 12 }]}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} style={{ color: summary || position ? accent : c.label, fontSize: summary ? 14 : width < 340 ? 11 : width < 374 ? 12 : width < 440 ? 13 : 15, flexShrink: 1 }}>
          {summary ? "Сортировка · " : ""}{SORT_LABELS[value]}
        </Text>
        <Ionicons name={position ? "chevron-up" : "chevron-down"} color={accent} size={14} />
      </Pressable>
      {position && <Modal transparent statusBarTranslucent animationType={reduced ? "none" : "fade"} onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Закрыть сортировку" />
        <View style={[styles.menu, position, { backgroundColor: c.cell }]}>
          <ScrollView keyboardShouldPersistTaps="handled">
            {(Object.keys(SORT_LABELS) as Sort[]).map(key => (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === value }}
                onPress={() => { tap(); close(); if (key !== value) onChange(key); }}
                style={[styles.option, key === value && { backgroundColor: tint }]}>
                <Text style={{ color: key === value ? accent : c.label, fontWeight: key === value ? "600" : "400", fontSize: 15 }}>{SORT_LABELS[key]}</Text>
                {key === value && <Ionicons name="checkmark" size={19} color={accent} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: "row", height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 2, boxShadow: "0 2px 9px rgba(57,29,103,0.07)" },
  menu: { position: "absolute", padding: 6, borderRadius: 19, boxShadow: "0 6px 26px rgba(61,17,102,0.18)" },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, minHeight: 44, borderRadius: 13 },
});
