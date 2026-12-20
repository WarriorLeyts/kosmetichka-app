import { Skeleton } from "@/components/Skeleton";
import { useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ProductImage as Image } from "@/components/ProductImage";
import { ProductLabels } from "./ProductLabels";
import { router } from "expo-router";
import { Card, SectionTitle } from "./kit";
import { useLoad } from "../useLoad";
import { get } from "../api";
import { date } from "../format";
import { useIOS } from "../ios";

type ArrivalItem = { productId: number; name: string; imageUrl: string | null; stock: number; arrivedAt: string; isNew: boolean; places: string[] };

/**
 * «Новые поступления» for staff (Сводка): everything that came in the last 10 days to the warehouse
 * (приходы) or to the shop (перемещения на Мегу) and is in stock; where it came; «Новинка».
 */
export function Arrivals() {
  const focused = useIsFocused();
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(0);
  const c = useIOS();
  const { data, loading } = useLoad(() => get<{ days: number; items: ArrivalItem[] }>("/api/team/arrivals"), [], { refocus: true });
  if (loading && !data) return <Skeleton kind="strip" webOnly />;
  if (!data?.items.length) return null;
  const fresh = data.items.filter((i) => i.isNew).length;
  return (
    <>
      <SectionTitle>
        Новые поступления · {data.items.length}
        {fresh ? ` · новинок ${fresh}` : ""}
      </SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        onScroll={e => setOffset(Math.max(0, e.nativeEvent.contentOffset.x))}
        scrollEventThrottle={64}>
        {data.items.map((it, i) => {
          // A horizontal ScrollView mounts the entire feed, including offscreen photos.
          const visible = focused && width > 0 && i * 180 < offset + width && i * 180 + 170 > offset;
          const uri = visible && it.imageUrl ? it.imageUrl.replace(/(\/api\/1c\/[^?#]+)$/, "$1?w=320") : null;
          return (
          <Card key={it.productId} style={styles.card} onPress={() => router.push({ pathname: "/product/[id]", params: { id: String(it.productId) } })}>
            <View style={styles.imgBox}>
              {uri ? <Image source={{ uri }} style={styles.img} contentFit="contain" priority="low" /> : null}
              <ProductLabels labels={[it.isNew ? "new" : "back"]} reserveFavorite={false} />
            </View>
            <Text style={[styles.name, { color: c.label }]} numberOfLines={2}>
              {it.name}
            </Text>
            <Text style={{ color: c.secondary, fontSize: 12.5, marginTop: 4 }}>
              {it.places.join(" + ")} · {date(it.arrivedAt)}
            </Text>
          </Card>
          );
        })}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  card: { width: 170, padding: 10 },
  imgBox: { height: 120, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  img: { width: "90%", height: "90%" },
  name: { marginTop: 8, fontWeight: "600", fontSize: 13.5, lineHeight: 18 },
});
