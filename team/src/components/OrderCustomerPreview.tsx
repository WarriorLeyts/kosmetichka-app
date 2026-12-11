import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIOS } from "../ios";
import { plural, time } from "../format";
import { isUnread } from "../store/chatSeen";
import type { ChatMarks, CustomerActivity } from "../types";

type Seen = Parameters<typeof isUnread>[0];
const LABELS: Record<CustomerActivity["kind"], { title: string; icon: keyof typeof Ionicons.glyphMap }> = {
  text: { title: "Клиент пишет", icon: "chatbubble-ellipses" },
  image: { title: "Фото от клиента", icon: "image-outline" },
  video: { title: "Видео от клиента", icon: "videocam-outline" },
  audio: { title: "Голосовое сообщение", icon: "mic-outline" },
  file: { title: "Файл от клиента", icon: "document-attach-outline" },
  question: { title: "Вопрос о товаре", icon: "help-circle-outline" },
  change: { title: "Клиент изменил заказ", icon: "create-outline" },
  "product-request": { title: "Просит добавить", icon: "bag-add-outline" },
};

/** Reading list previews never marks a chat as read. Use the existing device/staff reply cutoff. */
export function unreadOrderActivity(orderId: number, marks: ChatMarks, seen: Seen) {
  if (!isUnread(seen, orderId, marks)) return [];
  const cutoff = Math.max(seen.seen[orderId] ?? 0, marks.lastStaffMessageId ?? 0);
  return (marks.customerActivity ?? []).filter(m => m.id > cutoff && Date.parse(m.createdAt) >= seen.since).sort((a, b) => b.id - a.id);
}

/** Keep customer context visible after reading; unread state only controls the new-message labels. */
export function OrderCustomerPreview({ order, seen }: { order: { id: number } & ChatMarks; seen: Seen }) {
  const c = useIOS(), dark = c.blurTint === "dark";
  const activity = [...(order.customerActivity ?? [])].sort((a, b) => b.id - a.id);
  const unread = unreadOrderActivity(order.id, order, seen);
  const unreadMessages = unread.filter(m => m.kind !== "product-request");
  const unreadRequests = unread.filter(m => m.kind === "product-request" && m.product && !m.product.added);
  const legacyUnread = !order.customerActivity && isUnread(seen, order.id, order);
  const messages = activity.filter(m => m.kind !== "product-request");
  const requests = activity.filter(m => m.kind === "product-request" && m.product && !m.product.added);
  const latest = messages[0];
  if (!latest && !requests.length && !legacyUnread) return null;
  const pink = dark ? "#FF8ABD" : "#C2185B", violet = dark ? "#C29AFF" : "#843BDE";
  const count = (n: number) => `${n}${order.customerActivityLimit && n >= order.customerActivityLimit ? "+" : ""}`;
  return <View testID={`order-customer-preview-${order.id}`} style={{ gap: 9, marginTop: 11 }}>
    {latest || legacyUnread ? <View style={[styles.box, { backgroundColor: dark ? "#4A2138" : "#FCE8F1" }]}>
      <View style={styles.header}><View style={styles.label}>
        <Ionicons name={latest ? LABELS[latest.kind].icon : "chatbubble-ellipses"} size={15} color={pink} />
        <Text style={[styles.title, { color: pink }]}>{latest ? LABELS[latest.kind].title : "Новое сообщение"}</Text>
        {unreadMessages.length ? <Text testID={`order-message-new-${order.id}`} accessibilityLabel={`Новых сообщений: ${count(unreadMessages.length)}`} style={[styles.count, { color: pink, backgroundColor: c.cell }]}>{unreadMessages.length > 1 ? `Новых: ${count(unreadMessages.length)}` : "Новое"}</Text> : null}
      </View>{latest ? <Text style={[styles.time, { color: c.secondary }]}>{time(latest.createdAt)}</Text> : null}</View>
      {latest ? <Text numberOfLines={2} style={[styles.body, { color: c.label }]}>{latest.text}</Text> : null}
    </View> : null}
    {requests.length ? <View testID={`order-product-requests-${order.id}`} style={[styles.box, { backgroundColor: dark ? "#3C2454" : "#F1E6FF" }]}>
      <View style={styles.header}><View style={styles.label}>
        <Ionicons name="bag-add-outline" size={15} color={violet} /><Text style={[styles.title, { color: violet }]}>Просит добавить</Text>
        {requests.length > 1 ? <Text style={[styles.count, { color: violet, backgroundColor: c.cell }]}>{count(requests.length)}</Text> : null}
        {unreadRequests.length ? <Text testID={`order-request-new-${order.id}`} style={[styles.count, { color: violet, backgroundColor: c.cell }]}>Новое</Text> : null}
      </View><Text style={[styles.time, { color: c.secondary }]}>{time(requests[0].createdAt)}</Text></View>
      <View style={{ gap: 6, marginTop: 8 }}>{requests.slice(0, 3).map(request => <View key={request.id} style={styles.product}>
        <Text numberOfLines={2} style={[styles.productName, { color: c.label }]}>{request.product!.name}{request.product!.variantName ? ` · ${request.product!.variantName}` : ""}</Text>
        <Text style={[styles.quantity, { color: violet }]}>{request.product!.quantity} шт.</Text>
      </View>)}</View>
      {requests.length > 3 ? <Text style={{ color: violet, fontSize: 12, marginTop: 8 }}>Ещё {requests.length - 3}{order.customerActivityLimit && requests.length >= order.customerActivityLimit ? "+" : ""} {plural(requests.length - 3, "позиция", "позиции", "позиций")}</Text> : null}
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 12 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  label: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  title: { fontSize: 12.5, fontWeight: "700", flexShrink: 1 },
  count: { fontSize: 11, fontWeight: "600", borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  time: { fontSize: 11, marginTop: 2 },
  body: { fontSize: 14, lineHeight: 20, marginTop: 7 },
  product: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  productName: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  quantity: { fontSize: 14, lineHeight: 19, fontWeight: "600", flexShrink: 0 },
});
