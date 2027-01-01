import React from "react";

export interface TeamBrand {
  abbr: string;
  color: string;
  accent: string;
}

const TEAM_BRANDS: Record<string, TeamBrand> = {
  "成都AG超玩会": { abbr: "AG", color: "#e11d48", accent: "#fbbf24" },
  "重庆狼队": { abbr: "狼队", color: "#eab308", accent: "#1e293b" },
  "北京WB": { abbr: "WB", color: "#0284c7", accent: "#38bdf8" },
  "广州TTG": { abbr: "TTG", color: "#2563eb", accent: "#ef4444" },
  "武汉eStarPro": { abbr: "eStar", color: "#4f46e5", accent: "#38bdf8" },
  "KSG": { abbr: "KSG", color: "#f97316", accent: "#fef08a" },
  "北京JDG": { abbr: "JDG", color: "#dc2626", accent: "#f87171" },
  "上海EDG.M": { abbr: "EDGM", color: "#334155", accent: "#94a3b8" },
  "佛山DRG": { abbr: "DRG", color: "#0891b2", accent: "#22d3ee" },
  "佛山DRG.TCG": { abbr: "DRG", color: "#0891b2", accent: "#22d3ee" },
  "常山UUG": { abbr: "UUG", color: "#0d9488", accent: "#5eead4" },
  "桐乡情久": { abbr: "情久", color: "#be123c", accent: "#fda4af" },
  "济南RW侠": { abbr: "RW", color: "#f43f5e", accent: "#fb7185" },
  "南通Hero久竞": { abbr: "Hero", color: "#9333ea", accent: "#c084fc" },
  "杭州LGD.NBW": { abbr: "LGD", color: "#1d4ed8", accent: "#60a5fa" },
  "深圳DYG": { abbr: "DYG", color: "#d97706", accent: "#fde047" },
  "上海RNG.M": { abbr: "RNGM", color: "#b45309", accent: "#fcd34d" },
  "长沙TES.A": { abbr: "TES", color: "#b91c1c", accent: "#fca5a5" },
  "西安WE": { abbr: "WE", color: "#ef4444", accent: "#cbd5e1" },
  "SYG": { abbr: "SYG", color: "#059669", accent: "#34d399" },
  "WST": { abbr: "WST", color: "#7c3aed", accent: "#a78bfa" },
};

export function getTeamBrand(name?: string | null, side: "B" | "R" = "B"): TeamBrand {
  if (name && TEAM_BRANDS[name]) return TEAM_BRANDS[name];
  const raw = (name || (side === "B" ? "藍方" : "紅方"))
    .replace(/（.*?）|\(.*?\)/g, "")
    .trim();
  const abbr = raw.length <= 4 ? raw : raw.slice(0, 3);
  return side === "B"
    ? { abbr: abbr || "BLUE", color: "#2563eb", accent: "#60a5fa" }
    : { abbr: abbr || "RED", color: "#e11d48", accent: "#fb7185" };
}

let teamLogoMap: Record<string, string> | null = null;
let teamLogoPromise: Promise<void> | null = null;
const teamLogoWaiters = new Set<() => void>();

function baseUrl(): string {
  return (import.meta as any).env?.BASE_URL || "/";
}

function loadTeamLogos() {
  if (teamLogoMap || teamLogoPromise) return;
  teamLogoPromise = fetch(`${baseUrl()}teamimg/manifest.json`)
    .then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((m: Record<string, string>) => { teamLogoMap = m && typeof m === "object" ? m : {}; })
    .catch(() => {
      // 失敗時允許後續重試，不永久鎖死空對應表
      teamLogoPromise = null;
    })
    .finally(() => {
      teamLogoWaiters.forEach(fn => fn());
      teamLogoWaiters.clear();
    });
}

export function TeamBadge({
  team,
  side = "B",
  size = 36,
}: {
  team?: string | null;
  side?: "B" | "R";
  size?: number;
}) {
  const [, setTick] = React.useState(0);
  const [broken, setBroken] = React.useState(false);
  const b = getTeamBrand(team, side);
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `tb-${side}-${uid}`;
  const key = (team || "").trim();

  React.useEffect(() => {
    setBroken(false);
    if (teamLogoMap || !key) return;
    const fn = () => setTick(t => t + 1);
    teamLogoWaiters.add(fn);
    loadTeamLogos();
    return () => { teamLogoWaiters.delete(fn); };
  }, [key]);

  const fname = key && teamLogoMap ? teamLogoMap[key] : undefined;
  if (fname && !broken) {
    return (
      <span
        className="kpl-team-logo-wrap"
        title={key}
        style={{
          width: size,
          height: size,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: Math.max(6, Math.round(size * 0.22)),
          background: "rgba(255, 255, 255, 0.90)",
          border: `1px solid ${side === "B" ? "rgba(59,130,246,0.38)" : "rgba(240,78,100,0.38)"}`,
          padding: Math.max(2, Math.round(size * 0.08)),
          boxSizing: "border-box",
          flex: "0 0 auto",
          overflow: "hidden",
        }}
      >
        <img
          src={`${baseUrl()}teamimg/${fname}`}
          alt={key}
          width={size}
          height={size}
          decoding="sync"
          onError={() => setBroken(true)}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      </span>
    );
  }

  const fontSize = b.abbr.length >= 4 ? 10.5 : b.abbr.length === 3 ? 12 : 13.5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      className="kpl-team-shield"
      aria-label={team || b.abbr}
      style={{ flex: "0 0 auto" }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={b.color} />
          <stop offset="58%" stopColor="#121826" />
          <stop offset="100%" stopColor="#090c12" />
        </linearGradient>
      </defs>
      <path
        d="M22 2.5 L38.5 8.8 L36.4 25.2 C34.8 33.4 28.2 39 22 41.5 C15.8 39 9.2 33.4 7.6 25.2 L5.5 8.8 Z"
        fill={`url(#${gradId})`}
        stroke={b.accent}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M22 6 L34.8 10.9 L33.2 24.4 C31.8 31 26.8 35.6 22 37.9 C17.2 35.6 12.2 31 10.8 24.4 L9.2 10.9 Z"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1"
      />
      <text
        x="22"
        y="25.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        style={{ letterSpacing: "-0.3px" }}
      >
        {b.abbr}
      </text>
    </svg>
  );
}

export interface LaneMeta {
  key: string;       // DB 中英文值（簡體，供比對）
  label: string;     // 顯示標籤（繁體，供 i18n 自動簡繁切換）
  short: string;
  icon: string;
  color: string;
}

export const KPL_LANES: LaneMeta[] = [
  { key: "对抗路", label: "對抗路", short: "對抗", icon: "", color: "#f97316" },
  { key: "打野",   label: "打野",   short: "打野", icon: "", color: "#a855f7" },
  { key: "中路",   label: "中路",   short: "中路", icon: "", color: "#38bdf8" },
  { key: "发育路", label: "發育路", short: "發育", icon: "", color: "#eab308" },
  { key: "游走",   label: "遊走",   short: "遊走", icon: "", color: "#22c55e" },
];

export function normalizeLaneKey(raw?: string | null): string {
  if (!raw) return "";
  if (raw === "對抗路") return "对抗路";
  if (raw === "發育路") return "发育路";
  if (raw === "遊走") return "游走";
  return raw;
}

export function laneMetaOf(raw?: string | null): LaneMeta | undefined {
  const k = normalizeLaneKey(raw);
  return KPL_LANES.find(l => l.key === k);
}

/** 精雕實心＋幾何切面五路徽記（跟隨 currentColor，深淺主題皆銳利）。 */
export function LaneIcon({ lane, size = 16, className = "" }: { lane?: string | null; size?: number; className?: string }) {
  const k = normalizeLaneKey(lane);
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", className, "aria-hidden": true };
  if (k === "对抗路") {
    return (
      <svg {...props}>
        <path d="M4 20V5a1 1 0 0 1 1-1h15" stroke="currentColor" strokeWidth="1.6" opacity=".32" strokeLinecap="round" />
        <path d="M18.6 5.4l-2.3 4.8-5.1 5.1-2-2 5.1-5.1 4.3-2.8z" fill="currentColor" fillOpacity=".88" />
        <path d="M6.8 11.4l5.8 5.8M5.2 18.8l3.5-3.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }
  if (k === "打野") {
    return (
      <svg {...props}>
        <path d="M4.5 18.5c2.2-6 6.2-10.5 13-13-1.2 6.8-5.2 10.8-10.4 13H4.5z" fill="currentColor" fillOpacity=".24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8 16.5L17.5 6M13.5 6.5l4 4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="7.2" cy="17.2" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (k === "中路") {
    return (
      <svg {...props}>
        <path d="M4 5v15h15M5 4h15v15" stroke="currentColor" strokeWidth="1.5" opacity=".28" strokeLinecap="round" />
        <path d="M12 6.5L17.5 12 12 17.5 6.5 12 12 6.5z" fill="currentColor" fillOpacity=".26" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4.8 19.2L19.2 4.8" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }
  if (k === "发育路") {
    return (
      <svg {...props}>
        <path d="M4 5v15h15" stroke="currentColor" strokeWidth="1.6" opacity=".32" strokeLinecap="round" />
        <path d="M8 6.5c5.2.8 8.7 4.3 9.5 9.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M7 17L16.5 7.5M12.2 7.5h4.3v4.3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 17l2.8-.6-2.2-2.2L7 17z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M12 3.2l7.2 3.6v5.4c0 4.4-3 7.5-7.2 9-4.2-1.5-7.2-4.6-7.2-9V6.8L12 3.2z" fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M12 7.6l1.3 3.1 3.1 1.3-3.1 1.3L12 16.4l-1.3-3.1L7.6 12l3.1-1.3L12 7.6z" fill="currentColor" />
    </svg>
  );
}

// KPL 當前賽季實戰多分路搖擺英雄（最新賽季副路仍有 >=2 場實戰，或模型標定雙路）
export const FLEX_LANES: Record<string, string[]> = {
  "马超": ["对抗路", "打野"],
  "庄周": ["游走", "中路"],
  "貂蝉": ["中路", "对抗路"],
};

export interface ResolvedPickLane {
  lane: string;
  flexOptions: string[];
  isFlexPending: boolean;
}

export function resolveKplPickLanes(
  picks: Array<{ name: string; defaultLane?: string | null; explicitLane?: string | null }>,
  lockedAll: boolean
): ResolvedPickLane[] {
  const usedFixed = new Set<string>();
  const singleOrExplicit = new Array<string>(picks.length).fill("");

  // 第一輪：先固定明確賽錄分路與純單路英雄
  picks.forEach((p, idx) => {
    if (p.explicitLane) {
      const k = normalizeLaneKey(p.explicitLane);
      singleOrExplicit[idx] = k;
      usedFixed.add(k);
    } else if (!FLEX_LANES[p.name]) {
      const k = normalizeLaneKey(p.defaultLane);
      if (k) {
        singleOrExplicit[idx] = k;
        usedFixed.add(k);
      }
    }
  });

  // 第二輪：為搖擺位計算當前尚未被單路佔走的可用分路，只有剩下 <=1 條或全局全鎖定才確定落位
  const usedAll = new Set<string>(usedFixed);
  return picks.map((p, idx) => {
    if (singleOrExplicit[idx]) {
      return { lane: singleOrExplicit[idx], flexOptions: [], isFlexPending: false };
    }
    const flexCands = FLEX_LANES[p.name] || [];
    const availBeforeFinish = flexCands.filter(c => !usedFixed.has(c));
    const chosen = flexCands.find(c => !usedAll.has(c)) || flexCands[0] || normalizeLaneKey(p.defaultLane);
    if (chosen) usedAll.add(chosen);

    const pending = !lockedAll && availBeforeFinish.length >= 2;
    return {
      lane: chosen,
      flexOptions: availBeforeFinish.length >= 2 ? availBeforeFinish : flexCands,
      isFlexPending: pending,
    };
  });
}
