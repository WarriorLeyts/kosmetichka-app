import { create } from "zustand";
import { persist } from "zustand/middleware";
import { persistStorage } from "./storage";
import { get, post, setOnUnauthorized } from "../api";
import { useBadges } from "./badges";
import { stopWebPush } from "../webPush";
import { unregisterPhonePush } from "../phonePush";

// no «Сборщик» role any more (owner: there are no pickers) — admins and managers assemble
export type Role = "admin" | "manager";
/** oneCGroup — a manager's customers: a 1С group, or «Розничные клиенты» (every retail customer) */
export type Staff = { id: number; name: string | null; login: string; role: Role; roleLabel?: string; oneCGroup?: string | null };
type Me = { id: number; name: string; login: string; role: string; roleLabel: string; tokenRole: Role; oneCGroup?: string | null };
const ROLES: readonly Role[] = ["admin", "manager"];
// rights follow the role in the login token (tokenRole); anything unknown is not a staff session
const toStaff = (m: Me): Staff | null =>
  m && ROLES.includes(m.tokenRole) ? { id: m.id, name: m.name, login: m.login, role: m.tokenRole, roleLabel: m.roleLabel, oneCGroup: m.oneCGroup ?? null } : null;

type AuthState = {
  user: Staff | null;
  loading: boolean;
  login: (login: string, password: string) => Promise<string | void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

/** the session cookie lives in the system cookie store; the server deletes it on /api/team/logout */
let dropping: Promise<unknown> = Promise.resolve();
const dropServerSession = () => {
  dropping = post("/api/team/logout").catch(() => {});
  return dropping;
};

/** everything kept in memory for the signed-in account */
function clearAccountState() {
  useBadges.setState({ counts: {} });
}

/** waits until the cached profile is read from storage (AsyncStorage is async) */
function hydrated(): Promise<void> {
  if (useAuth.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = useAuth.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
  });
}

/** staff session: the cookie lives in the system cookie store, the profile is cached for a fast start */
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      loading: true,
      login: async (login, password) => {
        clearAccountState();
        // a sign-out still in flight must not delete the new session cookie after this login
        await dropping;
        const result = await post<{ success: boolean; role: Role | "concept"; storeKey?: string }>("/api/admin/login", { login: login.trim(), password });
        if (result.role === "concept" && result.storeKey) return result.storeKey;
        const me = toStaff(await get<Me>("/api/team/me"));
        if (!me) {
          await dropServerSession();
          throw new Error("Эта учётная запись не может войти в приложение");
        }
        set({ user: me });
      },
      logout: async () => {
        // sign out locally right away (works offline too); the cookie is dropped on the server
        set({ user: null });
        clearAccountState();
        // this browser stops getting the account's notifications (web only)
        void stopWebPush();
        // …and this phone (Android app) — before the session ends, or the site refuses the request
        await Promise.race([unregisterPhonePush(), new Promise((r) => setTimeout(r, 3000))]);
        await dropServerSession();
      },
      refresh: async () => {
        await hydrated();
        if (!useAuth.getState().user) {
          // signed out (maybe offline): never resume a session from a leftover cookie
          dropServerSession();
          set({ loading: false });
          return;
        }
        try {
          const me = toStaff(await get<Me>("/api/team/me"));
          if (!useAuth.getState().user) return; // signed out meanwhile
          set({ user: me, loading: false });
          if (!me) dropServerSession();
        } catch (e) {
          // 401 = session ended; network errors keep the cached profile
          if ((e as { status?: number }).status === 401) set({ user: null });
          set({ loading: false });
        }
      },
    }),
    { name: "team-auth", storage: persistStorage, partialize: (s) => ({ user: s.user }) }
  )
);

export const ROLE_LABEL: Record<Role, string> = { admin: "Администратор", manager: "Менеджер" };

// any 401 during work signs the user out; the tabs layout then shows the login screen
setOnUnauthorized(() => {
  if (useAuth.getState().user) {
    useAuth.setState({ user: null });
    clearAccountState();
    void stopWebPush();
    // /api/team/me answers 401 for a deleted account while the cookie still works elsewhere
    dropServerSession();
  }
});
