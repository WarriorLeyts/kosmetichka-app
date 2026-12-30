import { brandFill } from "@/brandFill";
import { useSyncExternalStore } from "react";
import { useFonts, Inter_900Black } from "@expo-google-fonts/inter";
import { getPricingCampaign, campaignRevision, subscribeCampaign } from "@/campaignRuntime";
import type { Campaign } from "@/campaign";
import { Pressable } from "@/components/Pressable";
import { Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { router } from "@/router";
import { pricingCampaignActive } from "@/pricing";
import { useCatalog } from "@/store/catalog";
import { FitText } from "@/components/FitText";
import { perfumeBundleActive } from "@/perfumeBundle";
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
      <View style={{ alignItems: "center", paddingTop: 10, gap: 8 }}>
        <Text style={{ color: "#7839ad", backgroundColor: "#f0e2fb", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, fontSize: wide ? 16 : 11, fontWeight: "800", letterSpacing: .3 }}>КОСМЕТИЧКА · {campaignPeriod(campaign).toUpperCase()}</Text>
        <FitText accessibilityRole="header" style={{ fontSize: wide ? 44 : 30, fontWeight: "900", fontFamily: displayFont, color: "#531340", textAlign: "center", alignSelf: "stretch" }}>{campaign.name}</FitText>
        <Text style={{ color: "#9271a8", fontSize: wide ? 17 : 12, lineHeight: wide ? 24 : 17, textAlign: "center" }}>Косметика, парфюмерия{perfumeBundleActive(campaign) ? " и подарки к покупке" : ""}</Text>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: wide ? 28 : 10, marginTop: 12 }}>
        <Image source={require("../../../assets/promo/snow-products.webp")} contentFit="contain"
          accessibilityLabel="Косметика и парфюмерия — Снежная акция"
          style={{ width: wide ? "45%" : "100%", aspectRatio: 1.5, borderRadius: 20 }} />
        <View style={{ flex: 1, minWidth: 0, gap: 9 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.87)", borderRadius: 22, padding: wide ? 16 : 12, alignItems: "center", justifyContent: "center", minHeight: wide ? 122 : 108 }}>
              <Text style={{ color: "#784294", fontSize: wide ? 18 : 12, fontWeight: "800" }}>Крупный опт от</Text>
              <FitText style={{ color: "#df007b", fontSize: wide ? 39 : 29, fontWeight: "900", fontFamily: displayFont, alignSelf: "stretch", textAlign: "center" }}>{money(campaign.bigWholesaleMin)}</FitText>
              {campaign.bigWholesaleMin < 50000 ? <Text style={{ color: "#a080b1", fontSize: wide ? 14 : 10 }}>вместо <Text style={{ textDecorationLine: "line-through" }}>50 000 ₽</Text></Text> : null}
            </View>
            {campaign.discountSteps.map(step => <View key={step.from} style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.87)", borderRadius: 22, padding: 10, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#784294", fontSize: wide ? 18 : 12, fontWeight: "800" }}>Дополнительно</Text>
              <Text style={{ color: "#df007b", fontSize: wide ? 43 : 32, fontWeight: "900", fontFamily: displayFont }}>−{step.percent}%</Text>
              <FitText style={{ color: "#a080b1", fontSize: wide ? 14 : 10, textAlign: "center", alignSelf: "stretch" }}>при заказе от {money(step.from)}</FitText>
            </View>)}
          </View>
          {perfumeBundleActive(campaign) ? <Pressable onPress={() => router.push("/perfume-offer")} accessibilityRole="button" accessibilityLabel="1+2 в подарок: любые три аромата Zielinski & Rozen за 999 рублей" style={{ flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "rgba(255,255,255,0.87)", borderRadius: 22, padding: 12 }}>
            <Image source={require("../../../assets/promo/zielinski-vanilla.jpg")} contentFit="contain" style={{ width: 50, height: 70, borderRadius: 9 }} />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={{ color: "#9271a8", fontSize: wide ? 13 : 9, fontWeight: "700" }}>ZIELINSKI & ROZEN</Text>
              <Text style={{ color: "#772799", fontSize: wide ? 22 : 15, lineHeight: wide ? 28 : 19, fontWeight: "800" }}>1+2 в подарок</Text>
              <Text style={{ color: "#9271a8", fontSize: wide ? 14 : 11, lineHeight: wide ? 20 : 15 }}>Любые 3 аромата из 4{`\n`}по 30 мл</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}><FitText style={{ color: "#df007b", fontSize: wide ? 37 : 29, fontWeight: "900", fontFamily: displayFont }}>999 ₽</FitText><Text style={{ color: "#9271a8", fontSize: wide ? 13 : 10 }}>за 3 флакона</Text></View>
          </Pressable> : null}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 3 }}>
            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Смотреть все акционные товары" style={{ flex: 1, minHeight: 48, padding: 10, borderRadius: 26, backgroundColor: "#f0e6fa", alignItems: "center", justifyContent: "center" }}><FitText style={{ color: "#9f3bc0", fontSize: wide ? 16 : 12, fontWeight: "800" }}>Все акции →</FitText></Pressable>
            {perfumeBundleActive(campaign) ? <Pressable onPress={() => router.push("/perfume-offer")} accessibilityRole="button" accessibilityLabel="Купить 1+2 за 999 рублей" style={{ flex: 1.7 }}><LinearGradient colors={brandFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ minHeight: 48, borderRadius: 26, padding: 10, alignItems: "center", justifyContent: "center" }}><FitText style={{ color: "white", fontSize: wide ? 16 : 12, fontWeight: "800" }}>Купить 1+2 за 999 ₽</FitText></LinearGradient></Pressable> : null}
          </View>
          <Text style={{ color: "#a080b1", fontSize: 10, textAlign: "center", marginTop: 4 }}>На акционные товары дополнительная скидка не действует.</Text>
        </View>
      </View>
    </LinearGradient>
  );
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
