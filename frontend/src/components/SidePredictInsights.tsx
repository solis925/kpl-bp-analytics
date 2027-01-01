import React from "react";
import { ArrowLeftRight, Flame, Shield, Sparkles } from "lucide-react";
import "./creativeFeatures.css";

interface FlipCompareProps {
  redRes: any;
  blueRes: any;
  activePrevSide: "red" | "blue";
  onSelectPrevSide: (s: "red" | "blue") => void;
}

export function SideFlipCompare({
  redRes, blueRes, activePrevSide, onSelectPrevSide,
}: FlipCompareProps) {
  if (!redRes || !blueRes) return null;
  const rProb = Number(redRes.blue_prob ?? 50);
  const bProb = Number(blueRes.blue_prob ?? 50);
  const flipDelta = rProb - bProb;

  return (
    <div style={{ marginTop: 10 }}>
      <div className="row-between" style={{ marginBottom: 6 }}>
        <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <ArrowLeftRight size={13} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
          同英雄池雙情境對照（輸紅 vs 輸藍）
        </span>
        <span className="pill pill-accent mono">
          執邊敏感度 {flipDelta >= 0 ? "+" : ""}{flipDelta.toFixed(1)}pp
        </span>
      </div>
      <div className="wr-bp-sides">
        <button
          type="button"
          className={`wr-bp-box ${activePrevSide === "red" ? "active-b" : ""}`}
          style={{ textAlign: "left", cursor: "pointer" }}
          onClick={() => onSelectPrevSide("red")}
        >
          <div className="row-between">
            <span className="small mute2">若上局輸在紅方</span>
            <span className={`pill ${redRes.pick === "blue" ? "pill-blue" : "pill-red"}`}>
              {redRes.pick === "blue" ? "選藍" : "選紅"}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 720, marginTop: 4, color: "var(--blue)" }}>
            藍 {rProb.toFixed(1)}%
          </div>
        </button>
        <button
          type="button"
          className={`wr-bp-box ${activePrevSide === "blue" ? "active-r" : ""}`}
          style={{ textAlign: "left", cursor: "pointer" }}
          onClick={() => onSelectPrevSide("blue")}
        >
          <div className="row-between">
            <span className="small mute2">若上局輸在藍方</span>
            <span className={`pill ${blueRes.pick === "blue" ? "pill-blue" : "pill-red"}`}>
              {blueRes.pick === "blue" ? "選藍" : "選紅"}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 19, fontWeight: 720, marginTop: 4, color: "var(--accent)" }}>
            藍 {bProb.toFixed(1)}%
          </div>
        </button>
      </div>
    </div>
  );
}

interface SpotlightProps {
  rows: any[];
  onPickTeam: (team: string, prevSide: "red" | "blue") => void;
}

export function SideTendencySpotlights({ rows, onPickTeam }: SpotlightProps) {
  if (!rows || rows.length < 3) return null;
  const eligible = rows.filter(r => (r.samples || 0) >= 5);
  const pool = eligible.length >= 3 ? eligible : rows;

  const mostBlue = pool.slice().sort((a, b) => (b.raw_blue_pct ?? 0) - (a.raw_blue_pct ?? 0))[0];
  const mostRed = pool.slice().sort((a, b) => (a.raw_blue_pct ?? 100) - (b.raw_blue_pct ?? 100))[0];
  const biggestFlip = pool
    .slice()
    .sort((a, b) => Math.abs((b.after_red_blue_prob ?? 50) - (b.after_blue_blue_prob ?? 50)) - Math.abs((a.after_red_blue_prob ?? 50) - (a.after_blue_blue_prob ?? 50)))[0];
  const flipDiff = (biggestFlip.after_red_blue_prob ?? 50) - (biggestFlip.after_blue_blue_prob ?? 50);

  const cards = [
    {
      title: "最執著選藍",
      Icon: Shield,
      color: "var(--blue)",
      team: mostBlue.team,
      stat: `${mostBlue.raw_blue_pct}% 選藍`,
      sub: `隊史 ${mostBlue.blue_count}/${mostBlue.samples} 次敗方選藍`,
      side: "red" as const,
    },
    {
      title: "最敢選紅反打",
      Icon: Flame,
      color: "var(--red)",
      team: mostRed.team,
      stat: `${(100 - (mostRed.raw_blue_pct ?? 0)).toFixed(1)}% 選紅`,
      sub: `選藍僅 ${mostRed.raw_blue_pct}%（n=${mostRed.samples}）`,
      side: "blue" as const,
    },
    {
      title: "換邊彈性最大",
      Icon: Sparkles,
      color: "var(--accent)",
      team: biggestFlip.team,
      stat: `${flipDiff >= 0 ? "+" : ""}${flipDiff.toFixed(1)}pp 差`,
      sub: `輸紅 ${biggestFlip.after_red_blue_prob}% vs 輸藍 ${biggestFlip.after_blue_blue_prob}%`,
      side: "blue" as const,
    },
  ];

  return (
    <div className="wr-tactic-grid" style={{ marginTop: 0, marginBottom: 16 }}>
      {cards.map(c => {
        const Icon = c.Icon;
        return (
          <button
            key={c.title}
            type="button"
            className="wr-tactic-col"
            style={{ textAlign: "left", cursor: "pointer", background: "var(--bg-card)" }}
            onClick={() => onPickTeam(c.team, c.side)}
            title={`點擊套用 ${c.team} 至互動選邊預測器`}
          >
            <div className="wr-tactic-title">
              <span className="row" style={{ gap: 5 }}>
                <Icon size={13} strokeWidth={1.75} style={{ color: c.color }} /> {c.title}
              </span>
              <span className="small mute2">點即帶入</span>
            </div>
            <div className="row-between">
              <b style={{ fontSize: 15 }}>{c.team}</b>
              <span className="mono" style={{ fontSize: 14, fontWeight: 720, color: c.color }}>{c.stat}</span>
            </div>
            <div className="small mute2">{c.sub}</div>
          </button>
        );
      })}
    </div>
  );
}
