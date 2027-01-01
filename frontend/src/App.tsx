import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Routes, Route, NavLink, useLocation, useNavigate, Navigate } from "react-router-dom";
import {
  LayoutDashboard, Swords, Shield, Calendar, FlaskConical, BarChart3, Scale,
  ArrowLeftRight, Sparkles, Gamepad2, Layers, BookOpen, MessageSquarePlus,
  LogIn, Settings, Sun, Moon, Search, Menu, Clock,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { get, prefetch, subscribeWarming, type WarmingState } from "./api";
import { HeroIcon, registerHeroMap } from "./HeroIcon";
import { BrandLogo } from "./components/BrandLogo";
import { applyLang, getLang, toSimplified, toTraditional, type Lang } from "./locale";

import Overview from "./pages/Overview";

function waitForEcharts(): Promise<void> {
  if (typeof window === "undefined" || (window as any).echarts) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("kpl-echarts-ready", done);
      resolve();
    };
    const timer = setTimeout(done, 6000);
    window.addEventListener("kpl-echarts-ready", done, { once: true });
    if ((window as any).echarts) done();
  });
}

function lazyWithCharts<T extends React.ComponentType<any>>(loader: () => Promise<{ default: T }>) {
  return lazy(() => Promise.all([loader(), waitForEcharts()]).then(([mod]) => mod));
}

const loadHeroes = () => import("./pages/Heroes");
const loadTeams = () => import("./pages/Teams");
const loadMatches = () => import("./pages/Matches");
const loadResearch = () => import("./pages/ResearchLab");
const loadAnalysis = () => import("./pages/Analysis");
const loadLineupPredict = () => import("./pages/LineupPredict");
const loadSidePredict = () => import("./pages/SidePredict");
const loadAdvisor = () => import("./pages/Advisor");
const loadBattle = () => import("./pages/Battle");
const loadDraft = () => import("./pages/DraftSandbox");

const Heroes = lazy(loadHeroes);
const HeroDetail = lazyWithCharts(() => import("./pages/HeroDetail"));
const Teams = lazy(loadTeams);
const TeamDetail = lazyWithCharts(() => import("./pages/TeamDetail"));
const Matches = lazy(loadMatches);
const GameDetail = lazyWithCharts(() => import("./pages/GameDetail"));
const Analysis = lazyWithCharts(loadAnalysis);
const ResearchLab = lazyWithCharts(loadResearch);
const SidePredict = lazyWithCharts(loadSidePredict);
const LineupPredict = lazyWithCharts(loadLineupPredict);
const Advisor = lazyWithCharts(loadAdvisor);
const Battle = lazyWithCharts(loadBattle);
const DraftSandbox = lazyWithCharts(loadDraft);
const Login = lazy(() => import("./pages/Login"));
const MyRecords = lazyWithCharts(() => import("./pages/MyRecords"));
const Feedback = lazy(() => import("./pages/Feedback"));

const ROUTE_PREFETCH: Record<string, () => void> = {
  "/": () => prefetch("/api/overview"),
  "/heroes": () => { loadHeroes(); prefetch("/api/heroes?sort=pick"); prefetch("/api/meta"); },
  "/teams": () => { loadTeams(); prefetch("/api/teams"); prefetch("/api/meta"); },
  "/matches": () => { loadMatches(); prefetch("/api/matches?limit=30&offset=0"); prefetch("/api/meta"); },
  "/research": () => { loadResearch(); prefetch("/api/meta"); },
  "/analysis": () => { loadAnalysis(); prefetch("/api/meta"); },
  "/lineup-predict": () => { loadLineupPredict(); prefetch("/api/meta"); },
  "/side-predict": () => { loadSidePredict(); prefetch("/api/meta"); },
  "/advisor": () => { loadAdvisor(); prefetch("/api/meta"); },
  "/battle": () => { loadBattle(); prefetch("/api/meta"); },
  "/draft": () => { loadDraft(); prefetch("/api/meta"); },
};

const NAV = [
  { group: "數據", items: [
    { to: "/", icon: LayoutDashboard, label: "總覽儀表板", end: true },
    { to: "/heroes", icon: Swords, label: "英雄榜" },
    { to: "/teams", icon: Shield, label: "戰隊榜" },
    { to: "/matches", icon: Calendar, label: "賽程對局" },
  ]},
  { group: "分析", items: [
    { to: "/research", icon: FlaskConical, label: "深度研究" },
    { to: "/analysis", icon: BarChart3, label: "進階分析" },
    { to: "/lineup-predict", icon: Scale, label: "陣容勝率預測" },
    { to: "/side-predict", icon: ArrowLeftRight, label: "敗方選邊" },
  ]},
  { group: "AI", items: [
    { to: "/advisor", icon: Sparkles, label: "AI 參謀" },
    { to: "/battle", icon: Gamepad2, label: "AI 對戰" },
    { to: "/draft", icon: Layers, label: "模擬 BP 沙盤" },
  ]},
  { group: "我的", items: [
    { to: "/records", icon: BookOpen, label: "我的 BP 記錄" },
    { to: "/feedback", icon: MessageSquarePlus, label: "意見回饋" },
    { to: "/login", icon: LogIn, label: "登入 / 註冊" },
  ]},
];

function ThemeToggle() {
  const [theme, setTheme] = useState(localStorage.getItem("kpl_theme") || "dark");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("kpl_theme", theme);
  }, [theme]);
  return (
    <button className="btn btn-sm btn-ghost" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="切換深淺色" aria-label="切換深淺色">
      {theme === "dark" ? <Sun size={15} strokeWidth={1.75} /> : <Moon size={15} strokeWidth={1.75} />}
    </button>
  );
}

function LangToggle() {
  const [lang, setLang] = useState<Lang>(getLang);
  useEffect(() => {
    applyLang(lang);
  }, [lang]);
  return (
    <button
      data-no-i18n="1"
      className="btn btn-sm btn-ghost"
      onClick={() => setLang(l => (l === "zh-Hant" ? "zh-Hans" : "zh-Hant"))}
      title={lang === "zh-Hant" ? "切換為簡體中文" : "切换为繁体中文"}
      aria-label={lang === "zh-Hant" ? "切換為簡體中文" : "切换为繁体中文"}
      style={{ minWidth: 38, justifyContent: "center", fontWeight: 650 }}
    >
      {lang === "zh-Hant" ? "繁" : "简"}
    </button>
  );
}

function UserBadge() {
  const { user, logout } = useAuth();
  if (!user) {
    return (
      <NavLink
        to="/login"
        className="btn btn-sm btn-primary"
        style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        title="登入或註冊帳號（自動保存人機對戰 BP 記錄）"
      >
        <LogIn size={14} strokeWidth={2} /> 登入<span className="hide-sm"> / 註冊</span>
      </NavLink>
    );
  }
  return (
    <div className="row" style={{ gap: 6, flexWrap: "nowrap", flexShrink: 0 }}>
      <NavLink to="/records" className="row" style={{ gap: 6, color: "inherit", flexWrap: "nowrap", whiteSpace: "nowrap" }}>
        <span className="avatar">{user.nickname.slice(0, 1)}</span>
        <span className="hide-sm" style={{ fontSize: 13, maxWidth: 96, overflow: "hidden", textOverflow: "ellipsis" }}>{user.nickname}</span>
      </NavLink>
      <button className="btn btn-sm btn-ghost" style={{ whiteSpace: "nowrap" }} onClick={logout}>登出</button>
    </div>
  );
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err?.message || "頁面渲染發生未知錯誤" };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ maxWidth: 560, margin: "40px auto", textAlign: "center" }}>
          <h2>頁面載入遇到異常</h2>
          <div className="error-box" style={{ textAlign: "left" }}>{this.state.message}</div>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={() => this.setState({ hasError: false, message: "" })}>
              重試渲染
            </button>
            <a href="#/" className="btn">返回首頁</a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading"><span className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ kind: string; name: string; sub?: string; to: string; heroId?: number }[]>([]);

  useEffect(() => {
    if (!open || items.length > 0) return;
    get("/api/meta").catch(() => null).then((meta) => {
      registerHeroMap(meta?.heroes);
      const list: { kind: string; name: string; sub?: string; to: string; heroId?: number }[] = [];
      (meta?.heroes || []).forEach((h: any) =>
        list.push({ kind: "英雄", name: h.hero_name, sub: h.lane || "", to: `/heroes/${encodeURIComponent(h.hero_name)}`, heroId: h.hero_id }));
      (meta?.teams || []).forEach((t: string) =>
        list.push({ kind: "戰隊", name: t, to: `/teams/${encodeURIComponent(t)}` }));
      setItems(list);
    });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const matches = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return items.slice(0, 12);
    const kws = Array.from(new Set([kw, toSimplified(kw), toTraditional(kw)]));
    return items.filter(it => {
      const nm = it.name.toLowerCase();
      const sb = (it.sub || "").toLowerCase();
      return kws.some(k => nm.includes(k) || sb.includes(k));
    }).slice(0, 15);
  }, [items, q]);

  if (!open) return null;
  const go = (to: string) => { onClose(); nav(to); };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="search-modal" role="dialog" aria-modal="true" aria-label="全站搜尋" onClick={e => e.stopPropagation()}>
        <input autoFocus placeholder="搜尋英雄、戰隊…（Enter 跳轉 / Esc 關閉）"
               value={q} onChange={e => setQ(e.target.value)}
               onKeyDown={e => {
                 if (e.key === "Escape") onClose();
                 if (e.key === "Enter" && matches[0]) go(matches[0].to);
               }}
               style={{ width: "100%", fontSize: 15, padding: "10px 12px" }} />
        <div style={{ maxHeight: 340, overflowY: "auto", marginTop: 10 }}>
          {matches.map((it, i) => (
            <div key={`${it.kind}-${it.name}-${i}`} className="search-row" onClick={() => go(it.to)}>
              <span className={`pill ${it.kind === "英雄" ? "pill-blue" : it.kind === "戰隊" ? "pill-green" : "pill-amber"}`}>
                {it.kind}
              </span>
              {it.kind === "英雄" && <HeroIcon id={it.heroId} name={it.name} size={24} />}
              <b>{it.name}</b>
              {it.sub && <span className="small mute2">{it.sub}</span>}
            </div>
          ))}
          {matches.length === 0 && <div className="empty" style={{ padding: 18 }}>找不到符合「{q}」的結果</div>}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const loc = useLocation();
  const { user } = useAuth();
  const [health, setHealth] = useState<any>(null);
  const [healthRetry, setHealthRetry] = useState(0);
  const [warming, setWarming] = useState<WarmingState>({ active: false, elapsedSec: 0, attempts: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => subscribeWarming(setWarming), []);

  useEffect(() => {
    const ac = new AbortController();
    setHealth(null);
    get("/api/health", { signal: ac.signal })
      .then((h) => { if (!ac.signal.aborted) setHealth(h); })
      .catch((e) => {
        if (!ac.signal.aborted && e?.name !== "AbortError") setHealth({ ok: false });
      });
    return () => ac.abort();
  }, [healthRetry]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(s => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const titles: Record<string, string> = {
    "/": "總覽儀表板", "/heroes": "英雄榜", "/teams": "戰隊榜",
    "/matches": "賽程與對局", "/research": "深度研究實驗室", "/analysis": "進階分析", "/lineup-predict": "陣容勝率預測", "/side-predict": "敗方選邊預測",
    "/advisor": "AI 參謀", "/battle": "AI 對戰", "/draft": "模擬 BP 沙盤",
    "/records": "我的 BP 記錄", "/feedback": "意見回饋", "/login": user ? "我的帳號" : "登入 / 註冊",
  };
  const title = Object.entries(titles).find(([k]) =>
    k === "/" ? loc.pathname === "/" : loc.pathname.startsWith(k))?.[1] || "KPL 數據平台";

  return (
    <div className="app">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar${menuOpen ? " open" : ""}`}>
        <div className="brand">
          <BrandLogo size={46} />
          <div className="brand-copy">
            <div className="brand-text">數據分析平台</div>
            <div className="brand-sub">{health?.games ? `${health.games} 場` : "KPL"} · AI 參謀</div>
          </div>
        </div>
        {NAV.map(g => (
          <div className="nav-group" key={g.group}>
            <div className="nav-group-title">{g.group}</div>
            {g.items.map(it => {
              const label = it.to === "/login" && user ? "我的帳號" : it.label;
              const Icon = it.to === "/login" && user ? Settings : it.icon;
              const targetTo =
                it.to === "/feedback" && loc.pathname !== "/feedback"
                  ? `/feedback?from=${encodeURIComponent(loc.pathname)}`
                  : it.to;
              const onPrefetch = ROUTE_PREFETCH[it.to];
              return (
                <NavLink key={it.to} to={targetTo} end={(it as any).end}
                         onMouseEnter={onPrefetch}
                         onFocus={onPrefetch}
                         className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}>
                  <span className="nav-icon"><Icon size={16} strokeWidth={1.75} /></span>{label}
                </NavLink>
              );
            })}
          </div>
        ))}
        {health && !health.ok && (
          <div className="small row-between" style={{ color: "var(--red)", padding: "10px", gap: 8 }}>
            <span>API 未連線</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setHealthRetry(k => k + 1)}>重試</button>
          </div>
        )}
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-sm btn-ghost mobile-menu-btn" onClick={() => setMenuOpen(o => !o)} title="選單" aria-label="開啟選單">
            <Menu size={16} strokeWidth={1.75} />
          </button>
          <div className="topbar-title">{title}</div>
          <div className="topbar-spacer" />
          <button className="btn btn-sm btn-ghost" style={{ whiteSpace: "nowrap", flexShrink: 0 }} onClick={() => setSearchOpen(true)} title="全站搜尋 (Ctrl+K)" aria-label="全站搜尋">
            <Search size={15} strokeWidth={1.75} /> <span className="small mute2 hide-sm">搜尋 Ctrl+K</span>
          </button>
          {warming.active && (
            <span className="pill pill-amber small" style={{ flexShrink: 0 }} aria-live="polite">
              <Clock size={12} strokeWidth={2} />
              <span className="wakeup-pill-full">載入中…{warming.elapsedSec > 0 ? ` ${warming.elapsedSec}s` : ""}</span>
              <span className="wakeup-pill-short">載入中{warming.elapsedSec > 0 ? ` ${warming.elapsedSec}s` : ""}</span>
            </span>
          )}
          {health?.games && (
            <span className="pill pill-mute small hide-sm" style={{ flexShrink: 0 }}>
              {health.games} 局
            </span>
          )}
          <LangToggle />
          <ThemeToggle />
          <UserBadge />
        </header>
        <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
        <main className="content">
          {warming.active && (
            <div className="wakeup-banner" role="status" aria-live="polite">
              <span className="wakeup-banner-icon"><Clock size={16} strokeWidth={2} /></span>
              <div className="wakeup-banner-text">
                <b>資料載入中</b>
                <span className="muted"> · 首次開啟可能需要稍候片刻，系統會自動連線，無需重新整理。</span>
              </div>
              {warming.elapsedSec > 0 && (
                <span className="wakeup-banner-meta">已等待 {warming.elapsedSec}s</span>
              )}
            </div>
          )}
          <ErrorBoundary>
            <Suspense fallback={<div className="loading"><span className="spinner" /></div>}>
              <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/heroes" element={<Heroes />} />
              <Route path="/heroes/:name" element={<HeroDetail />} />
              <Route path="/teams" element={<Teams />} />
              <Route path="/teams/:name" element={<TeamDetail />} />
              <Route path="/matches" element={<Matches />} />
              <Route path="/matches/:id" element={<GameDetail />} />
              <Route path="/research" element={<ResearchLab />} />
              <Route path="/analysis" element={<Analysis />} />
              <Route path="/lineup-predict" element={<LineupPredict />} />
              <Route path="/side-predict" element={<SidePredict />} />
              <Route path="/advisor" element={<Advisor />} />
              <Route path="/battle" element={<Battle />} />
              <Route path="/draft" element={<DraftSandbox />} />
              <Route path="/feedback" element={<Feedback />} />
              <Route path="/login" element={<Login />} />
              <Route path="/records" element={<RequireAuth><MyRecords /></RequireAuth>} />
              <Route path="*" element={<div className="empty">找不到頁面</div>} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
