export const API_BASE = (((import.meta as any).env?.VITE_API_BASE as string) || "").replace(/\/$/, "");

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
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(opts.headers as any) };
  const token = localStorage.getItem("kpl_token");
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
    while (true) {
      try {
        const res = await fetch(apiUrl(path), { ...opts, headers });
        if (!res.ok) {
          let detail = res.statusText || `HTTP ${res.status}`;
          try {
            const j = await res.json();
            detail = j.detail || JSON.stringify(j);
          } catch {}
          const err: any = new Error(detail);
          err.status = res.status;
          throw err;
        }
        const ct = res.headers.get("content-type") || "";
        return ct.includes("application/json") ? res.json() : res.text();
      } catch (err: any) {
        const canRetry = isGet && isColdStartError(err) && !opts.signal?.aborted;
        const elapsed = Date.now() - startedAt;
        if (!canRetry || elapsed >= COLD_START_BUDGET_MS) {
          if (isGet && isColdStartError(err) && !opts.signal?.aborted) {
            const msgErr: any = new Error("雲端伺服器尚未完成啟動，請稍後重試。");
            msgErr.status = err?.status;
            msgErr.isColdStartTimeout = true;
            throw msgErr;
          }
          throw err;
        }
        startWarming(true);
        const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
        attempt += 1;
        await sleep(Math.min(delay, Math.max(200, COLD_START_BUDGET_MS - elapsed)), opts.signal);
      }
    }
  } finally {
    if (tracked) {
      inFlightGets = Math.max(0, inFlightGets - 1);
      if (inFlightGets === 0) stopWarming();
    }
  }
}

export const get = (p: string, opts: RequestInit = {}) => api(p, opts);
export const post = (p: string, body: any) => api(p, { method: "POST", body: JSON.stringify(body) });
export const patch = (p: string, body: any) => api(p, { method: "PATCH", body: JSON.stringify(body) });
export const del = (p: string) => api(p, { method: "DELETE" });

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
