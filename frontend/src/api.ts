export const API_BASE = (((import.meta as any).env?.VITE_API_BASE as string) || "").replace(/\/$/, "");

export const apiUrl = (path: string) => API_BASE + path;

export async function api(path: string, opts: RequestInit = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(opts.headers as any) };
  const token = localStorage.getItem("kpl_token");
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(apiUrl(path), { ...opts, headers });
  if (!res.ok) {
    let detail = res.statusText;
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
}

export const get = (p: string) => api(p);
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
