import { router } from "@/router";
import { useCatalogStore } from "@/store/catalog";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useIOS } from "@/ios";
import { useAnimatedValue } from "@/useAnimatedValue";
import { useReduceMotion } from "@/useReduceMotion";

const examples = ["Крем", "Тушь", "Помада", "Духи", "Сыворотка"];

// Only the example rolls. The prefix stays still after the first transition.
function SearchHint({ paused, color }: { paused: boolean; color: string }) {
  const reduce = useReduceMotion();
  const [index, setIndex] = useState(-1);
  const progress = useAnimatedValue(0);
  const [active, setActive] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => sub.remove();
  }, []);
  useLayoutEffect(() => {
    progress.setValue(0);
    if (paused || reduce || !active) return;
    const transition = Animated.timing(progress, {
      toValue: 1, duration: 230, useNativeDriver: true, isInteraction: false,
    });
    const timer = setTimeout(() => transition.start(({ finished }) => {
      if (finished) setIndex(i => (i + 1) % examples.length);
    }), 2770);
    return () => { clearTimeout(timer); transition.stop(); };
  }, [active, index, paused, progress, reduce]);

  const first = index < 0;
  const next = examples[(index + 1) % examples.length];
  const line = (entering: boolean, text: string) => (
    <Animated.Text numberOfLines={1} style={[styles.hintText, styles.hint, {
      color,
      opacity: entering ? progress : Animated.subtract(1, progress),
      transform: [{ translateY: progress.interpolate({
        inputRange: [0, 1], outputRange: entering ? [22, 0] : [0, -22],
      }) }],
    }]}>{text}</Animated.Text>
  );
  return (
    <View pointerEvents="none" aria-hidden style={styles.hintRow}>
      {!first && <Text numberOfLines={1} style={[styles.hintText, { color }]}>Попробуйте </Text>}
      <View style={{ flex: 1, height: 22, overflow: "hidden" }}>
        {line(false, first ? "Поиск" : `«${examples[index]}»…`)}
        {line(true, `${first ? "Попробуйте " : ""}«${next}»…`)}
      </View>
    </View>
  );
}

type Props = {
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  onScan: () => void;
  label: string;
  catalog?: boolean;
  paused?: boolean;
};

export function ProductSearch({ value, onChange, onSubmit, onScan, label, catalog, paused }: Props) {
  const c = useIOS();
  const dark = c.blurTint === "dark";
  const accent = dark ? "#D5ACFF" : "#7925D6";
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInput>(null);
  return (
    <View testID={catalog ? "catalog-search-field" : undefined} style={[styles.field, {
      backgroundColor: dark ? "rgba(255,255,255,0.12)" : "#F0E8FB",
      borderColor: focused ? accent : "transparent",
    }]}>
      <Ionicons name="search-outline" size={20} color={c.label} onPress={() => input.current?.focus()} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {!value && <SearchHint paused={focused || !!paused} color={dark ? "#D8C6E8" : "#79638A"} />}
        <TextInput ref={input} value={value} onChangeText={onChange} autoCorrect={false}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmit} accessibilityLabel={label} returnKeyType="search"
          keyboardAppearance={c.blurTint} selectionColor={accent}
          style={[styles.input, { color: c.label }, Platform.OS === "web" && ({ outlineStyle: "none" } as object)]} />
      </View>
      {!!value && <Pressable android_disableSound accessibilityLabel="Очистить поиск" accessibilityRole="button"
        style={styles.clear} onPress={() => { onChange(""); input.current?.focus(); }}>
        <Ionicons name="close-circle" size={20} color={c.secondary} />
      </Pressable>}
      <Pressable android_disableSound testID={catalog ? "catalog-scanner-button" : undefined}
        accessibilityRole="button" accessibilityLabel="Сканировать штрихкод" style={styles.scan} onPress={onScan}>
        <Ionicons name="scan-outline" size={27} color={accent} />
        <Ionicons name="barcode-outline" size={16} color={accent} style={{ position: "absolute" }} />
      </Pressable>
    </View>
  );
}

/** Search field with its own state: typing re-renders only this field, not the whole catalog. */
export function CatalogSearch({ paused = false }: { paused?: boolean }) {
  const { store, name } = useCatalogStore();
  const search = store((s) => s.search);
  const [query, setQuery] = useState(search);

  // keep in sync when search is set from elsewhere (home, scanner, reset); not while typing ("крем " keeps its space)
  useEffect(() => {
    setQuery((q) => (q.trim() === search ? q : search));
  }, [search]);

  // debounce typing; meanwhile the list shows «loading» at once (typing flag), not the old results
  useEffect(() => {
    const pending = query.trim() !== store.getState().search;
    if (store.getState().typing !== pending) store.setState({ typing: pending });
    if (!pending) return;
    const t = setTimeout(() => store.getState().set({ search: query.trim() }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  useEffect(() => () => store.setState({ typing: false }), [store]);

  return (
    <ProductSearch catalog label="Поиск по каталогу" paused={paused} value={query}
      onChange={text => {
        setQuery(text);
        if (!text && store.getState().search) store.getState().set({ search: "" });
      }}
      onSubmit={() => store.getState().set({ search: query.trim() })}
      onScan={() => router.push(name === "main" ? "/scanner" : `/scanner?store=${name}`)} />
  );
}

const styles = StyleSheet.create({
  field: { height: 44, flexDirection: "row", alignItems: "center", borderRadius: 22, borderWidth: 1, paddingLeft: 15, paddingRight: 4 },
  input: { height: 42, fontSize: 16, paddingHorizontal: 9, paddingVertical: 0, backgroundColor: "transparent" },
  hintRow: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 9, flexDirection: "row", alignItems: "center" },
  hintText: { fontSize: 16, lineHeight: 22, height: 22, includeFontPadding: false },
  hint: { position: "absolute", top: 0, left: 0, right: 0 },
  clear: { height: 42, width: 36, alignItems: "center", justifyContent: "center" },
  scan: { height: 42, width: 44, alignItems: "center", justifyContent: "center" },
});
