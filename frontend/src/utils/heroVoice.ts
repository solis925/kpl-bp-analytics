/** 輕量單例英雄原皮出場語音播放器（延遲載入 /hero_voices.json，靜默容錯自動播放限制）。 */
import { duckBgm } from "./bpBgm";

interface VoiceEntry {
  line: string;
  url: string;
}

type VoiceMap = Record<string, VoiceEntry[]>;

let voiceMap: VoiceMap | null = null;
let voicePromise: Promise<VoiceMap> | null = null;
let audioEl: HTMLAudioElement | null = null;
let playToken = 0;
const playCount = new Map<number, number>();

function baseUrl(): string {
  return (import.meta as any).env?.BASE_URL || "/";
}

function loadVoices(): Promise<VoiceMap> {
  if (voiceMap) return Promise.resolve(voiceMap);
  if (voicePromise) return voicePromise;
  voicePromise = fetch(`${baseUrl()}hero_voices.json`)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((data: VoiceMap) => {
      voiceMap = data && typeof data === "object" ? data : {};
      return voiceMap;
    })
    .catch(() => {
      // 失敗時不永久鎖死空物件，允許下次點擊重試
      voicePromise = null;
      return {};
    });
  return voicePromise;
}

export function stopHeroVoice(): void {
  playToken += 1;
  if (!audioEl) return;
  try {
    audioEl.pause();
    audioEl.currentTime = 0;
  } catch {
    // 靜默忽略
  }
}

export async function playHeroVoice(
  heroId?: number | string | null,
  opts?: { volume?: number },
): Promise<string | null> {
  const hid = heroId != null && heroId !== "" ? Number(heroId) : NaN;
  if (!hid || Number.isNaN(hid)) return null;
  const myToken = ++playToken;
  const map = await loadVoices();
  if (myToken !== playToken) return null;
  const entries = map[String(hid)];
  if (!entries || !entries.length) return null;

  const idx = (playCount.get(hid) || 0) % entries.length;
  playCount.set(hid, idx + 1);
  const chosen = entries[idx];
  if (!chosen?.url) return null;

  try {
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = "none";
    } else {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    audioEl.volume = Math.max(0, Math.min(1, opts?.volume ?? 0.65));
    audioEl.src = chosen.url;
    duckBgm(2600);
    await audioEl.play().catch(() => {});
  } catch {
    // 靜默忽略瀏覽器自動播放或網路限制
  }
  return chosen.line || null;
}
