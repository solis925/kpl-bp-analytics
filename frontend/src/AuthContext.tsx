import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { post, get } from "./api";

export type User = { id: number; username: string; nickname: string; created_at?: string };

type AuthCtx = {
  user: User | null;
  loading: boolean;
  login: (u: string, p: string) => Promise<void>;
  register: (u: string, p: string, nick: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshSeq = useRef(0);
  const refreshAbort = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    refreshAbort.current?.abort();
    const seq = ++refreshSeq.current;
    const token = localStorage.getItem("kpl_token");
    if (!token) { setUser(null); setLoading(false); return; }
    const ac = new AbortController();
    refreshAbort.current = ac;
    try {
      const me = await get("/api/auth/me", { signal: ac.signal });
      if (seq === refreshSeq.current && !ac.signal.aborted) setUser(me);
    } catch (e: any) {
      if (ac.signal.aborted || e?.name === "AbortError") return;
      if (e?.status === 401 || e?.status === 403) {
        localStorage.removeItem("kpl_token");
        if (seq === refreshSeq.current) setUser(null);
      }
    } finally {
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onExpired = () => {
      refreshSeq.current += 1;
      setUser(null);
      setLoading(false);
    };
    window.addEventListener("kpl-auth-expired", onExpired);
    return () => {
      refreshAbort.current?.abort();
      window.removeEventListener("kpl-auth-expired", onExpired);
    };
  }, [refresh]);

  const login = async (username: string, password: string) => {
    const r = await post("/api/auth/login", { username, password });
    localStorage.setItem("kpl_token", r.token);
    setUser(r.user);
  };
  const register = async (username: string, password: string, nickname: string) => {
    const r = await post("/api/auth/register", { username, password, nickname });
    localStorage.setItem("kpl_token", r.token);
    setUser(r.user);
  };
  const logout = () => {
    localStorage.removeItem("kpl_token");
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
