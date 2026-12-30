import { brandFill } from "@/brandFill";
import { Pressable } from "@/components/Pressable";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "@/router";
import { useIOS } from "@/ios";
import { LinearGradient } from "expo-linear-gradient";
import { angiopharmOrderRoute } from "@/orderProductSelection";
export function OrderAngiopharmCard({ orderId }: { orderId: number }) {
  const c = useIOS();
  return <View testID="order-angiopharm-access" style={{ padding: 20, borderRadius: 24, backgroundColor: c.cell, gap: 12, marginVertical: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Ionicons name="lock-open-outline" size={24} color="#8b3dff" /><Text style={{ color: c.label, flex: 1, fontSize: 20, fontWeight: "700" }}>Вам открыт Ангиофарм</Text></View>
    <Text style={{ color: c.secondary, fontSize: 15, lineHeight: 22 }}>Выберите товары и количество. Заявка придёт менеджеру в чат этого заказа — он добавит товары в его состав.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Выбрать товары в этот заказ" onPress={() => router.push(angiopharmOrderRoute(orderId))}><LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ borderRadius: 24, minHeight: 48, paddingHorizontal: 15, paddingVertical: 12, alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }}>Выбрать товары в этот заказ</Text></LinearGradient></Pressable>
  </View>;
}
