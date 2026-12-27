import { Skeleton } from "@/components/Skeleton";
import { memo, useMemo } from "react";
import { useIsFocused } from "@react-navigation/native";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { ProductImage as Image } from "@/components/ProductImage";
import { ProductLabels } from "./ProductLabels";
import { router } from "@/router";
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
export const Arrivals = memo(function Arrivals() {
  const focused = useIsFocused();
  const c = useIOS();
  const { data, loading } = useLoad(() => get<{ days: number; items: ArrivalItem[] }>("/api/team/arrivals"), [], { refocus: true });
  const fresh = useMemo(() => data?.items.filter(i => i.isNew).length ?? 0, [data]);
  if (loading && !data) return <Skeleton kind="strip" />;
  if (!data?.items.length) return null;
  return (
    <>
      <SectionTitle>
        Новые поступления · {data.items.length}
        {fresh ? ` · новинок ${fresh}` : ""}
      </SectionTitle>
      <FlatList horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
        data={data.items}
        keyExtractor={item => String(item.productId)}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        getItemLayout={(_, index) => ({ index, length: 170, offset: index * 180 })}
        renderItem={({ item: it }) => {
          const uri = focused && it.imageUrl ? it.imageUrl.replace(/(\/api\/1c\/[^?#]+)$/, "$1?w=320") : null;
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
        }}
      />
    </>
  );
});

const styles = StyleSheet.create({
  card: { width: 170, padding: 10 },
  imgBox: { height: 120, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  img: { width: "90%", height: "90%" },
  name: { marginTop: 8, fontWeight: "600", fontSize: 13.5, lineHeight: 18 },
});
