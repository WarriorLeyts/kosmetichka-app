import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { put } from "@/api";
import { useIOS } from "@/ios";
import { ActionButton, Card } from "./kit";
type AccessProps = { enabled: boolean; onChanged: () => Promise<unknown>; disabled?: boolean; onBusy?: (busy: boolean) => void };
export function OrderAngiopharmAccess({ orderId, ...props }: AccessProps & { orderId: number }) {
  return <AngiopharmAccess {...props} endpoint={`/api/team/orders/${orderId}/angiopharm-access`} />;
}
export function CustomerAngiopharmAccess({ customerId, ...props }: AccessProps & { customerId: number }) {
  return <AngiopharmAccess {...props} endpoint={`/api/team/customers/${customerId}/angiopharm-access`} />;
}
function AngiopharmAccess({ endpoint, enabled, onChanged, disabled, onBusy }: AccessProps & { endpoint: string }) {
  const c = useIOS(); const running = useRef(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [access, setAccess] = useState(enabled);
  useEffect(() => setAccess(enabled), [enabled]);
  async function toggle() {
    if (running.current || disabled) return; running.current = true; setBusy(true); onBusy?.(true); setError("");
    try { const result = await put<{ enabled: boolean }>(endpoint, { enabled: !access }); setAccess(result.enabled); await onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось изменить доступ"); await onChanged(); }
    finally { running.current = false; setBusy(false); onBusy?.(false); }
  }
  return <Card><View style={{ gap: 10 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}><Ionicons name={access ? "lock-open-outline" : "lock-closed-outline"} size={22} color="#8b3dff" /><Text style={{ color: c.label, fontSize: 17, fontWeight: "700" }}>Ангиофарм</Text></View>
    <Text style={{ color: c.secondary, fontSize: 13, lineHeight: 19 }}>{access ? "Клиенту открыт полный доступ к Ангиофарму: каталог, поиск, карточки товаров и обычная корзина." : "Откройте доступ по запросу клиента — товары бренда станут доступны в каталоге и поиске, их можно будет добавлять в корзину."}</Text>
    <ActionButton label={busy ? "Сохраняем…" : access ? "Закрыть доступ к Ангиофарм" : "Открыть Ангиофарм"} onPress={toggle} disabled={busy || disabled} />
    {error ? <Text style={{ color: "#e5484d", fontSize: 13 }}>{error}</Text> : null}
  </View></Card>;
}
