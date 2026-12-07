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

export function TeamBadge({
  team,
  side = "B",
  size = 36,
}: {
  team?: string | null;
  side?: "B" | "R";
  size?: number;
}) {
  const b = getTeamBrand(team, side);
  const gradId = `tb-${side}-${b.abbr.replace(/[^a-zA-Z0-9]/g, "")}`;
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
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      <path
        d="M22 3 L38 9 L36 25 C34.5 33 28 38.5 22 41 C16 38.5 9.5 33 8 25 L6 9 Z"
        fill={`url(#${gradId})`}
        stroke={b.accent}
        strokeWidth="2"
      />
      <path
        d="M22 6.5 L34.5 11.2 L33 24.2 C31.7 30.8 26.8 35.2 22 37.5 C17.2 35.2 12.3 30.8 11 24.2 L9.5 11.2 Z"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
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
  { key: "对抗路", label: "對抗路", short: "對抗", icon: "⚔", color: "#f97316" },
  { key: "打野",   label: "打野",   short: "打野", icon: "🗡", color: "#a855f7" },
  { key: "中路",   label: "中路",   short: "中路", icon: "🔮", color: "#38bdf8" },
  { key: "发育路", label: "發育路", short: "發育", icon: "🏹", color: "#eab308" },
  { key: "游走",   label: "遊走",   short: "遊走", icon: "🛡", color: "#22c55e" },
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
