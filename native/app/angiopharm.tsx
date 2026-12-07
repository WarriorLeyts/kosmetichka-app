import { Redirect, useLocalSearchParams } from "expo-router";
import { angiopharmOrderRoute, selectionOrderId } from "@/orderProductSelection";
/** Personal access applies to the ordinary catalogue; retain existing order links. */
export default function Angiopharm() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const orderId = selectionOrderId(order);
  if (orderId) return <Redirect href={angiopharmOrderRoute(orderId)} />;
  return <Redirect href="/catalog" />;
}
