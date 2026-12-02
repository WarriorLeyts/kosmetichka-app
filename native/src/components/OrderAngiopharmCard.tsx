import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useIOS } from "@/ios";
import { LinearGradient } from "expo-linear-gradient";
export function OrderAngiopharmCard() {
  const c = useIOS();
  return <View testID="order-angiopharm-access" style={{ padding: 20, borderRadius: 24, backgroundColor: c.cell, gap: 12, marginVertical: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Ionicons name="lock-open-outline" size={24} color="#8b3dff" /><Text style={{ color: c.label, flex: 1, fontSize: 20, fontWeight: "700" }}>Вам открыт Ангиофарм</Text></View>
    <Text style={{ color: c.secondary, fontSize: 15, lineHeight: 22 }}>Менеджер открыл для вас товары бренда. Посмотрите, что сейчас есть в наличии.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Смотреть товары в наличии" onPress={() => router.push("/angiopharm")}><LinearGradient colors={["#8b3dff", "#e82c87"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 24, minHeight: 48, paddingHorizontal: 15, paddingVertical: 12, alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }}>Смотреть товары в наличии</Text></LinearGradient></Pressable>
  </View>;
}
