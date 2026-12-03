export type ProductImage = { path: string; alt?: string | null };

export type Product = {
  universalPromoRetail?: boolean;
  /** A photo-less product is visible only through the customer’s own order. */
  orderOnly?: boolean;
  orderId?: number;
  assortmentEnabled?: boolean;
  variants?: { id: number; name: string; imageId: number; image: { path: string } }[];
  cardRegistration?: { fullName: string; birthDate: string; free?: true };
  /** «Новые поступления»: the product came to the company for the first time («Новинка») */
  arrivalNew?: boolean;
  id: number;
  guid?: string;
  name: string;
  barcode?: string | null;
  /** every barcode of the product in 1С (product page) */
  barcodes?: { barcode: string; unitName: string | null }[];
  article?: string | null;
  description?: string | null;
  stock?: number | null;
  minOrderQty?: number | null;
  brandGuid?: string | null;
  retailPrice?: number | null;
  discountPrice?: number | null;
  wholesalePrice?: number | null;
  bigWholesalePrice?: number | null;
  franchisePrice?: number | null;
  promoRetailPrice?: number | null;
  promoDiscountPrice?: number | null;
  promoWholesalePrice?: number | null;
  promoBigWholesalePrice?: number | null;
  regularPrices?: {
    retailPrice?: number | null;
    discountPrice?: number | null;
    wholesalePrice?: number | null;
    bigWholesalePrice?: number | null;
  franchisePrice?: number | null;
  };
  images?: ProductImage[];
  category?: { guid: string; name: string } | null;
  brand?: { guid?: string; name: string } | null;
  /** admin panel (admin.kosmetichka-opt.ru): labels «Новинка» / «Хит», card sections, address */
  labels?: string[];
  shortDescription?: string | null;
  features?: string | null;
  usage?: string | null;
  composition?: string | null;
  skinType?: string | null;
  country?: string | null;
  specs?: { name: string; value: string }[] | null;
  slug?: string | null;
};

export type Variant = { id: number; imageId: number; imageUrl: string; name: string };

/** imageUrl — a picture from the admin panel (else the built-in icon); hidden — not in the menus (admin panel) */
export type Category = { id?: number; guid: string; name: string; parentGuid?: string | null; sortOrder?: number; imageUrl?: string; hidden?: boolean };
export type Brand = { id?: number; guid: string; name: string };

export type CartItem = Product & {
  giftBundleId?: string;
  giftRole?: "paid" | "gift";
  /** Recomputed from current assortment metadata. */
  variantIssue?: "required" | "unavailable";
  cartKey: string;
  quantity: number;
  variantId?: number;
  variantName?: string | null;
  variantImageUrl?: string | null;
  /** the product is no longer in the catalogue (the cart's last check didn't find it) */
  gone?: boolean;
};

export type Customer = {
  angiopharmAccess?: boolean;
  id: number;
  name?: string | null;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  inn?: string | null;
  city?: string | null;
  address?: string | null;
  priceType?: string | null;
  /** a MAXMA loyalty card is linked (website: «Розница» with a card buys at «Скидка по карте») */
  /** the linked card gives the discount price («900…» or its owner in 1С «Максма Скидка») */
  hasCard?: boolean;
  canPurchaseCard?: boolean;
  cardPurchaseOrderId?: number | null;
  /** any MAXMA card is linked */
  cardLinked?: boolean;
  cardType?: "discount" | "bonus" | null;
  /** wholesale level the admin granted ("wholesale" | "big_wholesale") */
  wholesaleAccess?: string | null;
  /** wholesale customer: the admin let him see the retail price too (product card only) */
  showRetailPrice?: boolean;
  /** request for a wholesale price type: "pending" | "rejected" */
  roleRequest?: string | null;
  roleRequestStatus?: string | null;
  /** agreed to promo pushes («Акции и новости») */
  pushPromo?: boolean;
  manager?: string | null;
};

/** «Уведомления»: order status, manager message, back in stock, bonuses, wholesale request, promo */
export type AppNotification = {
  id: number;
  kind: "order" | "chat" | "restock" | "bonus" | "role" | "promo";
  title: string;
  body: string;
  /** in-app route opened on tap, e.g. "/order/12" */
  link: string | null;
  read: boolean;
  createdAt: string;
};

/** Price type («роль») the customer can switch to — /api/mobile/role */
export type RoleOption = { value: string; label: string; state: "current" | "available" | "request" | "pending" };
export type RoleInfo = {
  priceType: string;
  priceTypeLabel: string;
  wholesaleAccess: string | null;
  roleRequest: string | null;
  roleRequestStatus: string | null;
  roleOptions: RoleOption[];
  switched?: boolean;
  requested?: boolean;
};

export type OrderItem = {
  giftBundleId?: string | null;
  giftRole?: "paid" | "gift" | null;
  id: number;
  productId: number;
  productName: string;
  barcode?: string | null;
  quantity: number;
  price: number;
  total: number;
  variantName?: string | null;
  variantImageUrl?: string | null;
  imagePath?: string | null;
  /** what the manager did to this line (order detail only) */
  staffChange?: LineChange | null;
};

/** A manager's change of an order line: added it, or changed quantity / price / variant (old values). */
export type LineChange = {
  kind: "added" | "changed";
  oldQuantity: number | null;
  oldPrice: number | null;
  oldVariant: string | null;
  at: string;
};

/** A line taken out of the order — by the manager ("staff") or by the customer. */
export type RemovedOrderItem = {
  productId: number | null;
  productName: string;
  variantName: string | null;
  quantity: number | null;
  price: number | null;
  imagePath: string | null;
  by: "staff" | "customer";
  at: string;
};

export type OrderService = {
  phase: "queued" | "checking" | "assembly" | "confirmation" | "processing" | "paused" | "done" | "cancelled";
  title: string; description: string; timingText: string | null; expectedAt: string | null;
  overdue: boolean; managerName: string | null; startedAt: string | null; canTake: boolean;
};

export type OrderPromotion = { campaignId: string; qualifyingSubtotal: number; minPurchase: number; endsAt: string };
export type Order = {
  angiopharmAccess?: boolean;
  promotionParticipation?: OrderPromotion | null;
  hasPendingPrices?: boolean;
  priceType?: string;
  service?: OrderService;
  id: number;
  status: string;
  total: number;
  comment?: string | null;
  /** «pickup» — Заберу в магазине, «delivery» — to deliveryAddress (may be empty); null — old orders */
  deliveryType?: "pickup" | "delivery" | null;
  deliveryAddress?: string | null;
  createdAt: string;
  customerConfirmed?: boolean;
  /** MAXMA promo code used for the order and its discount (₽); total is already after it */
  promoCode?: string | null;
  discount?: number;
  /** MAXMA bonuses spent on the order (₽) and to be accrued when it is done */
  bonusesApplied?: number;
  bonusesCollected?: number;
  items: OrderItem[];
  /** order detail: the customer may still change it (quantities, remove, add) — until it is «Заказ оформлен» (payment) */
  editable?: boolean;
  /** why the customer can't change it now («Заказ собирается…») */
  editBlockedReason?: string | null;
  /** the manager changed the order and waits for «Подтвердить» — until then it can't be «Заказ оформлен» */
  needsConfirm?: boolean;
  removedItems?: RemovedOrderItem[];
};

export type OrdersPage = {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  stats: { totalOrders: number; totalSum: number; topProduct: string | null; topProductQty: number };
  orders: Order[];
};

export type ChatMessage = { automatic?: boolean; id: number; text: string; isFromManager: boolean; createdAt: string };

export const STATUS_LABELS: Record<string, string> = {
  pending: "Заказ получен",
  approved: "Подтверждён",
  assembly: "Сборка",
  consultation: "На проверке",
  payment: "Заказ оформлен",
  no_contact: "Ожидаем связи с вами",
  exported: "Выполнен",
  cancelled: "Отменён",
};

/** Same as the site's STATUS_COLORS (Tailwind *-100 bg, *-800 text, *-200 border). */
export const STATUS_COLORS: Record<string, { fg: string; bg: string; border: string }> = {
  pending: { fg: "#92400e", bg: "#fef3c7", border: "#fde68a" },
  approved: { fg: "#065f46", bg: "#d1fae5", border: "#a7f3d0" },
  assembly: { fg: "#1e40af", bg: "#dbeafe", border: "#bfdbfe" },
  consultation: { fg: "#9a3412", bg: "#ffedd5", border: "#fed7aa" },
  payment: { fg: "#065f46", bg: "#d1fae5", border: "#a7f3d0" },
  no_contact: { fg: "#6b21a8", bg: "#f3e8ff", border: "#e9d5ff" },
  exported: { fg: "#475569", bg: "#f1f5f9", border: "#e2e8f0" },
  cancelled: { fg: "#b91c1c", bg: "#fee2e2", border: "#fecaca" },
};

/** Same as the site's STATUS_ICONS */
export const STATUS_ICONS: Record<string, string> = {
  pending: "⏳",
  approved: "✅",
  assembly: "📦",
  consultation: "💬",
  payment: "✅",
  no_contact: "☎️",
  exported: "🎉",
  cancelled: "❌",
};
