import { Redirect, useLocalSearchParams } from "expo-router";
import { CatalogBrowser } from "@/components/CatalogBrowser";
import { CatalogStoreContext, useAngiopharmCatalog } from "@/store/catalog";
import { angiopharmOrderRoute, selectionOrderId } from "@/orderProductSelection";
const ANGIO_STORE = { store: useAngiopharmCatalog, name: "angiopharm" as const };
/** Personal brand catalogue; old links with an order retain that order's picker. */
export default function Angiopharm() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const orderId = selectionOrderId(order);
  if (orderId) return <Redirect href={angiopharmOrderRoute(orderId)} />;
  return <CatalogStoreContext.Provider value={ANGIO_STORE}><CatalogBrowser collection="angiopharm" /></CatalogStoreContext.Provider>;
}
