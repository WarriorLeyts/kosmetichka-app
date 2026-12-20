import { Pressable } from "@/components/Pressable";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useIOS } from "../../ios";
import { useEmbedded } from "../../embedded";
import { colors } from "@/theme";

/** Inner screen header: violet back chevron + large title on one row (as on the mockups). */
export function TitleBar({ title, onBack, compact }: { title: string; onBack?: () => void; compact?: boolean }) {
  const c = useIOS();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")));
  const embedded = useEmbedded();
  return (
    <View style={styles.row}>
      {embedded ? null : (
      <Pressable onPress={back} hitSlop={10} accessibilityRole="button" accessibilityLabel="Назад" style={styles.back}>
        <Ionicons name="chevron-back" size={30} color={colors.brand} />
      </Pressable>
      )}
      <Text style={[styles.title, compact && { fontSize: 21 }, { color: c.label }]} numberOfLines={2} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingTop: 6, paddingBottom: 8 },
  back: { width: 40, height: 44, justifyContent: "center", marginLeft: -6 },
  title: { flex: 1, fontSize: 32, fontWeight: "700" },
});
