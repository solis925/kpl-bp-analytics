/** 雙軌 BP 背景音樂引擎：5 首精選真人配樂（CC-BY 4.0）＋ IndexedDB 本機 KPL 曲庫永久保存，支援音量調整與語音自動避讓。 */

export type BgmGroupId =
  | "builtin"
  | "s27_spring"
  | "s26_finals"
  | "s26_challenger"
  | "s26_summer"
  | "s26_spring"
  | "peak_duel";

export interface BgmGroupDef {
  id: BgmGroupId;
  label: string;
  isBuiltin?: boolean;
  isPeak?: boolean;
}

export const BGM_GROUPS: BgmGroupDef[] = [
  { id: "builtin", label: "精選原聲", isBuiltin: true },
  { id: "s27_spring", label: "2027 春季賽" },
  { id: "s26_finals", label: "2026 年度總決賽" },
  { id: "s26_challenger", label: "2026 挑戰者盃" },
  { id: "s26_summer", label: "2026 夏季賽" },
  { id: "s26_spring", label: "2026 春季賽" },
  { id: "peak_duel", label: "巔峰對決專屬", isPeak: true },
];

export interface BgmTrack {
  id: string;
  title: string;
  tag: string;
  subtitle: string;
  group: BgmGroupId;
  src?: string;
  isCustom?: boolean;
}

export const BUILTIN_BGM_TRACKS: BgmTrack[] = [
  { id: "shenyang", title: "盛京戰鼓", tag: "國風戰鼓", subtitle: "Shenyang · 二胡琵琶重鼓", group: "builtin", src: "bgm/shenyang.mp3" },
  { id: "volatile_reaction", title: "高壓倒數", tag: "BP 倒數", subtitle: "Volatile Reaction · 緊湊交響電音", group: "builtin", src: "bgm/volatile_reaction.mp3" },
  { id: "clash_defiant", title: "史詩對決", tag: "史詩總決賽", subtitle: "Clash Defiant · 宏大管弦重擊", group: "builtin", src: "bgm/clash_defiant.mp3" },
  { id: "exotic_battle", title: "巔峰死鬥", tag: "巔峰對決", subtitle: "Exotic Battle · 低音銅管戰鼓", group: "builtin", src: "bgm/exotic_battle.mp3" },
  { id: "asian_drums", title: "東方戰鼓", tag: "純鼓節奏", subtitle: "Asian Drums · 俐落戰鼓不搶語音", group: "builtin", src: "bgm/asian_drums.mp3" },
];

const DEFAULT_ID = "shenyang";
const LS_TRACK = "kpl_bgm_track_id";
const LS_VOL = "kpl_bgm_vol";
const LS_AUTO_PEAK = "kpl_bgm_auto_peak";
const IDB_NAME = "kpl_bp_bgm_db";
const IDB_STORE = "tracks";
const DUCK_RATIO = 0.26;
const MAX_BGM_BYTES = 25 * 1024 * 1024; // 單檔 25MB 上限，防瀏覽器配額爆滿

interface CustomRec { id: string; title: string; group?: BgmGroupId; blob: Blob; addedAt: number; }
interface BgmSnapshot {
  playing: boolean;
  trackId: string;
  volume: number;
  customTracks: BgmTrack[];
  autoPeak: boolean;
  peakAutoNotice: boolean;
  error: string | null;
}

const baseUrl = (): string => {
  const b = (import.meta as any).env?.BASE_URL || "/";
  return b.endsWith("/") ? b : `${b}/`;
};

const safeGetLS = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSetLS = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch {} };

let playing = false;
let selectedId = safeGetLS(LS_TRACK) || DEFAULT_ID;
let baseVol = Math.max(0.05, Math.min(1, Number(safeGetLS(LS_VOL)) || 0.45));
let autoPeak = safeGetLS(LS_AUTO_PEAK) !== "0";
let peakAutoNotice = false;
let peakAutoSwitchedKey: string | null = null;
let prevTrackBeforePeak: string | null = null;
let manualOverrideKey: string | null = null;
let lastGameKey = "";
let lastIsPeak = false;
let isDucked = false;
let lastErr: string | null = null;
let audioEl: HTMLAudioElement | null = null;
let currentSrc = "";
let duckTimer: number | null = null;
let fadeRaf: number | null = null;
let customTracks: BgmTrack[] = [];
const customUrls = new Map<string, string>();
const memBlobs = new Map<string, Blob>();
const listeners = new Set<(s: BgmSnapshot) => void>();

function emit(): void {
  const snap = getBgmSnapshot();
  listeners.forEach(fn => { try { fn(snap); } catch {} });
}

export function getBgmSnapshot(): BgmSnapshot {
  return {
    playing, trackId: selectedId, volume: baseVol,
    customTracks: [...customTracks], autoPeak, peakAutoNotice, error: lastErr,
  };
}

export function subscribeBgm(fn: (s: BgmSnapshot) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function findBgmTrack(id: string): BgmTrack {
  return BUILTIN_BGM_TRACKS.find(t => t.id === id)
    || customTracks.find(t => t.id === id)
    || BUILTIN_BGM_TRACKS[0];
}

function resolveSrc(track: BgmTrack): string {
  if (track.isCustom) return customUrls.get(track.id) || "";
  return `${baseUrl()}${track.src || "bgm/shenyang.mp3"}`;
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

function registerCustomRec(rec: CustomRec): BgmTrack {
  const prev = customUrls.get(rec.id);
  if (prev) try { URL.revokeObjectURL(prev); } catch {}
  customUrls.set(rec.id, URL.createObjectURL(rec.blob));
  const grp: BgmGroupId = rec.group && BGM_GROUPS.some(g => g.id === rec.group && !g.isBuiltin) ? rec.group : "s27_spring";
  const grpLabel = BGM_GROUPS.find(g => g.id === grp)?.label || "2027 春季賽";
  return { id: rec.id, title: rec.title, tag: grpLabel, subtitle: "永久保存於瀏覽器", group: grp, isCustom: true };
}

export async function loadCustomTracks(): Promise<BgmTrack[]> {
  const db = await openIdb();
  if (!db) return [...customTracks];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const recs: CustomRec[] = (req.result || []).sort((a: CustomRec, b: CustomRec) => a.addedAt - b.addedAt);
        const keepIds = new Set(recs.map(r => r.id));
        // 清理已不存在於 IndexedDB 且不在記憶體暫存的孤兒 objectURL
        Array.from(customUrls.keys()).forEach(id => {
          if (!keepIds.has(id) && !memBlobs.has(id)) {
            const old = customUrls.get(id);
            if (old) { try { URL.revokeObjectURL(old); } catch {} }
            customUrls.delete(id);
          }
        });
        const idbTracks = recs.map(registerCustomRec);
        const memOnlyTracks = customTracks.filter(t => memBlobs.has(t.id) && !keepIds.has(t.id));
        customTracks = [...idbTracks, ...memOnlyTracks];
        if (!BUILTIN_BGM_TRACKS.some(t => t.id === selectedId) && !customTracks.some(t => t.id === selectedId)) {
          selectedId = DEFAULT_ID;
          safeSetLS(LS_TRACK, selectedId);
        }
        db.close();
        emit();
        resolve([...customTracks]);
      };
      req.onerror = () => { db.close(); resolve([...customTracks]); };
    } catch { db.close(); resolve([...customTracks]); }
  });
}

export async function addCustomBgmFiles(files: FileList | File[], group: BgmGroupId = "s27_spring"): Promise<BgmTrack[]> {
  const raw = Array.from(files);
  const validType = raw.filter(f => f.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name));
  if (!validType.length) {
    lastErr = "僅支援 MP3 / WAV / OGG / M4A / FLAC / AAC 音檔";
    emit();
    return [];
  }
  const list = validType.filter(f => f.size > 0 && f.size <= MAX_BGM_BYTES);
  const skippedBig = validType.length - list.length;
  if (!list.length) {
    lastErr = "檔案過大或為空（單檔上限 25MB）";
    emit();
    return [];
  }
  const safeGroup: BgmGroupId = group === "builtin" ? "s27_spring" : group;
  const db = await openIdb();
  const added: BgmTrack[] = [];
  let persistWarn: string | null = db ? null : "目前為私密模式或儲存不可用，曲目僅於本次工作階段播放";
  for (let i = 0; i < list.length; i += 1) {
    const f = list[i];
    const id = `c_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
    const title = f.name.replace(/\.[^.]+$/, "").trim().slice(0, 22) || "自訂配樂";
    const rec: CustomRec = { id, title, group: safeGroup, blob: f, addedAt: Date.now() + i };
    let saved = false;
    if (db) {
      saved = await new Promise<boolean>(res => {
        try {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put(rec);
          tx.oncomplete = () => res(true);
          tx.onerror = () => {
            persistWarn = tx.error?.name === "QuotaExceededError"
              ? "瀏覽器儲存空間已滿，新曲目僅於本次工作階段播放"
              : "曲目無法永久儲存，已改為本次暫存播放";
            res(false);
          };
          tx.onabort = () => {
            persistWarn = tx.error?.name === "QuotaExceededError"
              ? "瀏覽器儲存空間已滿，新曲目僅於本次工作階段播放"
              : "曲目寫入中斷，已改為本次暫存播放";
            res(false);
          };
        } catch {
          persistWarn = "曲目無法永久儲存，已改為本次暫存播放";
          res(false);
        }
      });
    }
    if (!saved) memBlobs.set(id, f);
    const tr = registerCustomRec(rec);
    customTracks = [...customTracks, tr];
    added.push(tr);
  }
  if (db) db.close();
  if (added.length) selectBgmTrack(added[0].id, true);
  if (skippedBig > 0) {
    lastErr = `已跳過 ${skippedBig} 個超過 25MB 或空白的檔案`;
  } else if (persistWarn) {
    lastErr = persistWarn;
  }
  emit();
  return added;
}

export async function removeCustomBgmTrack(id: string): Promise<void> {
  const url = customUrls.get(id);
  if (url) { try { URL.revokeObjectURL(url); } catch {} customUrls.delete(id); }
  memBlobs.delete(id);
  customTracks = customTracks.filter(t => t.id !== id);
  const db = await openIdb();
  if (db) {
    await new Promise<void>(res => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      } catch { res(); }
    });
    db.close();
  }
  if (selectedId === id) {
    selectedId = DEFAULT_ID;
    safeSetLS(LS_TRACK, selectedId);
    if (playing) startBgm();
  }
  emit();
}

function clearTimers(): void {
  if (duckTimer != null) { window.clearTimeout(duckTimer); duckTimer = null; }
  if (fadeRaf != null) { window.cancelAnimationFrame(fadeRaf); fadeRaf = null; }
}

function targetVol(): number {
  return Math.max(0, Math.min(1, isDucked ? baseVol * DUCK_RATIO : baseVol));
}

function fadeVolume(to: number, ms = 180): void {
  if (!audioEl) return;
  if (fadeRaf != null) { window.cancelAnimationFrame(fadeRaf); fadeRaf = null; }
  const clamped = Math.max(0, Math.min(1, to));
  const from = audioEl.volume;
  if (ms <= 0 || Math.abs(clamped - from) < 0.005 || (typeof document !== "undefined" && document.hidden)) {
    audioEl.volume = clamped;
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    if (!audioEl) return;
    const p = Math.min(1, (now - t0) / ms);
    audioEl.volume = Math.max(0, Math.min(1, from + (clamped - from) * p));
    if (p < 1) fadeRaf = window.requestAnimationFrame(step);
    else fadeRaf = null;
  };
  fadeRaf = window.requestAnimationFrame(step);
}

function ensureAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.loop = true;
    audioEl.preload = "auto";
    audioEl.volume = targetVol();
    audioEl.onerror = () => {
      playing = false;
      isDucked = false;
      clearTimers();
      lastErr = "音檔載入失敗，請切換其他曲目";
      emit();
    };
  }
  return audioEl;
}

export function startBgm(): void {
  const el = ensureAudio();
  if (!el) return;
  const track = findBgmTrack(selectedId);
  if (track.id !== selectedId) { selectedId = track.id; safeSetLS(LS_TRACK, selectedId); }
  const src = resolveSrc(track);
  if (!src) { lastErr = "找不到音檔，請重新匯入"; emit(); return; }
  lastErr = null;
  playing = true;
  if (currentSrc !== src) { currentSrc = src; el.src = src; el.load(); }
  el.volume = targetVol();
  el.play().catch(() => {
    playing = false;
    lastErr = "瀏覽器限制自動播放，請再點一次播放";
    emit();
  });
  emit();
}

export function stopBgm(): void {
  playing = false;
  isDucked = false;
  clearTimers();
  if (audioEl) { try { audioEl.pause(); } catch {} }
  emit();
}

export function selectBgmTrack(id: string, autoPlay = true, isAuto = false): void {
  selectedId = findBgmTrack(id).id;
  safeSetLS(LS_TRACK, selectedId);
  lastErr = null;
  if (!isAuto) {
    manualOverrideKey = lastGameKey || "__manual__";
    peakAutoNotice = false;
    peakAutoSwitchedKey = null;
  }
  if (autoPlay || playing) startBgm();
  else emit();
}

export function setAutoPeakEnabled(on: boolean): void {
  autoPeak = on;
  safeSetLS(LS_AUTO_PEAK, on ? "1" : "0");
  if (!on && peakAutoNotice) peakAutoNotice = false;
  emit();
}

export function syncBgmPeakDuel(isPeakDuel: boolean, gameKey: string): void {
  const key = gameKey || "";
  if (key !== lastGameKey) {
    lastGameKey = key;
    peakAutoNotice = false;
    if (manualOverrideKey !== "__manual__") manualOverrideKey = null;
  }
  if (isPeakDuel) {
    if (playing && autoPeak && manualOverrideKey !== key && peakAutoSwitchedKey !== key) {
      const curTrack = findBgmTrack(selectedId);
      const peakCustom = customTracks.find(t => t.group === "peak_duel");
      const targetId = peakCustom ? peakCustom.id : "exotic_battle";
      if (curTrack.group !== "peak_duel" && curTrack.id !== "exotic_battle") {
        prevTrackBeforePeak = selectedId;
      }
      if (selectedId !== targetId) {
        peakAutoSwitchedKey = key;
        peakAutoNotice = true;
        selectBgmTrack(targetId, true, true);
      } else {
        peakAutoSwitchedKey = key;
      }
    }
  } else if (lastIsPeak && prevTrackBeforePeak && manualOverrideKey !== lastGameKey) {
    const restoreId = prevTrackBeforePeak;
    prevTrackBeforePeak = null;
    peakAutoSwitchedKey = null;
    peakAutoNotice = false;
    if (playing && selectedId !== restoreId) selectBgmTrack(restoreId, true, true);
    else emit();
  }
  lastIsPeak = isPeakDuel;
}

export function setBgmVolume(v: number): void {
  baseVol = Math.max(0, Math.min(1, v));
  safeSetLS(LS_VOL, baseVol.toFixed(2));
  fadeVolume(targetVol(), 90);
  emit();
}

export function getBgmVolume(): number { return baseVol; }
export function getSelectedTrackId(): string { return selectedId; }
export function isBgmPlaying(): boolean { return playing; }

export function duckBgm(ms = 2600): void {
  if (!playing || !audioEl) return;
  isDucked = true;
  fadeVolume(targetVol(), 140);
  if (duckTimer != null) window.clearTimeout(duckTimer);
  duckTimer = window.setTimeout(() => {
    isDucked = false;
    duckTimer = null;
    if (playing) fadeVolume(targetVol(), 450);
  }, ms);
}
