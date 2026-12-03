import { useState, useSyncExternalStore } from "react";
import { useFonts, Inter_900Black } from "@expo-google-fonts/inter";
import { getPricingCampaign, campaignRevision, subscribeCampaign } from "@/campaignRuntime";
import type { Campaign } from "@/campaign";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { router } from "expo-router";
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
    <LinearGradient testID="snow-campaign-banner" colors={["#fcf9ff", "#f4eafd", "#eee0f9"]}
      locations={[0, 0.53, 1]} start={{ x: 0.2, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, overflow: "hidden" }}>
      <View pointerEvents="none" accessible={false} style={{ position: "absolute", inset: 0 }}>
        <Image source={require("../../../assets/winter/frost-corner.webp")} contentFit="contain" style={{ position: "absolute", left: -5, top: -5, width: wide ? 210 : 145, height: wide ? 140 : 98, opacity: .85 }} />
        <Image source={require("../../../assets/winter/frost-corner.webp")} contentFit="contain" style={{ position: "absolute", right: -5, top: -5, width: wide ? 180 : 110, height: wide ? 120 : 74, opacity: .85, transform: [{ scaleX: -1 }] }} />
        <Image source={require("../../../assets/winter/frost-corner.webp")} contentFit="contain" style={{ position: "absolute", right: -5, bottom: -5, width: wide ? 190 : 125, height: wide ? 126 : 84, opacity: .7, transform: [{ rotate: "180deg" }] }} />
      </View>
      <View style={{ alignItems: "center", paddingHorizontal: 16, paddingTop: 30, gap: 10 }}>
        <Text style={{ color: "#c40970", fontSize: wide ? 25 : 21, fontWeight: "800", letterSpacing: .5 }}>КОСМЕТИЧКА</Text>
        <Text style={{ color: "#6e287d", backgroundColor: "#e8cdef", paddingHorizontal: 17, paddingVertical: 6, borderRadius: 24, fontSize: wide ? 17 : 14, fontWeight: "700" }}>{campaignPeriod(campaign)}</Text>
        <FitText accessibilityRole="header" style={{ fontSize: wide ? 46 : 36, lineHeight: wide ? 55 : 45, fontWeight: "900", fontFamily: displayFont, color: "#531340", textAlign: "center", alignSelf: "stretch", marginTop: 3 }}>{campaign.name}</FitText>
        <Text style={{ color: "#71287b", fontSize: wide ? 21 : 16, lineHeight: wide ? 28 : 22, textAlign: "center", marginTop: -5 }}>Косметика и парфюмерия</Text>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: wide ? 20 : 0, paddingHorizontal: wide ? 20 : 0 }}>
        <View style={{ width: wide ? "48%" : "100%", marginTop: wide ? 0 : 12 }}>
          <ApprovedArt crop={{ x: 28, y: 310, width: 477, height: 284 }} label="Товары из выбранного макета «Светлый иней»: тональный крем, парфюм Jardin Bohème и закрытый блеск для губ" />
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingHorizontal: wide ? 8 : 18, gap: 9, paddingBottom: 20 }}>
          <View style={{ backgroundColor: "rgba(255,255,255,0.76)", borderRadius: 25, paddingHorizontal: 12, paddingVertical: 10, alignItems: "center" }}>
            <Text style={{ color: "#651878", fontSize: wide ? 25 : 22, lineHeight: wide ? 32 : 28, fontWeight: "800" }}>Крупный опт от</Text>
            <FitText style={{ color: "#d50072", fontSize: wide ? 62 : 52, lineHeight: wide ? 76 : 65, fontWeight: "900", fontFamily: displayFont, alignSelf: "stretch", textAlign: "center" }}>{money(campaign.bigWholesaleMin)}</FitText>
            {campaign.bigWholesaleMin < 50000 ? <Text style={{ color: "#651878", fontSize: wide ? 20 : 17 }}>вместо <Text style={{ textDecorationLine: "line-through" }}>50 000 ₽</Text></Text> : null}
          </View>
          {campaign.discountSteps.map(step => <View key={step.from} style={{ backgroundColor: "rgba(255,255,255,0.76)", borderRadius: 22, padding: 10, alignItems: "center" }}>
            <FitText style={{ color: "#c40970", fontSize: wide ? 24 : 21, lineHeight: wide ? 31 : 28, fontWeight: "800", alignSelf: "stretch", textAlign: "center" }}>Дополнительно −{step.percent}%</FitText>
            <Text style={{ color: "#651878", fontSize: wide ? 17 : 14, lineHeight: wide ? 24 : 21, textAlign: "center" }}>при заказе от {money(step.from)}</Text>
          </View>)}
          {perfumeBundleActive(campaign) ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(255,255,255,0.8)", borderRadius: 22, padding: 12 }}>
            <Image source={require("../../../assets/promo/zielinski-vanilla.jpg")} contentFit="contain" style={{ width: wide ? 54 : 42, height: wide ? 76 : 62, borderRadius: 7 }} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={{ color: "#754885", fontSize: wide ? 12 : 9, fontWeight: "700" }}>ZIELINSKI & ROZEN</Text>
              <Text style={{ color: "#651878", fontSize: wide ? 20 : 16, lineHeight: wide ? 25 : 20, fontWeight: "800" }}>1+2 в подарок</Text>
              <Text style={{ color: "#754885", fontSize: wide ? 14 : 11, lineHeight: wide ? 20 : 15 }}>Любые 3 аромата из 4{`\n`}по 30 мл</Text>
            </View>
            <View style={{ alignItems: "center", gap: 3 }}>
              <Text style={{ color: "#d50072", fontSize: wide ? 36 : 30, lineHeight: wide ? 44 : 38, fontWeight: "900", fontFamily: displayFont }}>999 ₽</Text>
              <Text style={{ color: "#754885", fontSize: 10 }}>за 3 флакона</Text>
              <Pressable onPress={() => router.push("/perfume-offer")} accessibilityRole="button" accessibilityLabel="Купить 1+2 за 999 рублей" style={{ borderRadius: 20, overflow: "hidden", marginTop: 3 }}>
                <LinearGradient colors={["#ef1689", "#cd006b"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingVertical: 7, paddingHorizontal: 12, minHeight: 32, justifyContent: "center" }}><Text style={{ color: "white", fontSize: 12, fontWeight: "800" }}>Купить →</Text></LinearGradient>
              </Pressable>
            </View>
          </View> : null}
          <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Смотреть все акционные товары" style={{ borderRadius: 28, overflow: "hidden", marginTop: 2 }}>
            <LinearGradient colors={["#ef1689", "#cd006b"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ minHeight: 48, paddingHorizontal: 15, paddingVertical: 10, alignItems: "center", justifyContent: "center" }}>
              <FitText style={{ color: "white", fontSize: wide ? 22 : 20, fontWeight: "800" }}>Смотреть товары →</FitText>
            </LinearGradient>
          </Pressable>
          <Text style={{ color: "#754885", fontSize: wide ? 12 : 10, lineHeight: 15, textAlign: "center", marginTop: 3 }}>На акционные товары дополнительная скидка не действует.</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

/** The original approved artwork is displayed through a viewport, without redrawing the products. */
function ApprovedArt({ crop, label }: { crop: { x: number; y: number; width: number; height: number }; label?: string }) {
  const [width, setWidth] = useState(0);
  const scale = width / crop.width;
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} testID={label ? "approved-light-frost-products" : undefined}
    accessible={!!label} accessibilityLabel={label} pointerEvents="none"
    style={{ width: "100%", aspectRatio: crop.width / crop.height, overflow: "hidden" }}>
    {width > 0 ? <Image source={require("../../../assets/promo/light-frost-approved.png")} contentFit="fill" accessible={false}
      style={{ position: "absolute", width: 1536 * scale, height: 1024 * scale, left: -crop.x * scale, top: -crop.y * scale }} /> : null}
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
