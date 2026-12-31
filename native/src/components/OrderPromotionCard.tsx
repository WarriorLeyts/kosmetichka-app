import { snowEnded } from "@/campaign";
import { useCampaign } from "@/useCampaign";
import { Pressable } from "@/components/Pressable";
import { Linking, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SHOP_ADDRESS, SHOP_MAP_URL } from "@/shop";
import { useIOS } from "@/ios";
import { colors } from "@/theme";
import type { OrderPromotion } from "@/types";

/** The order proves the qualifying purchase; the digital drum is operated in the shop. */
export function OrderPromotionCard({ participation, orderId }: { participation?: OrderPromotion | null; orderId: number }) {
  const c = useIOS();
  useCampaign();
  if (snowEnded() || !participation || participation.campaignId !== "mega-december-2026" || participation.qualifyingSubtotal < 3990 || Date.now() >= Date.parse(participation.endsAt)) return null;
  return <View testID="order-december-draw" style={{ padding: 20, borderRadius: 24, backgroundColor: c.cell, gap: 14, marginVertical: 16 }}>
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Ionicons name="sparkles-outline" size={27} color={colors.brand} /><Text accessibilityRole="header" style={{ color: c.label, fontSize: 21, fontWeight: "800", flex: 1 }}>Снежная акция — ваш заказ участвует в розыгрыше!</Text></View>
    <Text style={{ color: c.secondary, fontSize: 15, lineHeight: 22 }}>Ваш заказ подходит под условия акции от 3 990 ₽. Сумма учитывается до скидки по карте.</Text>
    <Text style={{ color: c.label, fontSize: 17, fontWeight: "700" }}>Какие призы можно выиграть</Text>
    <Text style={{ color: c.label, fontSize: 16, lineHeight: 25 }}>• iPhone Duo, iPad или Dyson{"\n"}• Призы от партнёров{"\n"}• Промокод на 500 баллов на следующую покупку{"\n"}• Право сыграть в призовой автомат{"\n"}• Право открыть ящик с призами</Text>
    <Text style={{ color: c.label, fontSize: 17, fontWeight: "700" }}>Куда подойти</Text>
    <Text style={{ color: c.label, fontSize: 16, lineHeight: 23 }}>Косметичка{"\n"}{SHOP_ADDRESS}</Text>
    <Pressable accessibilityRole="link" accessibilityLabel="Косметичка на карте" onPress={() => void Linking.openURL(SHOP_MAP_URL)} style={{ paddingVertical: 6 }}><Text style={{ color: colors.brand, fontWeight: "700" }}>Открыть на карте →</Text></Pressable>
    <View style={{ padding: 15, borderRadius: 16, backgroundColor: c.blurTint === "dark" ? "#42245B" : "#F3EAFF", gap: 7 }}>
      <Text style={{ color: c.label, fontSize: 17, fontWeight: "800", lineHeight: 24 }}>Покажите сотруднику оформленный заказ №{orderId}</Text>
      <Text style={{ color: c.label, fontSize: 15, lineHeight: 22 }}>После оплаты покупки сотрудник проверит заказ и предоставит доступ к цифровому барабану в магазине.</Text>
    </View>
    <Text style={{ color: c.secondary, fontSize: 13, lineHeight: 19 }}>Акция действует с 1 по 31 декабря. Подарок не гарантирован. Приз определяет барабан; доступ к автомату и ящику тоже выпадает через барабан.</Text>
  </View>;
}
