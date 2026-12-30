import type { Campaign } from "./campaign";
/**
 * Client for the site's API (kosmetichka-opt.ru).
 * Login uses the site's own httpOnly cookie `auth_token`: iOS and Android keep
 * cookies for the domain natively, so every request below is authenticated
 * after /api/auth/login — exactly like the website.
 */
import { Platform } from "react-native";
import type {
  CartItem,
  AppNotification, Brand, Category, ChatMessage, Customer, Order, OrdersPage, Product, RoleInfo, Variant,
} from "./types";

// in the phone apps — the site's address; on the website (this app built for the browser) — the same origin
/**
 * A picked photo / file for FormData. Phones: React Native's {uri, name, type}. Browser: FormData can't
 * take that object (it would send the text «[object Object]»), so the file is read into a real File.
 */
export async function formFile(uri: string, name: string, type: string): Promise<Blob> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    return typeof File !== "undefined" ? new File([blob], name, { type: blob.type || type }) : blob;
  }
  return { uri, name, type } as unknown as Blob;
}

/**
 * Orders / one order / its chat: the same GET asked again while it is still loading, or within a second
 * after, gets the same answer — whatever on the page asks again and again, at most one request a second
 * goes to the site (a stuck screen once sent dozens a second and loaded the server).
 */
const calm = new Map<string, { at: number; pending: boolean; promise: Promise<unknown> }>();
/** something changed on the site (live hint): the next reads go to the server, not to a shared answer */
export function forgetReads() {
  calm.clear();
}
/** the site said an order changed: the next reads go to the site */
export function forgetCalm() {
  calm.clear();
}
function calmGet<T>(url: string): Promise<T> {
  const now = Date.now();
  const known = calm.get(url);
  if (known && (known.pending || now - known.at < 1000)) return known.promise as Promise<T>;
  const entry = { at: now, pending: true, promise: request<T>(url) as Promise<unknown> };
  entry.promise.then(
    () => {
      entry.pending = false;
      entry.at = Date.now();
    },
    () => {
      if (calm.get(url) === entry) calm.delete(url);
    }
  );
  calm.set(url, entry);
  if (calm.size > 200) for (const [k, v] of calm) if (!v.pending && now - v.at > 5000) calm.delete(k);
  return entry.promise as Promise<T>;
}

export const BASE_URL = Platform.OS === "web" ? "" : "https://kosmetichka-opt.ru";

export type ChatUpload = { url: string; kind: "img" | "video" | "audio" | "file"; name: string; size: number; mime: string };

export class ApiError extends Error {
  status: number;
  /** machine-readable reason from the server, e.g. «bonuses_unavailable» */
  code?: string;
  productId?: number;
  cardPurchaseOrderId?: number;
  constructor(message: string, status: number, code?: string, productId?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.productId = productId;
  }
}

let onUnauthorized: ((path: string) => void) | null = null;
/** Called when the site answers 401 (the login expired or was ended): src/store/auth.ts signs out. */
export function setOnUnauthorized(f: (path: string) => void) {
  onUnauthorized = f;
}

/** a read the server hasn't answered in this time is dropped: the screen shows the error with «Повторить» */
const READ_TIMEOUT_MS = 15_000;
const TIMEOUT_MESSAGE = "Сервер не ответил за 15 секунд. Проверьте интернет и нажмите «Повторить».";

/**
 * fetch + read the body; GET only gets the timeout — a sent order / message / upload must never be
 * cut off half-way (it may already be saved on the server). The caller's own signal still works.
 */
async function fetchText(url: string, init: RequestInit): Promise<{ res: Response; text: string }> {
  const read = !init.method || init.method === "GET";
  if (!read) {
    const res = await fetch(url, init);
    return { res, text: await res.text() };
  }
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, READ_TIMEOUT_MS);
  const outer = init.signal;
  const onOuter = () => ctl.abort();
  if (outer) {
    if (outer.aborted) ctl.abort();
    else outer.addEventListener("abort", onOuter);
  }
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    return { res, text: await res.text() };
  } catch (e) {
    if (timedOut) throw new ApiError(TIMEOUT_MESSAGE, 0);
    throw e;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuter);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  // anything sent to the site (a message, a confirmation…) → the next reads are fresh
  if (init.method && init.method !== "GET") calm.clear();
  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchText(BASE_URL + path, {
      credentials: "include",
      ...init,
      headers: {
        Accept: "application/json",
        // the site prices a retail customer differently on the website (lib/siteMode.ts there)
        ...(Platform.OS === "web" ? { "X-Kosmetichka-Client": "web" } : {}),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
    }));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("Нет связи с сервером. Проверьте интернет.", 0);
  }
  let data: any = null;
  let validJson = false;
  try {
    data = text ? JSON.parse(text) : null;
    validJson = Boolean(text);
  } catch {
    data = null;
  }
  if (res.ok && res.status !== 204 && !validJson) {
    throw new ApiError("Сервер вернул некорректный ответ. Попробуйте ещё раз.", 502);
  }
  if (res.status === 401) onUnauthorized?.(path);
  if (!res.ok) {
    // only a string can be shown in <Text> — anything else would crash the screen that renders it
    const msg = typeof data?.error === "string" && data.error ? data.error : `Ошибка сервера (${res.status})`;
    const error = new ApiError(msg, res.status, typeof data?.code === "string" ? data.code : undefined, Number.isInteger(data?.productId) ? data.productId : undefined);
    if (Number.isSafeInteger(data?.cardPurchaseOrderId) && data.cardPurchaseOrderId > 0) error.cardPurchaseOrderId = data.cardPurchaseOrderId;
    throw error;
  }
  return data as T;
}

const json = (body: unknown) => JSON.stringify(body);

/** One URL path segment: ids come from routes / deep links, so «../» etc. must never reach the path. */
const seg = (id: number | string) => encodeURIComponent(String(id));

/** Thumbnail widths the server makes (lib/thumb.ts on the site): 160 / 320 / 480 / 800 / 1200. */
export type ThumbWidth = 160 | 320 | 480 | 800 | 1200;

/** `w` → a small WebP copy made by the server instead of the full photo (5–10× fewer bytes). */
export function imageUrl(path?: string | null, w?: ThumbWidth): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith("/")) return BASE_URL + path;
  return `${BASE_URL}/1c/${path}${w ? `?w=${w}` : ""}`;
}

export type CatalogQuery = {
  collection?: "angiopharm";
  page?: number;
  search?: string;
  categoryGuids?: string[];
  brandGuids?: string[];
  sort?: "popularity" | "price_asc" | "price_desc" | "name";
  onlyStock?: boolean;
  quick?: ("new" | "back" | "sale" | "gift" | "promo")[];
  /** price range, ₽ — by the price the customer sees */
  priceMin?: number | null;
  priceMax?: number | null;
  /** product type inside a subcategory: the name contains any of these fragments */
  nameAny?: string[];
};

export type CheckoutCalc = {
  cardOffer?: { canPurchaseCard?: boolean; cardPurchaseOrderId?: number | null; eligible: boolean; threshold: number | null; qualifyingSubtotal: number; cardPrice: number; endsAt?: string | null };
  priceTier?: import("./pricing").PriceType;
  wholesalePromo?: { name:string; percent:number; eligibleSubtotal:number; discount:number } | null;
  subtotal: number;
  promo: { code: string; name: string | null; discount: number } | null;
  promoError?: string;
  bonuses: { canSpend: boolean; balance: number | null; maxToApply: number; applied: number; collected: number } | null;
  total: number;
  loyaltyError?: string;
};

/** Home blocks from the admin panel (GET /api/site/home on the site, lib/cms/home.ts there) */
export type SiteBanner = { id: number; title: string; subtitle: string | null; buttonText: string | null; link: string | null; imageDesktop: string | null; imageMobile: string | null };
export type SiteBlock =
  | { id: string; type: "hero"; banners: SiteBanner[]; intervalSec: number }
  | { id: string; type: "categories"; title: string; categories: { guid: string; name: string }[] | null; limit: number }
  | {
      id: string;
      type: "products";
      title: string;
      limit: number;
      moreText: string;
      moreLink: string;
      query: { quick?: ("new" | "back" | "sale" | "gift" | "promo")[]; sort?: "popularity"; categoryGuid?: string; ids?: number[]; onlyStock?: boolean; arrivals?: "new" | "back" };
    }
  | { id: string; type: "info"; title: string; text: string; imageUrl: string | null; buttonText: string; link: string; tone: "light" | "accent" }
  | { id: string; type: "buttons"; title: string; items: { label: string; link: string }[] };
/** The promotion's look (admin panel → Акция; GET /api/site/promo). Prices and discounts come from 1С as always. */
export type SitePromo = {
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  accent: string;
  strip: { text: string; link: string | null; countdown: boolean } | null;
  banners: SiteBanner[];
  saleFirst: boolean;
};
export type SiteHome = { publishedAt: string | null; blocks: SiteBlock[] | null };

export type CatalogPage = { products: Product[]; total: number; page: number; hasMore: boolean; nameAnyApplied?: boolean };

export type OrderReview = { orderId: number; rating: number; comment: string | null; createdAt: string };
export const api = {
  stories() { return request<{ items: import("./storyTypes").Story[] }>("/api/stories"); },
  orderReview(id: number) { return request<{ review: OrderReview | null }>(`/api/mobile/orders/${id}/review`); },
  sendOrderReview(id: number, rating: number, comment: string) {
    return request<{ review: OrderReview }>(`/api/mobile/orders/${id}/review`, { method: "POST", body: JSON.stringify({ rating, comment }) });
  },
  // ── Catalog ──
  catalog(q: CatalogQuery, signal?: AbortSignal): Promise<CatalogPage> {
    const p = new URLSearchParams();
    p.set("page", String(q.page ?? 1));
    if (q.search) p.set("search", q.search);
    q.categoryGuids?.forEach((g) => p.append("categoryGuid", g));
    q.brandGuids?.forEach((g) => p.append("brandGuid", g));
    if (q.sort) p.set("sort", q.sort);
    if (q.onlyStock) p.set("onlyStock", "true");
    if (q.collection) p.set("collection", q.collection);
    if (q.priceMin != null) p.set("priceMin", String(q.priceMin));
    if (q.priceMax != null) p.set("priceMax", String(q.priceMax));
    q.quick?.forEach((x) => p.append("quick", x));
    q.nameAny?.forEach((x) => p.append("nameAny", x));
    // cards don't show the description — the server leaves it out (≈65% of the page)
    p.set("lite", "1");
    return request(`/api/catalog/products?${p.toString()}`, signal ? { signal } : {});
  },
  /** brands of the products this search / these filters find (the brand filter itself ignored), most first */
  brandFacets(q: CatalogQuery, signal?: AbortSignal): Promise<{ brands: { guid: string; name: string; count: number }[] }> {
    const p = new URLSearchParams();
    p.set("facets", "brand");
    if (q.search) p.set("search", q.search);
    q.categoryGuids?.forEach((g) => p.append("categoryGuid", g));
    if (q.onlyStock) p.set("onlyStock", "true");
    if (q.collection) p.set("collection", q.collection);
    if (q.priceMin != null) p.set("priceMin", String(q.priceMin));
    if (q.priceMax != null) p.set("priceMax", String(q.priceMax));
    q.quick?.forEach((x) => p.append("quick", x));
    q.nameAny?.forEach((x) => p.append("nameAny", x));
    return request(`/api/catalog/products?${p.toString()}`, signal ? { signal } : {});
  },
  /** the cart saved for the account (shared by the site and the apps) */
  cartGet(): Promise<{ items: CartItem[]; comment: string; updatedAt: string | null }> {
    return request("/api/mobile/cart");
  },
  cartPut(items: CartItem[], comment: string): Promise<{ updatedAt: string }> {
    return request("/api/mobile/cart", { method: "PUT", body: JSON.stringify({ items, comment }) });
  },
  favoritesGet(): Promise<{ items: Product[]; updatedAt: string | null }> {
    return request("/api/mobile/favorites");
  },
  favoritesPut(items: Product[]): Promise<{ updatedAt: string }> {
    return request("/api/mobile/favorites", { method: "PUT", body: JSON.stringify({ items }) });
  },
  /** + the quick filters as set in the admin panel (names, order, which are shown) */
  catalogMeta(): Promise<{ viewerScope?: string; categories: Category[]; brands: Brand[]; quick?: { key: "new" | "back" | "sale" | "gift"; label: string; visible: boolean }[]; quickChips?: boolean }> {
    return request("/api/mobile/catalog-meta");
  },
  /** the home page published in the admin panel (admin.kosmetichka-opt.ru); blocks: null — never published */
  /** page: "catalog" — the blocks above the goods of the catalog */
  siteHome(page: "home" | "catalog" = "home"): Promise<SiteHome> {
    return request(page === "home" ? "/api/site/home" : `/api/site/home?page=${page}`);
  },
  sitePromo(): Promise<{ promo: SitePromo | null; campaign?: Campaign }> {
    return request("/api/site/promo");
  },
  /** «О компании»: the pages for the menu and the requisites, as edited in the admin panel */
  sitePages(): Promise<{ menu: { slug: string; title: string; path: string }[]; requisites: { label: string; value: string }[]; contactGroups?: { title: string; rows: { label: string; value: string }[] }[] }> {
    return request("/api/site/pages");
  },
  homeStats(): Promise<{ totalProducts: number; totalBrands: number; totalCategories: number }> {
    return request("/api/mobile/home");
  },
  /** several products as they are now, in one request (the cart); missing ones are no longer sold */
  productsByIds(ids: number[]): Promise<{ products: Product[] }> {
    return request(`/api/catalog/products?lite=1&ids=${ids.map((n) => Math.trunc(n)).join(",")}`);
  },
  /** the home strips: «Новинки» (new — came for the first time) / «Снова в наличии» (back) — the last 10 days, what this customer can buy */
  arrivals(kind: "new" | "back", signal?: AbortSignal): Promise<{ products: Product[] }> {
    return request(`/api/catalog/products?lite=1&arrivals=${kind}`, signal ? { signal } : {});
  },
  /** under a product: «С этим берут» (together) / «Похожие» (similar) — in stock for this customer */
  related(id: number, kind: "together" | "similar"): Promise<{ products: Product[] }> {
    return request(`/api/catalog/products?lite=1&related=${Math.trunc(id)}&kind=${kind}`);
  },
  /** the two questions right after signing up; {} — «Пропустить» */
  signupSurvey(body: { source?: string; orderedBefore?: boolean }): Promise<{ success: boolean }> {
    return request("/api/mobile/profile/survey", { method: "POST", body: JSON.stringify(body) });
  },
  product(id: number | string): Promise<Product> {
    return request(`/api/products/${seg(id)}`, { cache: "no-store" });
  },
  variants(id: number): Promise<{ variants: Variant[] }> {
    return request(`/api/products/${seg(id)}/variants`);
  },

  // ── Auth ──
  login(login: string, password: string) {
    return request<{ success: boolean }>("/api/auth/login", {
      method: "POST",
      body: json({ email: login, password }),
    });
  },
  /** a 7-day link to the order's invoice — `url` the page, `pdf` the PDF (works without the login cookie, can be shared) */
  invoiceLink(orderId: number): Promise<{ url: string; pdf?: string }> {
    return request(`/api/orders/${seg(orderId)}/invoice-link`, { method: "POST" });
  },
  me(): Promise<{ customer: Customer | null }> {
    return request("/api/auth/me");
  },
  logout() {
    return request("/api/auth/logout", { method: "POST" });
  },
  sendSms(phone: string) {
    return request<{ success?: boolean }>("/api/auth/sms/send", { method: "POST", body: json({ phone }) });
  },
  sendRegistrationEmail(email: string, phone: string) {
    return request<{ success: boolean; challengeId: string }>("/api/auth/email/send", { method: "POST", body: json({ email, phone }) });
  },
  register(body: {
    name: string; companyName?: string; address?: string; phone: string; email: string; password: string;
    captchaToken: string; smsCode: string; foreignPhone?: boolean; emailCode?: string; emailChallengeId?: string; priceType: string; source?: "site";
    shopType?: string; shopLink?: string; referralSource?: string; orderedBefore?: boolean; proofCount?: number;
  }) {
    // proofToken: wholesale applicant — 3 days to upload the shop photos / videos (uploadProof)
    return request<{ success: boolean; autoLogin: boolean; message: string; proofToken?: string; proofCustomerId?: number }>("/api/auth/register", {
      method: "POST",
      body: json(body),
    });
  },
  forgotPassword(email: string) {
    return request("/api/auth/forgot-password", { method: "POST", body: json({ email }) });
  },

  // ── Loyalty card (MAXMA, by the customer's phone) ──
  loyalty(): Promise<{
    card: {
      number: string;
      balanceUnavailable?: boolean;
      name: string;
      level: string | null;
      cashback: string | null;
      bonuses: number;
      pendingBonuses: number;
    } | null;
    reason?: string;
  }> {
    return request("/api/mobile/loyalty");
  },
  /** «Добавить карту», step 1: phone or card number → MAXMA texts a code to the card owner */
  loyaltyProduct(): Promise<{ product: Product }> {
    return request("/api/mobile/loyalty/product");
  },

  loyaltyFind(query: string): Promise<{ sent: boolean; phone: string | null }> {
    return request("/api/mobile/loyalty/link", { method: "POST", body: json({ query }) });
  },
  /** step 2: the code from the SMS → the card is linked to this account */
  loyaltyConfirm(code: string): Promise<{ hasCard: boolean; cardLinked: boolean; cardType: "discount" | "bonus" | null; card: { number: string; name: string; level: string | null; cashback: string | null; bonuses: number; pendingBonuses: number } }> {
    return request("/api/mobile/loyalty/link", { method: "POST", body: json({ code }) });
  },
  loyaltyUnlink(): Promise<{ ok: boolean }> {
    return request("/api/mobile/loyalty", { method: "DELETE" });
  },

  // ── Price type: retail ↔ granted wholesale at once, a higher level by request ──
  role(): Promise<RoleInfo> {
    return request("/api/mobile/role");
  },
  /** extra: a retail customer's first wholesale request — where he resells (the photos go first, uploadProof) */
  roleSet(priceType: string, extra?: { shopType: string; shopLink?: string }): Promise<RoleInfo> {
    return request("/api/mobile/role", { method: "POST", body: json({ priceType, ...extra }) });
  },
  roleWithdraw(): Promise<RoleInfo> {
    return request("/api/mobile/role", { method: "DELETE" });
  },

  // ── Notifications («Уведомления», push) ──
  notifications(before?: number): Promise<{ unread: number; items: AppNotification[]; hasMore: boolean }> {
    return request(`/api/mobile/notifications${before ? `?before=${before}` : ""}`);
  },
  notificationsUnread(): Promise<{ unread: number }> {
    return request("/api/mobile/notifications?count=1");
  },
  notificationsRead(ids?: number[]): Promise<{ unread: number }> {
    return request("/api/mobile/notifications/read", { method: "POST", body: json(ids ? { ids } : {}) });
  },
  pushTokenSave(token: string, platform: string): Promise<{ ok: boolean }> {
    return request("/api/mobile/push-token", { method: "POST", body: json({ token, platform }) });
  },
  pushTokenRemove(token: string): Promise<{ ok: boolean }> {
    return request("/api/mobile/push-token", { method: "DELETE", body: json({ token }) });
  },
  /** Website only: browser Web Push (VAPID public key; enabled=false when the server has no keys). */
  webPushKey(): Promise<{ enabled: boolean; publicKey?: string }> {
    return request("/api/web-push/key");
  },
  webPushSubscribe(sub: PushSubscriptionJSON): Promise<{ ok: boolean }> {
    return request("/api/web-push/subscribe", { method: "POST", body: json(sub) });
  },
  webPushUnsubscribe(endpoint: string): Promise<{ ok: boolean }> {
    return request("/api/web-push/unsubscribe", { method: "POST", body: json({ endpoint }) });
  },
  setPushPromo(on: boolean): Promise<{ customer: Customer }> {
    return request("/api/mobile/profile", { method: "PATCH", body: json({ pushPromo: on }) });
  },

  // ── Profile ──
  /** Deletes the account (personal data erased, orders stay without it); the password confirms it. */
  deleteAccount(password: string): Promise<{ success: boolean }> {
    return request("/api/mobile/profile", { method: "DELETE", body: json({ password }) });
  },
  profile(): Promise<{ customer: Customer }> {
    return request("/api/mobile/profile");
  },
  saveProfile(body: Record<string, string>): Promise<{ customer: Customer }> {
    return request("/api/mobile/profile", { method: "PATCH", body: json(body) });
  },

  // ── Orders ──
  createOrder(
    items: { id: number; quantity: number; giftBundleId?: string; giftRole?: "paid" | "gift"; variantId?: number; variantName?: string | null; variantImageUrl?: string | null; cardRegistration?: { fullName: string; birthDate: string; free?: true } }[],
    comment: string,
    extra: { promocode?: string; applyBonuses?: number; pickup?: boolean; address?: string; requestId?: string } = {}
  ) {
    return request<{ success: boolean; orderId: number; loyaltyWarning?: string }>("/api/orders", {
      method: "POST",
      body: json({
        items,
        comment,
        ...(extra.promocode ? { promocode: extra.promocode } : {}),
        ...(extra.applyBonuses ? { applyBonuses: extra.applyBonuses } : {}),
        ...(extra.pickup ? { pickup: true } : {}),
        ...(extra.address ? { address: extra.address } : {}),
        ...(extra.requestId ? { requestId: extra.requestId } : {}),
      }),
    });
  },
  /** Cart total with MAXMA: promo code, bonuses to spend, bonuses to be accrued (nothing is reserved yet). */
  checkoutCalc(body: { items: { id: number; quantity: number; giftBundleId?: string; giftRole?: "paid" | "gift"; variantId?: number; variantName?: string | null; cardRegistration?: { fullName: string; birthDate: string; free?: true } }[]; promocode?: string; applyBonuses?: number }) {
    return request<CheckoutCalc>("/api/checkout/calc", { method: "POST", body: json(body) });
  },
  /** Promo code from MAXMA: the server prices the cart and asks MAXMA for the discount (nothing is reserved yet). */
  promoCheck(code: string, items: { id: number; quantity: number; giftBundleId?: string; giftRole?: "paid" | "gift"; variantId?: number; variantName?: string | null }[]) {
    return request<{ ok: true; code: string; name?: string; subtotal: number; discount: number; total: number }>("/api/promo/check", {
      method: "POST",
      body: json({ code, items }),
    });
  },
  orders(page = 1, status = ""): Promise<OrdersPage> {
    const p = new URLSearchParams();
    p.set("page", String(page));
    if (status) p.set("status", status);
    return calmGet<OrdersPage>(`/api/mobile/orders?${p.toString()}`);
  },
  order(id: number | string): Promise<Order> {
    return calmGet<Order>(`/api/mobile/orders/${seg(id)}`);
  },
  /** customer changes the order: quantities, removed lines, added products (prices are set by the site) */
  editOrder(
    id: number,
    body: {
      items: { id: number; quantity: number }[];
      removeIds: number[];
      newItems: { id: number; quantity: number; variantName?: string | null; variantImageUrl?: string | null }[];
    }
  ) {
    return request<{ order: unknown }>(`/api/orders/${seg(id)}/items`, { method: "PUT", body: json(body) });
  },
  cancelOrder(id: number) {
    return request(`/api/orders/${seg(id)}/cancel`, { method: "POST" });
  },
  confirmOrder(id: number) {
    return request(`/api/orders/${seg(id)}/confirm`, { method: "POST" });
  },
  orderStatus(): Promise<{
    pending: number;
    /** needsConfirm: the manager waits for the customer to check and confirm the order */
    statuses: { id: number; status: string; needsConfirm?: boolean; serviceStarted?: boolean }[];
    managerMessages: { orderId: number; latestAt: string; preview: string }[];
    isApproved?: boolean;
  }> {
    return request("/api/orders/status");
  },
  unreadMessages(orderId: number) {
    return request<{ unread: number }>(`/api/orders/${seg(orderId)}/messages?unread=1`);
  },
  messages(orderId: number): Promise<{ messages: ChatMessage[] }> {
    return calmGet<{ messages: ChatMessage[] }>(`/api/orders/${seg(orderId)}/messages`);
  },
  /** photo / video / file for the manager chat (site endpoint /api/uploads/chat, same cookie login) */
  async uploadChat(file: { uri: string; name: string; mime: string }): Promise<ChatUpload> {
    const form = new FormData();
    form.append("file", await formFile(file.uri, file.name, file.mime), file.name);
    let res: Response;
    try {
      res = await fetch(BASE_URL + "/api/uploads/chat", { method: "POST", body: form, credentials: "include", headers: { Accept: "application/json" } });
    } catch {
      throw new ApiError("Нет связи с сервером. Проверьте интернет.", 0);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok || typeof data?.url !== "string") {
      throw new ApiError(typeof data?.error === "string" && data.error ? data.error : `Не удалось загрузить файл (${res.status})`, res.status);
    }
    return data as ChatUpload;
  },
  proofStatus(token: string | null) {
    return request<{ files: { id: number; uploadId: string | null; kind: string; size: number }[]; expected: number; completed: boolean }>("/api/proofs", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  },
  resumeProofs(customerId: number, login: string, password: string) {
    return request<{ proofToken: string; proofCustomerId: number }>("/api/proofs/resume", {
      method: "POST", body: json({ customerId, login, password }),
    });
  },
  completeProofs(token: string | null, discardFailed = false) {
    return request<{ ok: boolean; count: number }>("/api/proofs/complete", { method: "POST", body: json({ discardFailed }), headers: token ? { Authorization: `Bearer ${token}` } : {} });
  },
  /** Upload IDs allow resuming safely after a timeout or a lost server response. */
  async uploadProof(file: { uri: string; name: string; mime: string; id?: string }, token: string | null, options: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {}): Promise<{ id: number }> {
    const form = new FormData();
    form.append("file", await formFile(file.uri, file.name, file.mime), file.name);
    if (file.id) form.append("uploadId", file.id);
    return await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let done = false;
      const finish = (error?: Error, value?: { id: number }) => { if (done) return; done = true; options.signal?.removeEventListener("abort", abort); if (error) reject(error); else resolve(value!); };
      const abort = () => xhr.abort();
      xhr.open("POST", BASE_URL + "/api/proofs"); xhr.withCredentials = true; xhr.timeout = 90000;
      xhr.setRequestHeader("Accept", "application/json");
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      if (xhr.upload) xhr.upload.onprogress = e => { if (e.lengthComputable) options.onProgress?.(Math.min(99, Math.round(100 * e.loaded / e.total))); };
      xhr.onload = () => {
        let data: { id?: number; error?: string } = {};
        try { data = JSON.parse(xhr.responseText); } catch { /* retry with the same upload ID */ }
        if (xhr.status >= 200 && xhr.status < 300 && typeof data.id === "number") { options.onProgress?.(100); finish(undefined, { id: data.id }); }
        else finish(new ApiError(data.error || `Не удалось загрузить файл (${xhr.status})`, xhr.status));
      };
      xhr.onerror = () => finish(new ApiError("Нет связи с сервером. Файлы сохранены — повторите отправку.", 0));
      xhr.ontimeout = () => finish(new ApiError("Фото или видео отправляется слишком долго. Проверьте интернет и повторите: файл сохранён.", 0));
      xhr.onabort = () => finish(new ApiError("Загрузка приостановлена. Файлы сохранены для повторной отправки.", 0));
      if (options.signal?.aborted) { finish(new ApiError("Загрузка приостановлена", 0)); return; }
      options.signal?.addEventListener("abort", abort, { once: true });
      xhr.send(form);
    });
  },
  sendMessage(orderId: number, text: string) {
    return request(`/api/orders/${seg(orderId)}/messages`, { method: "POST", body: json({ text }) });
  },
  /** «Добавить товар» in the order chat: the site writes a product card the manager adds to the order with one tap */
  requestProduct(orderId: number, line: { productId: number; quantity: number; variantName?: string | null }, requestId?: string) {
    return request(`/api/orders/${seg(orderId)}/messages`, { method: "POST", body: json({ productRequest: line, requestId }) });
  },
  questionProduct(orderId: number, line: { productId: number; question: string; variantName?: string | null }, requestId?: string) {
    return request(`/api/orders/${seg(orderId)}/messages`, { method: "POST", body: json({ productQuestion: line, requestId }) });
  },

  // ── Waiting list ──
  wishlist(): Promise<{ productIds: number[]; missingCount: number; products: (Product & { quantity: number | null; notifiedAt: string | null; notified: boolean; wishlistItemId: number; prices?: { priceType: string; price: number }[] })[] }> {
    return request("/api/wishlist");
  },
  /** Toggles: adds if absent, removes if present. */
  wishlistToggle(productId: number): Promise<{ added: boolean }> {
    return request("/api/wishlist", { method: "POST", body: json({ productId }) });
  },
  wishlistRemove(productId: number) {
    return request(`/api/wishlist?productId=${seg(productId)}`, { method: "DELETE" });
  },
  wishlistSave(productId: number, quantity: number) { return request<{ added: boolean; quantity: number }>("/api/wishlist", { method: "PUT", body: json({ productId, quantity }) }); },
  productWishes() { return request<{ items: ProductWish[] }>("/api/demand"); },
  saveProductWish(body: { name: string; quantity: number; comment?: string; photoName?: string | null }) { return request<{ id: number; notice: string }>("/api/demand", { method: "POST", body: json(body) }); },
  removeProductWish(id: number) { return request(`/api/demand?id=${seg(id)}`, { method: "DELETE" }); },
  restocks() { return request<{ items: RestockArrival[] }>("/api/mobile/restocks"); },
  async uploadDemandPhoto(file: { uri: string; name: string; mime: string }) {
    const form = new FormData();
    form.append("file", await formFile(file.uri, file.name, file.mime), file.name);
    const res = await fetch(BASE_URL + "/api/demand/photo", { method: "POST", body: form, credentials: "include", headers: { Accept: "application/json" } });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.photoName) throw new ApiError(data?.error || "Не удалось загрузить фото", res.status);
    return data as { photoName: string; url: string };
  },
};

export type ProductWish = { id: number; name: string; quantity: number; comment: string | null; photoName: string | null; linkedProductId: number | null; closed: boolean; createdAt: string };
export type RestockArrival = { id: number; name: string; imagePath: string | null; quantity: number | null; notifiedAt: string; expiresAt: string };
