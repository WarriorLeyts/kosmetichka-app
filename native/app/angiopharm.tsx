import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { TitleBar } from "@/components/iosui/TitleBar";
import { Button } from "@/components/ui";
import { useIOS } from "@/ios";
import { angiopharmOrderRoute, selectionOrderId } from "@/orderProductSelection";
/** Old bookmarks must not lead to a general cart without an existing order. */
export default function Angiopharm() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const orderId = selectionOrderId(order), c = useIOS();
  if (orderId) return <Redirect href={angiopharmOrderRoute(orderId)} />;
  return <View style={{ flex: 1, padding: 20, backgroundColor: c.bg, gap: 16 }}>
    <TitleBar title="Ангиофарм" />
    <Text style={{ color: c.label, fontSize: 17, lineHeight: 25 }}>Откройте Ангиофарм в нужном заказе — выбранные товары придут менеджеру в его чат.</Text>
    <Button title="Мои заказы" onPress={() => router.replace("/orders")} />
  </View>;
}
