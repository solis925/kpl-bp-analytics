import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, post, get } from "./api";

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

  const refresh = useCallback(async () => {
    const token = localStorage.getItem("kpl_token");
    if (!token) { setUser(null); setLoading(false); return; }
    try {
      setUser(await get("/api/auth/me"));
    } catch (e: any) {
      if (e?.status === 401 || e?.status === 403) {
        localStorage.removeItem("kpl_token");
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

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
