/** Order additions use the existing chat request flow, never the general cart. */
export const PRODUCT_REQUEST_STATUSES = ["pending", "approved", "assembly", "consultation"];
export function selectionOrderId(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}
export function angiopharmOrderRoute(orderId: number): string {
  if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new Error("Заказ не найден");
  return `/order-add?order=${orderId}&mode=chat&collection=angiopharm`;
}
export function angiopharmOrderError(order: { angiopharmAccess?: boolean; status: string }): string | null {
  if (!order.angiopharmAccess) return "Доступ к Ангиофарму открывает менеджер в вашем заказе.";
  if (!PRODUCT_REQUEST_STATUSES.includes(order.status)) return "Этот заказ уже закрыт для добавления товаров. Напишите менеджеру в чате заказа.";
  return null;
}

/** Scanner returns to the picker for either order-selection store. */
export function isOrderSelectionStore(store: unknown): boolean {
  return store === "pick" || store === "angiopharm";
}
