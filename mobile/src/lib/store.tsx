import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import snapshot from "../data/emergency.json";
import { api, ApiError, type Schemas } from "./api";
import { getToken, setToken } from "./session";

export async function readKept<T>(key: string, otherwise: T): Promise<T> {
  try { const raw = await AsyncStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : otherwise; } catch { return otherwise; }
}
export const keep = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

type User = Schemas["Me"];
interface App {
  user: User | null; ready: boolean; signIn: (name: string, password: string, create?: boolean) => Promise<void>; signOut: () => Promise<void>; forget: () => Promise<void>;
  saved: { id: string; title: string }[]; toggleSaved: (s: { id: string; title: string }) => void;
}
const Ctx = createContext<App | null>(null);
export const useApp = () => useContext(Ctx)!;

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<App["saved"]>([]);
  useEffect(() => {
    readKept<App["saved"]>("saved", []).then(setSaved);
    (async () => {
      if (!(await getToken())) return;
      try {
        const { user: me } = await api.get("/api/v1/auth/session/");
        setUser(me); if (me) keep("user", me); else await setToken(null);
      } catch (e) {
        // No internet: still the same person. Refused: the token no longer works.
        if (e instanceof ApiError && e.status === 401) { await setToken(null); setUser(null); } else setUser(await readKept<User | null>("user", null));
      }
    })().finally(() => setReady(true));
  }, []);
  const forget = useCallback(async () => { await setToken(null); setUser(null); await AsyncStorage.multiRemove(["user", "alerts"]).catch(() => {}); }, []);
  const value = useMemo<App>(() => ({
    user, ready, saved, forget,
    signIn: async (username, password, create) => {
      if (create) await api.post("/api/v1/auth/register/", { body: { username, password } });
      const { token, user: me } = await api.post("/api/v1/auth/token/", { body: { username, password } });
      await setToken(token); setUser(me); keep("user", me);
    },
    signOut: async () => {
      const kept = await readKept<{ token: string } | null>("alerts", null);
      if (kept) await api.post("/api/v1/alerts/manage/", { body: { token: kept.token, action: "stop" } }).catch(() => {});
      await api.post("/api/v1/auth/logout/", {}).catch(() => {});
      await forget();
    },
    toggleSaved: (s) => setSaved((old) => { const next = old.some((x) => x.id === s.id) ? old.filter((x) => x.id !== s.id) : [{ id: s.id, title: s.title }, ...old].slice(0, 100); keep("saved", next); return next; }),
  }), [user, ready, saved, forget]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Ships inside the app, so it opens with no internet even on the first day. A newer copy replaces it when there is one. */
export type Emergency = Schemas["Emergency"];
let newest = snapshot as unknown as Emergency;
export function useEmergency() {
  const [data, setData] = useState(newest);
  useEffect(() => {
    let here = true;
    const use = (d: Emergency) => { if (d.steps?.length && d.choices?.length) { newest = d; if (here) setData(d); } };
    readKept<{ made: string; data: Emergency } | null>("emergency", null).then((k) => { if (k && k.made === JSON.stringify(snapshot).length.toString()) use(k.data); })
      .then(() => api.get("/api/v1/emergency/")).then((d) => { use(d); keep("emergency", { made: JSON.stringify(snapshot).length.toString(), data: d }); }).catch(() => { /* the copy we have is enough */ });
    return () => { here = false; };
  }, []);
  return data;
}

/** Load once, again on demand. Says plainly when it failed. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: unknown; busy: boolean }>({ busy: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try { const data = await load(); setState({ data, busy: false }); } catch (error) { setState((s) => ({ data: s.data, error, busy: false })); }
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, again: run, set: (data: T) => setState({ data, busy: false }) };
}
