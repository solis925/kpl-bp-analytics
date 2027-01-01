export const API_BASE = (((import.meta as any).env?.VITE_API_BASE as string) || "").trim().replace(/\/+$/, "");

export const apiUrl = (path: string) => API_BASE + path;

export type WarmingState = { active: boolean; elapsedSec: number; attempts: number };

const COLD_START_STATUSES = new Set([502, 503, 504]);
const COLD_START_BUDGET_MS = 75_000;
const RETRY_DELAYS_MS = [1500, 2000, 3000, 4000, 5000];
const WARM_HINT_DELAY_MS = 1200;

let inFlightGets = 0;
let warmActive = false;
let warmSince = 0;
let warmAttempts = 0;
let warmDelayTimer: ReturnType<typeof setTimeout> | null = null;
let warmTickTimer: ReturnType<typeof setInterval> | null = null;
const warmListeners = new Set<(s: WarmingState) => void>();

export function getWarmingState(): WarmingState {
  if (!warmActive || !warmSince) return { active: false, elapsedSec: 0, attempts: 0 };
  return { active: true, elapsedSec: Math.max(0, Math.floor((Date.now() - warmSince) / 1000)), attempts: warmAttempts };
}

function emitWarming() {
  const snap = getWarmingState();
  warmListeners.forEach((fn) => fn(snap));
}

export function subscribeWarming(fn: (s: WarmingState) => void) {
  warmListeners.add(fn);
  fn(getWarmingState());
  return () => { warmListeners.delete(fn); };
}

function startWarming(isRetry: boolean) {
  if (warmDelayTimer) { clearTimeout(warmDelayTimer); warmDelayTimer = null; }
  if (!warmActive) {
    warmActive = true;
    warmSince = Date.now();
  }
  if (isRetry) warmAttempts += 1;
  if (!warmTickTimer) warmTickTimer = setInterval(emitWarming, 1000);
  emitWarming();
}

function stopWarming() {
  if (warmDelayTimer) { clearTimeout(warmDelayTimer); warmDelayTimer = null; }
  if (warmTickTimer) { clearInterval(warmTickTimer); warmTickTimer = null; }
  if (warmActive || warmSince || warmAttempts) {
    warmActive = false;
    warmSince = 0;
    warmAttempts = 0;
    emitWarming();
  }
}

export function isColdStartError(err: any): boolean {
  if (!err || err.name === "AbortError") return false;
  if (COLD_START_STATUSES.has(err.status)) return true;
  return err instanceof TypeError || err.name === "TypeError";
}

const CACHE_TTL_MS = 120_000;
const SESSION_TTL_MS = 300_000;
const CACHE_MAX_ENTRIES = 80;
const SESSION_PREFIX = "kpl_api_v1:";

const PUBLIC_CACHEABLE_PREFIXES = [
  "/api/meta", "/api/seasons", "/api/stages", "/api/overview",
  "/api/heroes", "/api/teams", "/api/matches", "/api/games",
  "/api/bp/", "/api/synergy", "/api/triples", "/api/counter",
  "/api/h2h", "/api/predict/",
];
const PUBLIC_NO_AUTH_PREFIXES = ["/api/health", ...PUBLIC_CACHEABLE_PREFIXES];

const memCache = new Map<string, { ts: number; data: any }>();
const inFlight = new Map<string, Promise<any>>();

function isPublicNoAuth(path: string): boolean {
  return PUBLIC_NO_AUTH_PREFIXES.some((p) => path === p || path.startsWith(p + "?") || path.startsWith(p));
}

function isCacheableGet(path: string): boolean {
  return PUBLIC_CACHEABLE_PREFIXES.some((p) => path === p || path.startsWith(p + "?") || path.startsWith(p));
}

function readSessionCache<T = any>(path: string): T | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(SESSION_PREFIX + path);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number" || Date.now() - parsed.ts > SESSION_TTL_MS) {
      sessionStorage.removeItem(SESSION_PREFIX + path);
      return null;
    }
    return parsed.data as T;
  } catch {
    return null;
  }
}

function writeSessionCache(path: string, data: any) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (
      path !== "/api/overview" &&
      path !== "/api/meta" &&
      path !== "/api/teams" &&
      !path.startsWith("/api/heroes?sort=pick") &&
      !path.startsWith("/api/matches?limit=30&offset=0")
    ) {
      return;
    }
    const serialized = JSON.stringify({ ts: Date.now(), data });
    if (serialized.length <= 160_000) {
      sessionStorage.setItem(SESSION_PREFIX + path, serialized);
    }
  } catch {}
}

function setMemCache(path: string, data: any) {
  if (memCache.size >= CACHE_MAX_ENTRIES && !memCache.has(path)) {
    const firstKey = memCache.keys().next().value;
    if (firstKey !== undefined) memCache.delete(firstKey);
  }
  memCache.set(path, { ts: Date.now(), data });
  writeSessionCache(path, data);
}

export function getCached<T = any>(path: string): T | null {
  const hit = memCache.get(path);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data as T;
  const sess = readSessionCache<T>(path);
  if (sess != null) {
    memCache.set(path, { ts: Date.now(), data: sess });
    return sess;
  }
  return null;
}

export function clearApiCache() {
  memCache.clear();
  inFlight.clear();
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener("abort", onAbort); resolve(v); },
      (e) => { signal.removeEventListener("abort", onAbort); reject(e); },
    );
  });
}

function sleep(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
    const t = setTimeout(() => { cleanup(); resolve(); }, ms);
    const onAbort = () => { clearTimeout(t); cleanup(); reject(new DOMException("Aborted", "AbortError")); };
    const cleanup = () => { if (signal) signal.removeEventListener("abort", onAbort); };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function api(path: string, opts: RequestInit = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const cacheable = isGet && !opts.headers && isCacheableGet(path);

  if (cacheable) {
    const hit = memCache.get(path);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      return hit.data;
    }
    const existing = inFlight.get(path);
    if (existing) {
      return raceWithAbort(existing, opts.signal);
    }
  }

  const runFetch = async (signal?: AbortSignal | null) => {
    const headers: Record<string, string> = { ...(opts.headers as any) };
    if (opts.body !== undefined && !headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }
    const token = isPublicNoAuth(path) ? null : localStorage.getItem("kpl_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const startedAt = Date.now();
    let attempt = 0;
    let tracked = false;
    if (isGet) {
      tracked = true;
      inFlightGets += 1;
      if (inFlightGets === 1 && !warmActive && !warmDelayTimer) {
        warmDelayTimer = setTimeout(() => {
          if (inFlightGets > 0) startWarming(false);
        }, WARM_HINT_DELAY_MS);
      }
    }

    try {
      if (cacheable && typeof window !== "undefined") {
        const pre = (window as any).__kplPrefetch;
        if (pre && pre[path]) {
          const p = pre[path];
          delete pre[path];
          const earlyData = await p;
          if (earlyData != null) {
            setMemCache(path, earlyData);
            return earlyData;
          }
        }
      }
      while (true) {
        try {
          const fetchOpts: RequestInit = { ...opts, headers, signal: signal ?? undefined };
          if (isGet && Object.keys(headers).length === 0) delete fetchOpts.headers;
          const res = await fetch(apiUrl(path), fetchOpts);
          if (!res.ok) {
            let detail = res.statusText || `HTTP ${res.status}`;
            try {
              const j = await res.json();
              detail = j.detail || JSON.stringify(j);
            } catch {}
            const err: any = new Error(detail);
            err.status = res.status;
            if (
              res.status === 401 &&
              token &&
              !path.startsWith("/api/auth/login") &&
              !path.startsWith("/api/auth/register") &&
              !path.startsWith("/api/auth/password")
            ) {
              localStorage.removeItem("kpl_token");
              if (typeof window !== "undefined") window.dispatchEvent(new Event("kpl-auth-expired"));
            }
            throw err;
          }
          const ct = res.headers.get("content-type") || "";
          const data = ct.includes("application/json") ? await res.json() : await res.text();
          if (cacheable) setMemCache(path, data);
          return data;
        } catch (err: any) {
          const canRetry = isGet && isColdStartError(err) && !signal?.aborted;
          const elapsed = Date.now() - startedAt;
          if (!canRetry || elapsed >= COLD_START_BUDGET_MS) {
            if (isGet && isColdStartError(err) && !signal?.aborted) {
              const msgErr: any = new Error("載入逾時，請稍後重試。");
              msgErr.status = err?.status;
              msgErr.isColdStartTimeout = true;
              throw msgErr;
            }
            throw err;
          }
          startWarming(true);
          const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
          attempt += 1;
          await sleep(Math.min(delay, Math.max(200, COLD_START_BUDGET_MS - elapsed)), signal);
        }
      }
    } finally {
      if (tracked) {
        inFlightGets = Math.max(0, inFlightGets - 1);
        if (inFlightGets === 0) stopWarming();
      }
    }
  };

  if (cacheable) {
    const shared = runFetch(null).finally(() => {
      if (inFlight.get(path) === shared) inFlight.delete(path);
    });
    inFlight.set(path, shared);
    return raceWithAbort(shared, opts.signal);
  }
  return runFetch(opts.signal);
}

export const get = (p: string, opts: RequestInit = {}) => api(p, opts);
export const prefetch = (p: string) => { get(p).catch(() => {}); };
export const post = (p: string, body: any, opts: RequestInit = {}) => api(p, { ...opts, method: "POST", body: JSON.stringify(body) });
export const patch = (p: string, body: any, opts: RequestInit = {}) => api(p, { ...opts, method: "PATCH", body: JSON.stringify(body) });
export const del = (p: string, opts: RequestInit = {}) => api(p, { ...opts, method: "DELETE" });

export function fmtPct(v: number | null | undefined, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return (v * 100).toFixed(digits) + "%";
}
export function fmtNum(v: number | null | undefined, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return Number(v).toFixed(digits);
}
export function fmtInt(v: number | null | undefined) {
  if (v === null || v === undefined) return "—";
  return Math.round(Number(v)).toLocaleString();
}
export function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return String(s).slice(0, 10);
}
export function fmtDuration(sec: number | null | undefined) {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
export const sideCN = (s: string) => (s === "B" ? "藍方" : s === "R" ? "紅方" : s || "—");
export const confCN: Record<string, string> = {
  very_low: "極低", low: "低", medium: "中", high: "高",
};
export function confClass(c: string) {
  return c === "high" ? "pill-green" : c === "medium" ? "pill-accent"
    : c === "low" ? "pill-amber" : "pill-mute";
}
export function tierClass(t: string) {
  return `tier tier-${t || "T4"}`;
}
