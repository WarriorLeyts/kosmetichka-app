/**
 * Client for the site's staff API (kosmetichka-opt.ru).
 * Login: POST /api/admin/login sets the httpOnly cookie `admin_token` (same as the site's /admin and
 * /picker pages); iOS and Android keep cookies for the domain natively, so every request below is
 * authenticated after login.
 */
import { Platform } from "react-native";

/** the app: the site's address; the browser version is served by the site itself → same origin */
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

export const BASE_URL = Platform.OS === "web" ? "" : "https://kosmetichka-opt.ru";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(f: () => void) {
  onUnauthorized = f;
}

/** when the app last changed something on the site: lists opened before that reload on return */
let lastWrite = 0;
export function lastWriteAt() {
  return lastWrite;
}

/** a read the server hasn't answered in this time is dropped: the screen shows the error with «Повторить» */
const READ_TIMEOUT_MS = 15_000;
const TIMEOUT_MESSAGE = "Не удалось загрузить данные за 15 секунд. Проверьте связь и нажмите «Повторить».";

/**
 * fetch + read the body; GET only gets the timeout — a sent order / message / upload must never be
 * cut off half-way (it may already be saved on the server). The caller's own signal still works.
 */
async function fetchText(url: string, init: RequestInit, timeout = READ_TIMEOUT_MS): Promise<{ res: Response; text: string }> {
  const read = !init.method || init.method === "GET";
  if (!read) {
    const res = await fetch(url, init);
    return { res, text: await res.text() };
  }
  const ctl = new AbortController();
  let expire!: (error: Error) => void;
  const deadline = new Promise<never>((_, reject) => { expire = reject; });
  const timer = setTimeout(() => {
    expire(new ApiError(TIMEOUT_MESSAGE, 0));
    ctl.abort();
  }, timeout);
  const outer = init.signal;
  const onOuter = () => ctl.abort();
  if (outer) {
    if (outer.aborted) ctl.abort();
    else outer.addEventListener("abort", onOuter);
  }
  try {
    // Some WebKit requests stay pending even after abort, including body reads.
    const response = fetch(url, { ...init, signal: ctl.signal }).then(async res => ({ res, text: await res.text() }));
    return await Promise.race([response, deadline]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuter);
  }
}

export async function request<T>(path: string, init: RequestInit = {}, timeout = READ_TIMEOUT_MS): Promise<T> {
  // a change on the server → reads after it never reuse one started before it
  if (init.method && init.method !== "GET") inFlight.clear();
  let res: Response;
  let text: string;
  try {
    ({ res, text } = await fetchText(BASE_URL + path, {
      credentials: "include",
      ...init,
      headers: {
        Accept: "application/json",
        "X-Kosmetichka-Client": "team",
        ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
    }, timeout));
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
  // session ended (the login token lives 7 days) → back to the sign-in screen
  if (res.status === 401 && !path.startsWith("/api/admin/login")) onUnauthorized?.();
  if (!res.ok) throw new ApiError(data?.error || `Ошибка сервера (${res.status})`, res.status);
  if (init.method && init.method !== "GET") lastWrite = Date.now();
  return data as T;
}

/** non-JSON answers (e.g. the 1C XML export) with the same 401 handling as request() */
export async function requestText(path: string, init: RequestInit = {}): Promise<string> {
  let res: Response;
  try {
    res = await fetch(BASE_URL + path, { credentials: "include", ...init });
  } catch {
    throw new ApiError("Нет связи с сервером. Проверьте интернет.", 0);
  }
  const text = await res.text();
  if (res.status === 401) onUnauthorized?.();
  if (!res.ok) {
    let msg = `Ошибка сервера (${res.status})`;
    try {
      msg = JSON.parse(text)?.error || msg;
    } catch {}
    throw new ApiError(msg, res.status);
  }
  return text;
}

export const json = (body: unknown) => JSON.stringify(body);
/** the same read asked for again while it is still on its way (several screens / effects at once) → one request */
const inFlight = new Map<string, Promise<unknown>>();
/** something changed on the site (live hint): reads from now on must not reuse one started before it */
export function forgetReads() {
  inFlight.clear();
}
export const get = <T,>(path: string): Promise<T> => {
  const known = inFlight.get(path);
  if (known) return known as Promise<T>;
  // Retry interrupted first-screen GETs once within the same 15s budget.
  const quickRead = /^\/api\/team\/(me|dashboard|arrivals|orders|customers|picker\/orders)(\?|$)/.test(path);
  const started = Date.now();
  const p: Promise<T> = request<T>(path, {}, quickRead ? 8000 : READ_TIMEOUT_MS).catch((err) => {
    const remaining = READ_TIMEOUT_MS - (Date.now() - started);
    if (!quickRead || inFlight.get(path) !== p || remaining < 1000 ||
        !(err instanceof ApiError) || ![0, 502, 503, 504].includes(err.status)) throw err;
    return request<T>(path, { cache: "no-store" }, remaining);
  }).finally(() => {
    if (inFlight.get(path) === p) inFlight.delete(path);
  });
  inFlight.set(path, p);
  return p;
};
export const post = <T,>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: body === undefined ? undefined : json(body) });
export const put = <T,>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body: json(body) });
export const patch = <T,>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: json(body) });
export const del = <T,>(path: string) => request<T>(path, { method: "DELETE" });

/** absolute URL for site paths and 1C product images */
/** `w` → a small WebP copy made by the server (160 / 320 / 480 / 800 / 1200) instead of the full photo. */
export function imageUrl(path?: string | null, w?: 160 | 320 | 480 | 800 | 1200): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith("/")) return BASE_URL + path;
  return `${BASE_URL}/api/1c/${path}${w ? `?w=${w}` : ""}`;
}

/**
 * Chat attachments (photo / video / file) come from message text that customers write, so only our own
 * upload paths are opened or loaded: /api/uploads/chat/<name> (and the older /uploads/chat/<name>)
 * on kosmetichka-opt.ru. Anything else → null.
 */
export function chatFileUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  let path = url.trim();
  if (path.startsWith(BASE_URL + "/")) path = path.slice(BASE_URL.length);
  if (!/^\/(api\/)?uploads\/chat\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(path) || path.includes("..")) return null;
  return BASE_URL + path;
}

/** https only (no cleartext http, no custom schemes) for anything opened in the in-app browser */
export function safeOpenUrl(path?: string | null): string | null {
  let u = imageUrl(path);
  // the admin site: our own paths are relative ("/api/1c/…") — the page's https origin in front
  if (u && u.startsWith("/") && !u.startsWith("//") && Platform.OS === "web" && typeof location !== "undefined") u = location.origin + u;
  return u && u.startsWith("https://") ? u : null;
}

export type ChatUpload = { url: string; kind: "img" | "video" | "audio" | "file"; name: string; size: number; mime: string };

/** photo / video / file for chats (site endpoint /api/uploads/chat accepts staff cookies) */
export async function uploadChat(file: { uri: string; name: string; mime: string }): Promise<ChatUpload> {
  const form = new FormData();
  form.append("file", await formFile(file.uri, file.name, file.mime), file.name);
  // until the site's attachments update is live the server answers only { url } (photos)
  const data = await request<Partial<ChatUpload> & { url: string }>("/api/uploads/chat", { method: "POST", body: form });
  return { url: data.url, kind: data.kind ?? "img", name: data.name ?? file.name, size: data.size ?? 0, mime: data.mime ?? file.mime };
}
