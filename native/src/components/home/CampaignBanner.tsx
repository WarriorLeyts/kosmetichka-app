import { useSyncExternalStore } from "react";
import { useFonts, Inter_900Black } from "@expo-google-fonts/inter";
import { getPricingCampaign, campaignRevision, subscribeCampaign } from "@/campaignRuntime";
import type { Campaign } from "@/campaign";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { pricingCampaignActive } from "@/pricing";
import { useCatalog } from "@/store/catalog";
import { FitText } from "@/components/FitText";
import { money } from "@/format";

/** Light frost artwork, with live campaign terms and a real catalog action on every platform. */
export function CampaignBanner({ desktop = false }: { desktop?: boolean }) {
  const [fontsLoaded] = useFonts({ Inter_900Black });
  const displayFont = fontsLoaded ? "Inter_900Black" : undefined;
  useSyncExternalStore(subscribeCampaign, campaignRevision, campaignRevision);
  const campaign = getPricingCampaign();
  const { width } = useWindowDimensions();
  if (!pricingCampaignActive()) return null;
  const wide = desktop && width >= 1000;
  const open = () => {
    useCatalog.getState().reset();
    useCatalog.getState().set({ quick: campaign.usePromoPrices ? ["promo"] : [] });
    router.navigate(campaign.usePromoPrices ? "/catalog?quick=promo" : "/catalog");
  };

  return (
    <LinearGradient
      testID="snow-campaign-banner"
      colors={["#ffffff", "#fcf9ff", "#efe5fb"]}
      locations={[0, 0.55, 1]}
      start={{ x: 0.2, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ borderRadius: 28, overflow: "hidden", padding: wide ? 28 : 18 }}
    >
      <View pointerEvents="none" accessible={false} style={{ position: "absolute", inset: 0 }}>
        <Image source={require("../../../assets/winter/crystal-corner.webp")} contentFit="contain"
          style={{ position: "absolute", left: -6, top: -4, width: 140, height: 94, opacity: 0.8 }} />
        <Image source={require("../../../assets/winter/crystal-corner.webp")} contentFit="contain"
          style={{ position: "absolute", right: -6, top: -4, width: 140, height: 94, opacity: 0.8, transform: [{ scaleX: -1 }] }} />
        <Image source={require("../../../assets/winter/crystal-corner.webp")} contentFit="contain"
          style={{ position: "absolute", right: -10, bottom: -5, width: 150, height: 100, opacity: 0.7, transform: [{ rotate: "180deg" }] }} />
      </View>
      <View style={{ alignItems: "center", paddingTop: 16, marginBottom: 8 }}>
        <Text style={{ color: "#c61a76", fontSize: wide ? 20 : 17, fontWeight: "800", letterSpacing: 0.6 }}>КОСМЕТИЧКА</Text>
        <Text style={{ color: "#68357f", backgroundColor: "#efdef8", borderRadius: 16,
          paddingHorizontal: 15, paddingVertical: 6, marginTop: 10, fontSize: 13, fontWeight: "700" }}>
          {campaignPeriod(campaign)}
        </Text>
        <FitText accessibilityRole="header" minimumFontScale={0.75}
          style={{ fontSize: wide ? 40 : 31, lineHeight: wide ? 48 : 40, fontWeight: "900",
            fontFamily: displayFont, color: "#531340", textAlign: "center", marginTop: 12, alignSelf: "stretch" }}>
          {campaign.name}
        </FitText>
        <Text style={{ fontSize: wide ? 18 : 15, color: "#75458b", textAlign: "center", marginTop: 3 }}>
          Косметика и парфюмерия
        </Text>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: wide ? 24 : 0 }}>
        <View style={{ flex: wide ? 1 : undefined, minWidth: 0, marginVertical: wide ? 0 : 10 }}>
          <Image source={require("../../../assets/promo/snow-products.webp")} contentFit="contain"
            accessibilityLabel="Тональный крем Vivienne Sabo, парфюм Ameerat Al Arab и блеск для губ Vivienne Sabo в снегу"
            style={{ width: "100%", aspectRatio: 1.5, borderRadius: 20 }} />
        </View>
        <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>
          <Ticket campaign={campaign} displayFont={displayFont} wide={wide} />
          {campaign.discountSteps.map(({ from, percent }) => (
            <View key={from} style={{ borderRadius: 22, backgroundColor: "rgba(255,255,255,0.82)",
              paddingVertical: 13, paddingHorizontal: 12, marginTop: 9, alignItems: "center" }}>
              <FitText style={{ fontSize: wide ? 24 : 22, fontWeight: "900", color: "#c51370", textAlign: "center", alignSelf: "stretch" }}>
                Дополнительно −{percent}%
              </FitText>
              <Text style={{ color: "#663b7c", fontSize: 14, marginTop: 3, textAlign: "center" }}>
                при заказе от {money(from)}
              </Text>
            </View>
          ))}
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Смотреть акционные товары"
            style={({ pressed }) => ({ marginTop: 14, opacity: pressed ? 0.85 : 1 })}>
            <LinearGradient colors={["#ed2791", "#d00072"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={{ paddingHorizontal: 16, minHeight: 48, paddingVertical: 10, borderRadius: 28,
                flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center" }}>
              <FitText style={{ fontSize: 17, fontWeight: "900", fontFamily: displayFont, color: "#fff", flexShrink: 1 }}>
                Смотреть товары
              </FitText>
              <Ionicons name="arrow-forward" color="#fff" size={21} />
            </LinearGradient>
          </Pressable>
          <Text style={{ fontSize: 10, lineHeight: 14, color: "#775485", textAlign: "center", marginTop: 10 }}>
            На шок-цены дополнительная скидка не действует. Применяется одна максимальная скидка по сумме заказа.
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function Ticket({ campaign, displayFont, wide }: { campaign: Campaign; displayFont?: string; wide: boolean }) {
  return <View style={{ backgroundColor: "rgba(255,255,255,0.86)", borderRadius: 24,
    paddingHorizontal: 12, paddingVertical: 14, alignItems: "center" }}>
    <Text style={{ fontSize: wide ? 21 : 18, textAlign: "center", fontWeight: "800", color: "#66357f" }}>Крупный опт от</Text>
    <FitText style={{ fontSize: wide ? 55 : 48, lineHeight: wide ? 66 : 60, textAlign: "center",
      fontWeight: "900", fontFamily: displayFont, color: "#df007b", alignSelf: "stretch" }}>
      {money(campaign.bigWholesaleMin)}
    </FitText>
    {campaign.bigWholesaleMin < 50000 && <Text style={{ fontSize: 16, textAlign: "center", color: "#79518c" }}>
      вместо <Text style={{ textDecorationLine: "line-through" }}>50 000 ₽</Text>
    </Text>}
  </View>;
}

function campaignPeriod(campaign: Campaign) {
  const dates = [campaign.startsAt, campaign.endsAt && new Date(Date.parse(campaign.endsAt) - 1).toISOString()].filter(Boolean);
  const options = { timeZone: "Europe/Moscow", day: "numeric", month: "long" } as const;
  if (dates.length === 2) {
    const [start, end] = dates.map(d => new Date(d!));
    const month = new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", month: "long", year: "numeric" });
    if (month.format(start) === month.format(end)) {
      return `${start.toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow", day: "numeric" })}–${end.toLocaleDateString("ru-RU", options)}`;
    }
  }
  return dates.map(d => new Date(d!).toLocaleDateString("ru-RU", options)).join(" — ");
}
