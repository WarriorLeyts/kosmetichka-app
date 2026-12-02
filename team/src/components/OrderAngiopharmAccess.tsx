import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { put } from "@/api";
import { useIOS } from "@/ios";
import { ActionButton, Card } from "./kit";
export function OrderAngiopharmAccess({ orderId, enabled, onChanged }: { orderId: number; enabled: boolean; onChanged: () => Promise<unknown> }) {
  const c = useIOS(); const running = useRef(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function toggle() {
    if (running.current) return; running.current = true; setBusy(true); setError("");
    try { await put(`/api/team/orders/${orderId}/angiopharm-access`, { enabled: !enabled }); await onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось изменить доступ"); }
    finally { running.current = false; setBusy(false); }
  }
  return <Card><View style={{ gap: 10 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}><Ionicons name={enabled ? "lock-open-outline" : "lock-closed-outline"} size={22} color="#8b3dff" /><Text style={{ color: c.label, fontSize: 17, fontWeight: "700" }}>Ангиофарм</Text></View>
    <Text style={{ color: c.secondary, fontSize: 13, lineHeight: 19 }}>{enabled ? "Доступ открыт этому клиенту. В его заказах есть переход к товарам бренда в наличии." : "Откройте доступ по запросу клиента — он увидит товары бренда и сможет их заказать."}</Text>
    <ActionButton label={busy ? "Сохраняем…" : enabled ? "Закрыть доступ к Ангиофарм" : "Открыть Ангиофарм"} onPress={toggle} disabled={busy} />
    {error ? <Text style={{ color: "#e5484d", fontSize: 13 }}>{error}</Text> : null}
  </View></Card>;
}
