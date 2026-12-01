import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { cardProductPrice, cardPromotionKey, freeCardOffer } from "./cardPurchase";
import { getPricingCampaign } from "./campaignRuntime";
import { useCampaign } from "./useCampaign";
import { useAuth, applyCardPurchaseState } from "./store/auth";
import { useCartStore } from "./store/cart";

/** A cart entitlement only. The cashier still issues the actual card after the order. */
export function useAutomaticGiftCard() {
  const customer = useAuth(s => s.customer), items = useCartStore(s => s.items);
  const declined = useCartStore(s => s.freeCardDeclinedFor), campaign = useCampaign();
  const offer = freeCardOffer(items, customer, Date.now(), campaign), key = cardPromotionKey(campaign);
  const card = items.find(i => i.cardRegistration);
  const signature = JSON.stringify([customer?.id, key, offer.qualifyingSubtotal, items.filter(i => !i.cardRegistration).map(i => [i.id, i.quantity])]);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(""), [tick, setTick] = useState(0);
  const running = useRef(false), failed = useRef<string | null>(null), mounted = useRef(true);
  const russianPhone = /^(7|8)\d{10}$/.test(customer?.phone?.replace(/\D/g, "") ?? "");
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { failed.current = null; setNotice(""); }, [customer?.id]);
  useEffect(() => {
    if (!customer) return;
    const cart = useCartStore.getState();
    if (card && customer.canPurchaseCard === false) {
      cart.remove(card.cartKey);
      setNotice(customer.cardPurchaseOrderId ? `Карта уже заказана в заказе №${customer.cardPurchaseOrderId}. После оформления на кассе скидочные цены будут доступны и для следующих заказов.` : "Повторная карта не нужна — она уже оформлена или заказана.");
      return;
    }
    if (card?.cardRegistration?.free && (customer.hasCard || Number(campaign.freeCardMin) > 0 && !offer.eligible)) {
      cart.remove(card.cartKey);
      setNotice(customer.hasCard ? "Скидочная карта уже есть в профиле. Повторную карту убрали из корзины." : "Бесплатная карта убрана: условия акции больше не выполнены. Платная карта не добавлялась.");
      return;
    }
    if (!offer.eligible || !russianPhone || declined === key || failed.current === signature) return;
    if (card) {
      if (!card.cardRegistration?.free || card.retailPrice !== 0 || card.discountPrice !== 0) {
        cart.setCardRegistration(card.cartKey, { ...card.cardRegistration!, free: true });
        setNotice("Карта стала бесплатной по акции. Товары пересчитаны по скидочным ценам.");
      }
      return;
    }
    if (running.current) return;
    const owner = customer.id;
    running.current = true; setBusy(true);
    void api.loyaltyProduct().then(({ product }) => {
      if (!product || !Number.isSafeInteger(product.id) || product.id <= 0) throw new Error("Не удалось получить карту. Повторите попытку.");
      const current = useAuth.getState().customer, state = useCartStore.getState();
      if (!mounted.current || current?.id !== owner || state.items.some(i => i.cardRegistration)
        || state.freeCardDeclinedFor === cardPromotionKey(getPricingCampaign())
        || !freeCardOffer(state.items, current).eligible) return;
      state.add(cardProductPrice({ ...product, cardRegistration: { fullName: current.name ?? "", birthDate: "", free: true } }, 0), 1);
      setNotice("Бесплатная карта добавлена. Товары уже пересчитаны по скидочным ценам. Перед оформлением заполните данные владельца.");
    }).catch(e => {
      if (e instanceof ApiError && e.code === "card_already_ordered" && useAuth.getState().customer?.id === owner) {
        applyCardPurchaseState(owner, { canPurchaseCard: false, cardPurchaseOrderId: e.cardPurchaseOrderId });
      }
      if (mounted.current && useAuth.getState().customer?.id === owner) {
        failed.current = signature;
        setNotice(e instanceof Error ? e.message : "Не удалось добавить бесплатную карту. Повторите попытку.");
      }
    }).finally(() => {
      running.current = false;
      if (mounted.current) { setBusy(false); setTick(n => n + 1); }
    });
  // The signature covers the merchandise, customer and policy; the tick settles an in-flight lookup.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, offer.eligible, customer?.hasCard, customer?.canPurchaseCard, customer?.cardPurchaseOrderId, russianPhone, card?.cartKey, card?.cardRegistration?.free, card?.retailPrice, declined, tick]);

  const removeCard = (cartKey: string) => {
    useCartStore.getState().setFreeCardDeclined(key);
    useCartStore.getState().remove(cartKey);
    setNotice("Карта убрана. Заказ можно оформить без неё.");
  };
  const retry = () => { failed.current = null; useCartStore.getState().setFreeCardDeclined(null); setNotice(""); setTick(n => n + 1); };
  const skip = () => { useCartStore.getState().setFreeCardDeclined(key); setNotice("Заказ будет оформлен без новой карты."); };
  const reject = (error: unknown) => {
    if (!(error instanceof ApiError) || !["free_card_unavailable", "card_already_ordered"].includes(error.code ?? "") || useAuth.getState().customer?.id !== customer?.id) return false;
    failed.current = signature;
    if (error.code === "card_already_ordered" && customer) applyCardPurchaseState(customer.id, { canPurchaseCard: false, cardPurchaseOrderId: error.cardPurchaseOrderId });
    const state = useCartStore.getState();
    state.items.filter(i => error.code === "card_already_ordered" ? i.cardRegistration : i.cardRegistration?.free).forEach(i => state.remove(i.cartKey));
    setNotice(error.message);
    return true;
  };
  return { offer, busy, notice, retry, skip, removeCard, reject,
    waitingForCard: offer.eligible && russianPhone && declined !== key && !card };
}
