import { Skeleton } from "@/components/Skeleton";
import { useEffect, useRef, useState } from "react";
import { Pressable } from "@/components/Pressable";
import { Modal, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { get, imageUrl, put } from "@/api";
import { useIOS } from "@/ios";
import { money } from "@/format";
import { ActionButton, VIOLET } from "./kit";

type Offer = { packs: number; productIds: number[]; products: { id: number; name: string; imagePath: string | null; available: number | null }[] };
export function PerfumeBundleEditor({ orderId, groupId, onClose, onChanged, onBusy }: { orderId: number; groupId: string | null; onClose: () => void; onChanged: () => Promise<unknown>; onBusy: (busy: boolean) => void }) {
  const c = useIOS(); const [offer, setOffer] = useState<Offer | null>(null); const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const running = useRef(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!groupId) return;
    let current = true; setLoading(true); setOffer(null); setError("");
    get<Offer>(`/api/team/orders/${orderId}/perfume-bundle?group=${encodeURIComponent(groupId)}`).then(value => { if (current) { setOffer(value); setSelected(value.productIds); } }).catch(e => { if (current) setError(e instanceof Error ? e.message : "Не удалось загрузить ароматы"); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [orderId, groupId, retry]);
  const close = () => { if (!running.current) onClose(); };
  const save = async () => {
    if (running.current || !offer || selected.length !== 3 || !groupId) return;
    running.current = true; setSaving(true); onBusy(true); setError("");
    try { await put(`/api/team/orders/${orderId}/perfume-bundle`, { group: groupId, productIds: selected }); await onChanged(); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось заменить ароматы"); }
    finally { running.current = false; setSaving(false); onBusy(false); }
  };
  return <Modal visible={groupId !== null} transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, backgroundColor: "rgba(10,3,20,.55)", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: c.cell, borderRadius: 24, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Text style={{ flex: 1, color: c.label, fontSize: 21, fontWeight: "800" }}>Изменить ароматы</Text><Pressable accessibilityRole="button" accessibilityLabel="Закрыть выбор ароматов" disabled={saving} onPress={close} hitSlop={10}><Text style={{ color: c.secondary, fontSize: 26 }}>×</Text></Pressable></View>
        {loading ? <Skeleton kind="bundle" /> : null}
        {offer ? <>
          <Text style={{ color: c.secondary }}>Выберите любые 3 флакона из 4 ароматов. Можно повторять. {offer.packs > 1 ? `Наборов: ${offer.packs}. Состав изменится у каждого.` : "Цена набора — 999 ₽."}</Text>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {offer.products.map(p => {
              const count = selected.filter(id => id === p.id).length;
              const canAdd = selected.length < 3 && (p.available == null || (count + 1) * offer.packs <= p.available);
              return <View key={p.id} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 7 }}>
                <Image source={{ uri: imageUrl(p.imagePath, 160) ?? undefined }} style={{ width: 50, height: 64, backgroundColor: "#fff", borderRadius: 10 }} contentFit="contain" />
                <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: c.label, fontWeight: "600", fontSize: 14 }}>{p.name}</Text>{p.available === 0 ? <Text style={{ color: c.secondary, marginTop: 4 }}>Нет в наличии</Text> : null}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 9 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Убрать аромат: ${p.name}`} disabled={saving || !count} onPress={() => setSelected(s => { const next = [...s]; next.splice(next.indexOf(p.id), 1); return next; })} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: c.bg, opacity: count ? 1 : 0.4 }}><Text style={{ color: VIOLET, fontSize: 24 }}>−</Text></Pressable>
                    <Text style={{ color: c.label, fontSize: 18, fontWeight: "700" }}>{count}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Добавить аромат: ${p.name}`} disabled={saving || !canAdd} onPress={() => setSelected(s => [...s, p.id])} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: VIOLET, opacity: canAdd ? 1 : 0.35 }}><Text style={{ color: "#fff", fontSize: 24 }}>+</Text></Pressable>
                  </View>
                </View>
              </View>;
            })}
          </ScrollView>
          <Text style={{ color: c.label, fontWeight: "700" }}>Выбрано {selected.length} из 3 · {money(offer.packs * 999)}</Text>
          <Text style={{ color: c.secondary, fontSize: 13 }}>Проверка сборки для заменённых флаконов сбросится. Клиент увидит новый состав заказа.</Text>
          <ActionButton label="Сохранить ароматы" loading={saving} disabled={selected.length !== 3 || saving} onPress={() => void save()} />
        </> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: "#d12959" }}>{error}</Text> : null}
        {!offer && !loading ? <ActionButton label="Повторить" kind="soft" onPress={() => setRetry(v => v + 1)} /> : null}
      </View>
    </View>
  </Modal>;
}
