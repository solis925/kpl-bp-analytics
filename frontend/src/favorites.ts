/** 本地收藏（最愛戰隊 / 最愛英雄），存入 localStorage 並同步全站元件。 */

const KEY_TEAMS = "kpl_fav_teams";
const KEY_HEROES = "kpl_fav_heroes";
const EVT = "kpl-fav-change";

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new Event(EVT));
  } catch {}
}

export const getFavTeams = () => readList(KEY_TEAMS);
export const getFavHeroes = () => readList(KEY_HEROES);

export function toggleFavTeam(name: string): boolean {
  const cur = readList(KEY_TEAMS);
  const exists = cur.includes(name);
  const next = exists ? cur.filter(x => x !== name) : [name, ...cur].slice(0, 12);
  writeList(KEY_TEAMS, next);
  return !exists;
}

export function toggleFavHero(name: string): boolean {
  const cur = readList(KEY_HEROES);
  const exists = cur.includes(name);
  const next = exists ? cur.filter(x => x !== name) : [name, ...cur].slice(0, 20);
  writeList(KEY_HEROES, next);
  return !exists;
}

export function onFavChange(cb: () => void): () => void {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
}

/** 通用 CSV 下載（含 UTF-8 BOM，Excel 開啟不亂碼）。 */
export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: any) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(",")].concat(rows.map(r => r.map(esc).join(",")));
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
