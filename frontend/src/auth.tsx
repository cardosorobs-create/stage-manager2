import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { storage } from "@/src/utils/storage";
import { api, setToken, setUnauthorizedHandler, TOKEN_KEY } from "@/src/api";

WebBrowser.maybeCompleteAuthSession();

export type User = { id: string; email: string; name: string; role: "admin" | "manager" | "collaborator"; company_id: string; picture?: string; pending?: boolean };
type Company = { id: string; name: string };
type Ctx = {
  user: User | null;
  company: Company | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (p: { email: string; password: string; name: string; company_name?: string }) => Promise<void>;
  googleLogin: () => Promise<void>;
  logout: () => Promise<void>;
  canEdit: boolean;
};

const AuthContext = createContext<Ctx>({} as Ctx);
export const useAuth = () => useContext(AuthContext);

const extractSession = (url?: string | null) => url?.match(/[?#&]session_id=([^&#]+)/)?.[1] ?? null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const sent = useRef(new Set<string>());

  const apply = useCallback(async (r: { token: string; user: User; company: Company }) => {
    await storage.secureSet(TOKEN_KEY, r.token);
    setToken(r.token);
    setUser(r.user);
    setCompany(r.company);
  }, []);

  const exchange = useCallback(
    async (sid: string) => {
      if (sent.current.has(sid)) return;
      sent.current.add(sid);
      try {
        await apply(await api("/auth/session", "POST", { session_id: sid }));
        if (Platform.OS === "web") window.history.replaceState(window.history.state, "", window.location.pathname);
      } catch {}
    },
    [apply],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setCompany(null);
    });
    (async () => {
      const sid = Platform.OS === "web" ? extractSession(window.location.href) : extractSession(await Linking.getInitialURL());
      if (sid) {
        await exchange(sid);
        setLoading(false);
        return;
      }
      const t = await storage.secureGet(TOKEN_KEY, null);
      if (t) {
        setToken(t as string);
        try {
          const me = await api("/auth/me");
          setUser(me.user);
          setCompany(me.company);
        } catch {}
      }
      setLoading(false);
    })();
    if (Platform.OS === "web") return;
    const sub = Linking.addEventListener("url", ({ url }) => {
      const sid = extractSession(url);
      if (sid) exchange(sid);
    });
    return () => sub.remove();
  }, [exchange]);

  const value: Ctx = {
    user,
    company,
    loading,
    canEdit: user?.role === "admin" || user?.role === "manager",
    login: async (email, password) => apply(await api("/auth/login", "POST", { email, password })),
    register: async (p) => apply(await api("/auth/register", "POST", p)),
    googleLogin: async () => {
      const redirect = Platform.OS === "web" ? window.location.origin + "/" : Linking.createURL("");
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
      if (Platform.OS === "web") {
        window.location.href = authUrl;
        return;
      }
      const res = await WebBrowser.openAuthSessionAsync(authUrl, redirect);
      const sid = res.type === "success" ? extractSession(res.url) : null;
      if (sid) await exchange(sid);
    },
    logout: async () => {
      await storage.secureRemove(TOKEN_KEY);
      setToken(null);
      setUser(null);
      setCompany(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
