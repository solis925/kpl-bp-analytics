export type BpPosterTheme = "obsidian" | "jade";

export interface BpPosterHeroMeta {
  hero_id: number;
  hero_name?: string;
  lane?: string | null;
}

export interface BpPosterHeroInput {
  hero_id?: number;
  name: string;
  lane?: string | null;
  hand?: number;
  player?: string;
}

export interface BpPosterOptions {
  blueTeam: string;
  redTeam: string;
  bluePicks: Array<string | BpPosterHeroInput>;
  redPicks: Array<string | BpPosterHeroInput>;
  blueBans: Array<string | BpPosterHeroInput>;
  redBans: Array<string | BpPosterHeroInput>;
  blueWinrate?: number | null;
  title?: string;
  scoreText?: string;
  subtitle?: string;
  theme?: BpPosterTheme;
  heroMetaMap?: Record<string, BpPosterHeroMeta> | Map<string | number, BpPosterHeroMeta>;
  baseUrl?: string;
  filename?: string;
}

interface ResolvedHero {
  heroId?: number;
  name: string;
  lane: string;
  hand?: number;
  player?: string;
}

interface PosterPalette {
  bgL: string;
  bgM: string;
  bgR: string;
  stripe: string;
  cardBg: string;
  cardBgAlt: string;
  border: string;
  gold: string;
  goldSoft: string;
  goldBorder: string;
  blue: string;
  blueEdge: string;
  blueSoft: string;
  red: string;
  redEdge: string;
  redSoft: string;
  tx: string;
  txDim: string;
  txMute: string;
  scrimStrong: string;
  scrimMid: string;
  banSlash: string;
}

const FONT_STACK = '"Inter", "Segoe UI", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
const WIDTH = 1600;
const HEIGHT = 900;

const PALETTES: Record<BpPosterTheme, PosterPalette> = {
  obsidian: {
    bgL: "#0b1322",
    bgM: "#0d111a",
    bgR: "#1e0e15",
    stripe: "rgba(255, 255, 255, 0.022)",
    cardBg: "#121722",
    cardBgAlt: "#161d2b",
    border: "rgba(226, 232, 240, 0.13)",
    gold: "#dfba73",
    goldSoft: "rgba(223, 186, 115, 0.14)",
    goldBorder: "rgba(223, 186, 115, 0.45)",
    blue: "#38bdf8",
    blueEdge: "#2563eb",
    blueSoft: "rgba(37, 99, 235, 0.18)",
    red: "#fb7185",
    redEdge: "#e11d48",
    redSoft: "rgba(225, 29, 72, 0.18)",
    tx: "#edf1f7",
    txDim: "#b4c0d0",
    txMute: "#8694a8",
    scrimStrong: "rgba(9, 13, 22, 0.88)",
    scrimMid: "rgba(9, 13, 22, 0.42)",
    banSlash: "#f43f5e",
  },
  jade: {
    bgL: "#cce7df",
    bgM: "#f7f3e8",
    bgR: "#ebd5dc",
    stripe: "rgba(141, 99, 18, 0.035)",
    cardBg: "#fcfbf7",
    cardBgAlt: "#f3efe4",
    border: "rgba(182, 136, 46, 0.36)",
    gold: "#8d6312",
    goldSoft: "rgba(182, 136, 46, 0.15)",
    goldBorder: "rgba(182, 136, 46, 0.62)",
    blue: "#0e6378",
    blueEdge: "#158096",
    blueSoft: "rgba(21, 128, 150, 0.13)",
    red: "#a82442",
    redEdge: "#c43050",
    redSoft: "rgba(196, 48, 80, 0.13)",
    tx: "#121821",
    txDim: "#435063",
    txMute: "#5e6d82",
    scrimStrong: "rgba(252, 251, 247, 0.94)",
    scrimMid: "rgba(252, 251, 247, 0.48)",
    banSlash: "#c43050",
  },
};

const LANE_INFO: Record<string, { label: string; color: string }> = {
  "对抗路": { label: "對抗路", color: "#f97316" },
  "對抗路": { label: "對抗路", color: "#f97316" },
  "打野":   { label: "打野",   color: "#a855f7" },
  "中路":   { label: "中路",   color: "#38bdf8" },
  "发育路": { label: "發育路", color: "#eab308" },
  "發育路": { label: "發育路", color: "#eab308" },
  "游走":   { label: "遊走",   color: "#22c55e" },
  "遊走":   { label: "遊走",   color: "#22c55e" },
};

export function getCurrentBpTheme(): BpPosterTheme {
  try {
    const m = localStorage.getItem("kpl_bp_mode_v3");
    if (m === "obsidian" || m === "jade") return m;
    if (localStorage.getItem("kpl_bp_palette_v1") === "jade") return "jade";
    if (localStorage.getItem("kpl_bp_theme_v2") === "light") return "jade";
  } catch { /* ignore storage restrictions */ }
  return "obsidian";
}

const splashManifestCache = new Map<string, Set<number>>();
const teamManifestCache = new Map<string, Record<string, string>>();

function normalizeBaseUrl(base?: string): string {
  const raw = base ?? (import.meta as any).env?.BASE_URL ?? "/";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

async function getSplashManifest(base: string): Promise<Set<number>> {
  const cached = splashManifestCache.get(base);
  if (cached) return cached;
  try {
    const res = await fetch(`${base}hero_splash/manifest.json`);
    if (res.ok) {
      const ids: number[] = await res.json();
      const set = new Set((ids || []).map(Number));
      splashManifestCache.set(base, set);
      return set;
    }
  } catch { /* fallback silently */ }
  return new Set<number>();
}

async function getTeamManifest(base: string): Promise<Record<string, string>> {
  const cached = teamManifestCache.get(base);
  if (cached) return cached;
  try {
    const res = await fetch(`${base}teamimg/manifest.json`);
    if (res.ok) {
      const m = await res.json();
      const map = m && typeof m === "object" ? m : {};
      teamManifestCache.set(base, map);
      return map;
    }
  } catch { /* fallback silently */ }
  return {};
}

function loadImageSafe(src: string, timeoutMs = 6000): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const timer = window.setTimeout(() => done(null), timeoutMs);
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(val);
    };
    img.onload = () => done(img.naturalWidth > 0 ? img : null);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function lookupHeroMeta(
  map: BpPosterOptions["heroMetaMap"],
  name: string,
  heroId?: number,
): BpPosterHeroMeta | undefined {
  if (!map) return undefined;
  if (map instanceof Map) {
    return (heroId != null ? map.get(heroId) : undefined)
      ?? map.get(name)
      ?? (heroId != null ? map.get(String(heroId)) : undefined);
  }
  return map[name] ?? (heroId != null ? map[String(heroId)] : undefined);
}

function resolveHero(item: string | BpPosterHeroInput, map?: BpPosterOptions["heroMetaMap"]): ResolvedHero {
  const isStr = typeof item === "string";
  const name = (isStr ? item : item.name || "").trim();
  const inputId = isStr ? undefined : item.hero_id;
  const meta = lookupHeroMeta(map, name, inputId);
  const heroId = inputId ?? meta?.hero_id;
  return {
    heroId: heroId != null && !Number.isNaN(Number(heroId)) ? Number(heroId) : undefined,
    name: name || meta?.hero_name || (heroId != null ? `#${heroId}` : "—"),
    lane: (!isStr && item.lane) || meta?.lane || "",
    hand: isStr ? undefined : item.hand,
    player: isStr ? undefined : item.player,
  };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function hueFromText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.25,
) {
  const ir = img.naturalWidth / img.naturalHeight;
  const br = w / h;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (ir > br) {
    sw = img.naturalHeight * br;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / br;
    sy = (img.naturalHeight - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawInitialBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const hue = hueFromText(label || "?");
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, `hsl(${hue} 58% 42%)`);
  grad.addColorStop(1, `hsl(${(hue + 36) % 360} 58% 26%)`);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(Math.min(w, h) * 0.44)}px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText((label || "?").slice(0, 1), x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function drawTeamCrest(
  ctx: CanvasRenderingContext2D,
  teamName: string,
  side: "B" | "R",
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  pal: PosterPalette,
) {
  const edge = side === "B" ? pal.blueEdge : pal.redEdge;
  ctx.save();
  roundRectPath(ctx, x, y, size, size, 12);
  ctx.fillStyle = img ? "rgba(255,255,255,0.92)" : (side === "B" ? "#102340" : "#3a121f");
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = edge;
  ctx.stroke();
  if (img) {
    const pad = 6;
    const scale = Math.min((size - pad * 2) / img.naturalWidth, (size - pad * 2) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
  } else {
    const abbr = teamName.replace(/（.*?）|\(.*?\)/g, "").trim().slice(0, 2) || (side === "B" ? "藍" : "紅");
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${abbr.length >= 2 ? 20 : 24}px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(abbr, x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, pal: PosterPalette) {
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, pal.bgL);
  bg.addColorStop(0.5, pal.bgM);
  bg.addColorStop(1, pal.bgR);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.strokeStyle = pal.stripe;
  ctx.lineWidth = 1;
  for (let i = -HEIGHT; i < WIDTH + HEIGHT; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - HEIGHT, HEIGHT);
    ctx.stroke();
  }
  ctx.restore();

  const axis = ctx.createLinearGradient(0, 0, WIDTH, 0);
  axis.addColorStop(0, pal.blueEdge);
  axis.addColorStop(0.5, pal.gold);
  axis.addColorStop(1, pal.redEdge);
  ctx.fillStyle = axis;
  ctx.fillRect(0, 0, WIDTH, 4);

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(20.5, 16.5, WIDTH - 41, HEIGHT - 33);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  opts: BpPosterOptions,
  pal: PosterPalette,
  brandImg: HTMLImageElement | null,
  blueLogo: HTMLImageElement | null,
  redLogo: HTMLImageElement | null,
) {
  const y = 28;
  const h = 104;
  roundRectPath(ctx, 48, y, WIDTH - 96, h, 10);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.goldBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  drawTeamCrest(ctx, opts.blueTeam, "B", blueLogo, 68, y + 20, 64, pal);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = pal.blue;
  ctx.font = `800 12px ${FONT_STACK}`;
  ctx.fillText("BLUE SIDE · 先手", 148, y + 34);
  ctx.fillStyle = pal.tx;
  ctx.font = `800 28px ${FONT_STACK}`;
  ctx.fillText(opts.blueTeam || "藍方", 148, y + 68, 410);

  drawTeamCrest(ctx, opts.redTeam, "R", redLogo, WIDTH - 68 - 64, y + 20, 64, pal);
  ctx.textAlign = "right";
  ctx.fillStyle = pal.red;
  ctx.font = `800 12px ${FONT_STACK}`;
  ctx.fillText("RED SIDE · 後手", WIDTH - 148, y + 34);
  ctx.fillStyle = pal.tx;
  ctx.font = `800 28px ${FONT_STACK}`;
  ctx.fillText(opts.redTeam || "紅方", WIDTH - 148, y + 68, 410);

  const cx = WIDTH / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 210, y);
  ctx.lineTo(cx + 210, y);
  ctx.lineTo(cx + 184, y + h);
  ctx.lineTo(cx - 184, y + h);
  ctx.closePath();
  ctx.fillStyle = pal.goldSoft;
  ctx.fill();
  ctx.strokeStyle = pal.goldBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  if (brandImg) {
    const scale = Math.min(40 / brandImg.naturalWidth, 26 / brandImg.naturalHeight);
    const bw = Math.round(brandImg.naturalWidth * scale);
    const bh = Math.round(brandImg.naturalHeight * scale);
    ctx.drawImage(brandImg, cx - bw / 2, y + 7, bw, bh);
  } else {
    ctx.fillStyle = pal.gold;
    ctx.beginPath();
    ctx.moveTo(cx, y + 11);
    ctx.lineTo(cx + 14, y + 24);
    ctx.lineTo(cx, y + 37);
    ctx.lineTo(cx - 14, y + 24);
    ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = pal.gold;
  ctx.font = `900 12px ${FONT_STACK}`;
  ctx.fillText("K P L", cx, y + 48);

  const mainMid = opts.scoreText ? `${opts.title || "KPL BP"} · ${opts.scoreText}` : (opts.title || "KPL 戰報");
  ctx.fillStyle = pal.tx;
  ctx.font = `800 ${opts.scoreText ? 21 : 18}px ${FONT_STACK}`;
  ctx.fillText(mainMid, cx, y + 76, 340);
}

function drawBanSlot(
  ctx: CanvasRenderingContext2D,
  hero: ResolvedHero | undefined,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  side: "B" | "R",
  pal: PosterPalette,
) {
  ctx.save();
  roundRectPath(ctx, x, y, size, size, 10);
  ctx.fillStyle = pal.cardBgAlt;
  ctx.fill();
  ctx.clip();

  if (hero) {
    if (img) {
      ctx.filter = "grayscale(75%) brightness(0.66)";
      drawImageCover(ctx, img, x, y, size, size, 0.2);
      ctx.filter = "none";
    } else {
      drawInitialBadge(ctx, hero.name, x, y, size, size, 10);
      ctx.fillStyle = "rgba(8, 12, 20, 0.45)";
      ctx.fillRect(x, y, size, size);
    }
    ctx.strokeStyle = pal.banSlash;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + size - 6);
    ctx.lineTo(x + size - 6, y + 6);
    ctx.stroke();

    ctx.fillStyle = "rgba(185, 28, 60, 0.90)";
    ctx.fillRect(x, y, 28, 15);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 9px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BAN", x + 14, y + 8);
  } else {
    ctx.fillStyle = pal.txMute;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("—", x + size / 2, y + size / 2);
  }
  ctx.restore();

  roundRectPath(ctx, x, y, size, size, 10);
  ctx.strokeStyle = hero ? (side === "B" ? pal.blueEdge : pal.redEdge) : pal.border;
  ctx.lineWidth = hero ? 1.5 : 1;
  ctx.stroke();

  if (hero) {
    ctx.fillStyle = pal.txDim;
    ctx.font = `600 11.5px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(hero.name, x + size / 2, y + size + 5, size + 10);
  }
}

function drawBansRow(
  ctx: CanvasRenderingContext2D,
  blueBans: ResolvedHero[],
  redBans: ResolvedHero[],
  iconMap: Map<string, HTMLImageElement | null>,
  pal: PosterPalette,
  isPeakHint: boolean,
) {
  const y = 148;
  const h = 98;
  roundRectPath(ctx, 48, y, WIDTH - 96, h, 8);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  const size = 60;
  const sy = y + 10;
  const leftStart = 122;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = pal.blue;
  ctx.font = `800 11px ${FONT_STACK}`;
  ctx.fillText("BLUE", 66, y + 36);
  ctx.fillStyle = pal.txMute;
  ctx.fillText("BANS", 66, y + 54);

  for (let i = 0; i < 5; i++) {
    const gapExtra = i >= 2 ? 14 : 0;
    const bx = leftStart + i * (size + 14) + gapExtra;
    const hItem = blueBans[i];
    drawBanSlot(ctx, hItem, hItem ? (iconMap.get(`icon:${hItem.heroId}`) ?? null) : null, bx, sy, size, "B", pal);
  }

  const rightStart = WIDTH - 122 - size;
  ctx.textAlign = "right";
  ctx.fillStyle = pal.red;
  ctx.font = `800 11px ${FONT_STACK}`;
  ctx.fillText("RED", WIDTH - 66, y + 36);
  ctx.fillStyle = pal.txMute;
  ctx.fillText("BANS", WIDTH - 66, y + 54);

  for (let i = 0; i < 5; i++) {
    const gapExtra = i >= 2 ? 14 : 0;
    const rx = rightStart - i * (size + 14) - gapExtra;
    const hItem = redBans[i];
    drawBanSlot(ctx, hItem, hItem ? (iconMap.get(`icon:${hItem.heroId}`) ?? null) : null, rx, sy, size, "R", pal);
  }

  const hasAnyBan = blueBans.length > 0 || redBans.length > 0;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = pal.gold;
  ctx.font = `800 12px ${FONT_STACK}`;
  ctx.fillText(hasAnyBan ? "10-BAN PHASE" : "NO BAN", WIDTH / 2, y + 40);
  ctx.fillStyle = pal.txMute;
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.fillText(hasAnyBan ? "禁選階段" : (isPeakHint ? "巔峰盲選" : "無禁選紀錄"), WIDTH / 2, y + 60);
}

function drawPickCard(
  ctx: CanvasRenderingContext2D,
  hero: ResolvedHero | undefined,
  splashImg: HTMLImageElement | null,
  iconImg: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  side: "B" | "R",
  slotIndex: number,
  pal: PosterPalette,
) {
  const isB = side === "B";
  const edge = isB ? pal.blueEdge : pal.redEdge;
  const accent = isB ? pal.blue : pal.red;
  const laneMeta = hero?.lane ? LANE_INFO[hero.lane] : undefined;

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.clip();

  if (hero) {
    if (splashImg) {
      drawImageCover(ctx, splashImg, x, y, w, h, 0.22);
    } else if (iconImg) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawImageCover(ctx, iconImg, x, y, w, h, 0.35);
      ctx.restore();
    }

    const scrim = ctx.createLinearGradient(isB ? x : x + w, y, isB ? x + w : x, y);
    scrim.addColorStop(0, pal.scrimStrong);
    scrim.addColorStop(0.56, pal.scrimMid);
    scrim.addColorStop(1, "rgba(0, 0, 0, 0.08)");
    ctx.fillStyle = scrim;
    ctx.fillRect(x, y, w, h);

    if (!splashImg) {
      const avSize = h - 18;
      const avX = isB ? x + w - avSize - 16 : x + 16;
      const avY = y + 9;
      if (iconImg) {
        ctx.save();
        roundRectPath(ctx, avX, avY, avSize, avSize, 8);
        ctx.clip();
        drawImageCover(ctx, iconImg, avX, avY, avSize, avSize, 0.2);
        ctx.restore();
      } else {
        drawInitialBadge(ctx, hero.name, avX, avY, avSize, avSize, 8);
      }
      roundRectPath(ctx, avX, avY, avSize, avSize, 8);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.fillStyle = edge;
    ctx.fillRect(isB ? x : x + w - 4, y, 4, h);

    const txX = isB ? x + 22 : x + w - 22;
    ctx.textAlign = isB ? "left" : "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.tx;
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText(hero.name, txX, y + h * 0.39, w - 160);

    const subParts: string[] = [];
    if (laneMeta) subParts.push(laneMeta.label);
    if (hero.player) subParts.push(hero.player);
    if (hero.hand != null) subParts.push(`#${hero.hand}`);
    const subText = subParts.join(" · ") || `PICK ${slotIndex + 1}`;
    ctx.fillStyle = laneMeta ? laneMeta.color : accent;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.fillText(subText, txX, y + h * 0.72, w - 160);
  } else {
    ctx.fillStyle = pal.txMute;
    ctx.font = `700 14px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${side}${slotIndex + 1} · 待選`, x + w / 2, y + h / 2);
  }
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, 8);
  ctx.strokeStyle = hero ? (isB ? pal.blueSoft : pal.redSoft) : pal.border;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawMatchupGrid(
  ctx: CanvasRenderingContext2D,
  bluePicks: ResolvedHero[],
  redPicks: ResolvedHero[],
  mediaMap: Map<string, HTMLImageElement | null>,
  pal: PosterPalette,
  hasWinrate: boolean,
) {
  const startY = hasWinrate ? 262 : 272;
  const cardH = hasWinrate ? 88 : 98;
  const gap = hasWinrate ? 10 : 12;
  const cardW = 688;
  const leftX = 48;
  const rightX = WIDTH - 48 - cardW;
  const cx = WIDTH / 2;

  ctx.save();
  ctx.strokeStyle = pal.goldBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, startY + 8);
  ctx.lineTo(cx, startY + 5 * cardH + 4 * gap - 8);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < 5; i++) {
    const y = startY + i * (cardH + gap);
    const bh = bluePicks[i];
    const rh = redPicks[i];
    drawPickCard(
      ctx, bh,
      bh ? (mediaMap.get(`splash:${bh.heroId}`) ?? null) : null,
      bh ? (mediaMap.get(`icon:${bh.heroId}`) ?? null) : null,
      leftX, y, cardW, cardH, "B", i, pal,
    );
    drawPickCard(
      ctx, rh,
      rh ? (mediaMap.get(`splash:${rh.heroId}`) ?? null) : null,
      rh ? (mediaMap.get(`icon:${rh.heroId}`) ?? null) : null,
      rightX, y, cardW, cardH, "R", i, pal,
    );

    const midY = y + cardH / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, midY, 17, 0, Math.PI * 2);
    ctx.fillStyle = pal.cardBg;
    ctx.fill();
    ctx.strokeStyle = pal.goldBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pal.gold;
    ctx.font = `800 12px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(i === 2 ? "VS" : `${i + 1}`, cx, midY + 0.5);
    ctx.restore();
  }
}

function drawWinrateBar(
  ctx: CanvasRenderingContext2D,
  blueTeam: string,
  redTeam: string,
  blueWinrate: number,
  pal: PosterPalette,
) {
  const bPct = Math.max(0.01, Math.min(0.99, blueWinrate));
  const rPct = 1 - bPct;
  const y = 760;
  const h = 76;
  roundRectPath(ctx, 48, y, WIDTH - 96, h, 8);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = pal.blue;
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillText(`${(bPct * 100).toFixed(1)}%`, 72, y + 26);
  ctx.fillStyle = pal.txDim;
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.fillText(`${blueTeam || "藍方"} 勝率評估`, 158, y + 26, 360);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.red;
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillText(`${(rPct * 100).toFixed(1)}%`, WIDTH - 72, y + 26);
  ctx.fillStyle = pal.txDim;
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.fillText(`${redTeam || "紅方"} 勝率評估`, WIDTH - 158, y + 26, 360);

  ctx.textAlign = "center";
  ctx.fillStyle = pal.gold;
  ctx.font = `700 12px ${FONT_STACK}`;
  ctx.fillText("BP 模型陣容勝率對比", WIDTH / 2, y + 26);

  const bx = 72;
  const bw = WIDTH - 144;
  const by = y + 48;
  const bh = 14;
  const splitX = bx + Math.round(bw * bPct);

  ctx.save();
  roundRectPath(ctx, bx, by, bw, bh, 7);
  ctx.clip();
  ctx.fillStyle = pal.blueEdge;
  ctx.fillRect(bx, by, splitX - bx, bh);
  ctx.fillStyle = pal.redEdge;
  ctx.fillRect(splitX, by, bx + bw - splitX, bh);
  ctx.restore();

  ctx.fillStyle = pal.gold;
  ctx.fillRect(bx + bw / 2 - 1, by - 3, 2, bh + 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(splitX - 1.5, by - 2, 3, bh + 4);
}

function drawFooter(ctx: CanvasRenderingContext2D, subtitle: string | undefined, pal: PosterPalette) {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  ctx.textBaseline = "middle";
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.fillStyle = pal.txMute;
  ctx.textAlign = "left";
  ctx.fillText(subtitle ? `KPL BP ANALYTICS · ${subtitle}` : "KPL BP ANALYTICS · BROADCAST DRAFT REPORT", 48, 868);
  ctx.textAlign = "right";
  ctx.fillText(stamp, WIDTH - 48, 868);
}

function buildFilename(opts: BpPosterOptions): string {
  if (opts.filename) return opts.filename.endsWith(".png") ? opts.filename : `${opts.filename}.png`;
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 14);
  const b = clean(opts.blueTeam || "");
  const r = clean(opts.redTeam || "");
  const tag = b && r ? `-${b}-vs-${r}` : "";
  return `kpl-bp-${ymd}${tag}.png`;
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const saveUrl = (url: string, revoke: boolean) => {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve();
    };
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(blob => {
        if (!blob) {
          try { saveUrl(canvas.toDataURL("image/png"), false); } catch (e) { reject(e); }
          return;
        }
        saveUrl(URL.createObjectURL(blob), true);
      }, "image/png");
    } else {
      try { saveUrl(canvas.toDataURL("image/png"), false); } catch (e) { reject(e); }
    }
  });
}

export async function exportBpPosterPng(opts: BpPosterOptions): Promise<string> {
  const base = normalizeBaseUrl(opts.baseUrl);
  const theme: BpPosterTheme = opts.theme ?? getCurrentBpTheme();
  const pal = PALETTES[theme] || PALETTES.obsidian;

  const bluePicks = (opts.bluePicks || []).slice(0, 5).map(h => resolveHero(h, opts.heroMetaMap));
  const redPicks = (opts.redPicks || []).slice(0, 5).map(h => resolveHero(h, opts.heroMetaMap));
  const blueBans = (opts.blueBans || []).slice(0, 5).map(h => resolveHero(h, opts.heroMetaMap));
  const redBans = (opts.redBans || []).slice(0, 5).map(h => resolveHero(h, opts.heroMetaMap));

  const [splashSet, teamMap, brandImg] = await Promise.all([
    getSplashManifest(base),
    getTeamManifest(base),
    loadImageSafe(`${base}brand_logo.webp`),
  ]);

  const bLogoFile = teamMap[(opts.blueTeam || "").trim()];
  const rLogoFile = teamMap[(opts.redTeam || "").trim()];
  const [blueLogo, redLogo] = await Promise.all([
    bLogoFile ? loadImageSafe(`${base}teamimg/${bLogoFile}`) : Promise.resolve(null),
    rLogoFile ? loadImageSafe(`${base}teamimg/${rLogoFile}`) : Promise.resolve(null),
  ]);

  const mediaMap = new Map<string, HTMLImageElement | null>();
  const tasks: Promise<void>[] = [];
  const queueMedia = (key: string, url: string) => {
    if (mediaMap.has(key)) return;
    mediaMap.set(key, null);
    tasks.push(loadImageSafe(url).then(img => { mediaMap.set(key, img); }));
  };

  for (const h of [...bluePicks, ...redPicks]) {
    if (h.heroId == null) continue;
    if (splashSet.has(h.heroId)) queueMedia(`splash:${h.heroId}`, `${base}hero_splash/${h.heroId}.webp`);
    queueMedia(`icon:${h.heroId}`, `${base}heroimg/${h.heroId}.jpg`);
  }
  for (const h of [...blueBans, ...redBans]) {
    if (h.heroId == null) continue;
    queueMedia(`icon:${h.heroId}`, `${base}heroimg/${h.heroId}.jpg`);
  }
  await Promise.all(tasks);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法建立戰報圖畫布");

  const hasWinrate = typeof opts.blueWinrate === "number" && Number.isFinite(opts.blueWinrate);
  const isPeakHint = `${opts.title || ""} ${opts.subtitle || ""}`.includes("巔峰");
  drawBackground(ctx, pal);
  drawHeader(ctx, opts, pal, brandImg, blueLogo, redLogo);
  drawBansRow(ctx, blueBans, redBans, mediaMap, pal, isPeakHint);
  drawMatchupGrid(ctx, bluePicks, redPicks, mediaMap, pal, hasWinrate);
  if (hasWinrate) drawWinrateBar(ctx, opts.blueTeam, opts.redTeam, opts.blueWinrate as number, pal);
  drawFooter(ctx, opts.subtitle, pal);

  const filename = buildFilename(opts);
  await triggerDownload(canvas, filename);
  return filename;
}
