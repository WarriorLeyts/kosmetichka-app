import { useEffect, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useIOS } from "../ios";
import { VIOLET_ACTION } from "./TabBar";
import { tap } from "./ui";

/** Quantity stays on the product card; once picked, the counter edits the order directly. */
export function InlineQuantity({ name, quantity, selected, onChange, onAdd, busy, maxQuantity, actionLabel }: {
  name: string; quantity: number; selected: boolean; onChange: (quantity: number) => void;
  onAdd: () => void; busy?: boolean; maxQuantity: number; actionLabel: string;
}) {
  const c = useIOS(), dark = c.blurTint === "dark";
  const [text, setText] = useState(String(quantity));
  useEffect(() => setText(String(quantity)), [quantity, selected]);
  const amount = Number(text), valid = /^\d+$/.test(text) && amount >= 1 && amount <= maxQuantity;
  const change = (value: string) => {
    setText(value);
    if (/^\d+$/.test(value) && Number(value) >= (selected ? 0 : 1) && Number(value) <= maxQuantity) onChange(Number(value));
  };
  return <View style={styles.wrap}>
    <Text numberOfLines={1} style={{ color: selected ? (dark ? "#7CE5B3" : "#168155") : c.secondary, fontSize: 12, textAlign: "center", fontWeight: "600" }}>{selected ? `В заказе · ${quantity} шт.` : "Количество"}</Text>
    <View style={[styles.row, { backgroundColor: dark ? "#38234D" : "#F3EAFF" }]}>
      <Pressable disabled={busy || !valid || (!selected && amount <= 1)} accessibilityRole="button" accessibilityLabel={`Уменьшить: ${name}`} onPress={e => { e.stopPropagation(); tap(); change(String(amount - 1)); }} style={[styles.step, { opacity: busy || !valid || (!selected && amount <= 1) ? 0.35 : 1 }]}><Ionicons name="remove" size={20} color="#8B3DFF" /></Pressable>
      <TextInput value={text} editable={!busy} onChangeText={change} onBlur={() => setText(String(quantity))} onPress={e => e.stopPropagation()} keyboardType="number-pad" selectTextOnFocus maxLength={String(maxQuantity).length + 1} accessibilityLabel={`Количество: ${name}`} style={[styles.input, { color: c.label }]} />
      <Pressable disabled={busy || !valid || amount >= maxQuantity} accessibilityRole="button" accessibilityLabel={`Увеличить: ${name}`} onPress={e => { e.stopPropagation(); tap(); change(String(amount + 1)); }} style={[styles.step, { opacity: busy || !valid || amount >= maxQuantity ? 0.35 : 1 }]}><Ionicons name="add" size={20} color="#8B3DFF" /></Pressable>
    </View>
    {!valid ? <Text style={{ color: c.secondary, fontSize: 11, textAlign: "center" }}>От 1 до {maxQuantity.toLocaleString("ru-RU")} шт.</Text> : null}
    {!selected ? <Pressable disabled={busy || !valid} accessibilityRole="button" accessibilityLabel={`${actionLabel}: ${name}`} onPress={e => { e.stopPropagation(); tap(); onAdd(); }} style={{ opacity: busy || !valid ? 0.4 : 1 }}><LinearGradient colors={VIOLET_ACTION} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.button}>{busy ? <ActivityIndicator color="#fff" /> : <><Ionicons name="add-circle-outline" size={18} color="#fff" /><Text numberOfLines={1} style={styles.buttonText}>{actionLabel}</Text></>}</LinearGradient></Pressable> : null}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { marginTop: 10, gap: 7 },
  row: { flexDirection: "row", alignItems: "center", borderRadius: 16, overflow: "hidden" },
  step: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minWidth: 0, height: 44, padding: 0, fontSize: 17, fontWeight: "600", textAlign: "center" },
  button: { minHeight: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 5 },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "600", flexShrink: 1 },
});
