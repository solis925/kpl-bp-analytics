import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen, Check, Copy, Crosshair, Scale, Shield, Swords, Users,
} from "lucide-react";
import { fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import {
  buildHeroBrief, copyTextSafely, summarizeBpPhases,
} from "../utils/tacticalBrief";
import "./creativeFeatures.css";

interface Props {
  hero: any;
}

export default function HeroBpPlaybook({ hero }: Props) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
  }, []);

  const phase = useMemo(() => summarizeBpPhases(hero?.bp_positions), [hero]);

  const topSynergy = useMemo(() => {
    const list: any[] = hero?.synergy || [];
    const robust = list.filter(s => (s.n || 0) >= 5);
    return (robust.length >= 2 ? robust : list).slice(0, 3);
  }, [hero]);

  const topCounters = useMemo(() => {
    const list: any[] = hero?.counters?.worst || [];
    const robust = list.filter(c => (c.n || 0) >= 5);
    return (robust.length >= 2 ? robust : list).slice(0, 3);
  }, [hero]);

  const topTeams = useMemo(() => {
    const list: any[] = hero?.teams || [];
    const robust = list.filter(t => (t.n || 0) >= 3);
    return (robust.length >= 1 ? robust : list)
      .slice()
      .sort((a, b) => (b.winrate?.shrunk ?? b.winrate?.rate ?? 0) - (a.winrate?.shrunk ?? a.winrate?.rate ?? 0))
      .slice(0, 3);
  }, [hero]);

  const blueRate = hero?.blue?.winrate?.rate;
  const redRate = hero?.red?.winrate?.rate;
  const blueN = hero?.blue?.pick ?? 0;
  const redN = hero?.red?.pick ?? 0;
  const sideDeltaPp = (blueRate != null && redRate != null) ? (blueRate - redRate) * 100 : null;

  const handleCopy = async () => {
    const ok = await copyTextSafely(buildHeroBrief(hero));
    if (ok) {
      setCopied(true);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const pctWidth = (v: number) => (phase.total > 0 ? `${((v / phase.total) * 100).toFixed(1)}%` : "0%");
  const pctLabel = (v: number) => (phase.total > 0 ? `${((v / phase.total) * 100).toFixed(0)}%` : "—");

  return (
    <section className="wr-playbook" aria-label="賽訓 BP 備戰手冊">
      <div className="wr-playbook-head">
        <div style={{ minWidth: 0 }}>
          <div className="wr-eyebrow">
            <BookOpen size={13} strokeWidth={1.75} /> 賽訓 BP 備戰手冊
          </div>
          <div className="small muted" style={{ marginTop: 2 }}>
            輪次定位：<b style={{ color: "var(--tx)" }}>{phase.dominantTag}</b>
            {phase.total > 0 && ` · ${phase.dominantDetail}`}
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Link
            to={`/advisor?tab=bp&blue=${encodeURIComponent(hero.hero_name)}&side=B`}
            className="btn btn-sm"
          >
            <Swords size={13} strokeWidth={1.75} /> AI 參謀配陣
          </Link>
          <Link
            to={`/lineup-predict?blue=${encodeURIComponent(hero.hero_name)}`}
            className="btn btn-sm"
          >
            <Scale size={13} strokeWidth={1.75} /> 陣容實驗室
          </Link>
          <button className="btn btn-sm btn-primary" onClick={handleCopy}>
            {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />}
            {copied ? "已複製簡報" : "複製賽訓簡報"}
          </button>
        </div>
      </div>

      {phase.total > 0 && (
        <div>
          <div className="wr-phase-bar" role="img" aria-label={`一輪 Ban ${pctLabel(phase.b1)}，一輪 Pick ${pctLabel(phase.p1)}，二輪 Ban ${pctLabel(phase.b2)}，二輪 Pick ${pctLabel(phase.p2)}`}>
            <div className="wr-phase-seg b1" style={{ width: pctWidth(phase.b1) }} title={`一輪 Ban (#1-#4)：${phase.b1} 次`} />
            <div className="wr-phase-seg p1" style={{ width: pctWidth(phase.p1) }} title={`一輪 Pick (#5-#10)：${phase.p1} 次`} />
            <div className="wr-phase-seg b2" style={{ width: pctWidth(phase.b2) }} title={`二輪 Ban (#11-#16)：${phase.b2} 次`} />
            <div className="wr-phase-seg p2" style={{ width: pctWidth(phase.p2) }} title={`二輪 Pick (#17-#20)：${phase.p2} 次`} />
          </div>
          <div className="wr-phase-legend">
            {([
              ["一輪 Ban (1-4)", phase.b1, "var(--red)"],
              ["一輪 Pick (5-10)", phase.p1, "var(--blue)"],
              ["二輪 Ban (11-16)", phase.b2, "color-mix(in srgb, var(--red) 55%, var(--amber))"],
              ["二輪 Pick (17-20)", phase.p2, "var(--accent)"],
            ] as [string, number, string][]).map(([label, cnt, color]) => (
              <div key={label} className="wr-phase-item">
                <div className="wr-phase-item-top">
                  <span className="wr-phase-dot" style={{ background: color }} />
                  <span>{label}</span>
                </div>
                <div className="wr-phase-val">
                  {pctLabel(cnt)} <span className="small mute2" style={{ fontWeight: 500 }}>({cnt})</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="wr-side-strip">
        <div className="small">
          <span className="mute2">藍紅邊表現差：</span>
          <b style={{ color: "var(--blue)" }}>藍 {fmtPct(blueRate)}</b>
          <span className="mute2">（n={blueN}）</span>
          <span className="mute2"> vs </span>
          <b style={{ color: "var(--red)" }}>紅 {fmtPct(redRate)}</b>
          <span className="mute2">（n={redN}）</span>
        </div>
        {sideDeltaPp != null && (
          <span className={`pill ${Math.abs(sideDeltaPp) < 3 ? "pill-mute" : sideDeltaPp > 0 ? "pill-blue" : "pill-red"}`}>
            {Math.abs(sideDeltaPp) < 3
              ? `藍紅接近均勢（${sideDeltaPp >= 0 ? "+" : ""}${sideDeltaPp.toFixed(1)}pp）`
              : sideDeltaPp > 0
                ? `執藍勝率高 +${sideDeltaPp.toFixed(1)}pp`
                : `執紅勝率高 +${Math.abs(sideDeltaPp).toFixed(1)}pp`}
          </span>
        )}
      </div>

      <div className="wr-tactic-grid">
        <div className="wr-tactic-col">
          <div className="wr-tactic-title">
            <span className="row" style={{ gap: 5 }}><Users size={13} strokeWidth={1.75} style={{ color: "var(--green)" }} /> 搶下配搭檔</span>
            <span className="small mute2">點即帶入試陣</span>
          </div>
          {topSynergy.length ? topSynergy.map((s: any) => {
            const partner = s.hero_a === hero.hero_id ? s.hero_b_name : s.hero_a_name;
            const partnerId = s.hero_a === hero.hero_id ? s.hero_b : s.hero_a;
            const pairQuery = encodeURIComponent(`${hero.hero_name},${partner}`);
            return (
              <div key={`${s.hero_a}-${s.hero_b}`} className="wr-tactic-row">
                <div style={{ minWidth: 0 }}>
                  <Link to={`/heroes/${encodeURIComponent(partner)}`} className="hero-inline" style={{ fontSize: 13 }}>
                    <HeroIcon id={partnerId} name={partner} size={22} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{partner}</span>
                  </Link>
                  <div className="small mute2" style={{ marginTop: 2 }}>
                    <span className="mono" style={{ color: (s.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(s.rate)}</span>
                    {" "}· n={s.n}
                  </div>
                </div>
                <Link to={`/lineup-predict?blue=${pairQuery}`} className="wr-action-link" title={`以 ${hero.hero_name} + ${partner} 進入陣容勝率預測`}>
                  試陣
                </Link>
              </div>
            );
          }) : <div className="small mute2">暫無足夠同隊樣本</div>}
        </div>

        <div className="wr-tactic-col">
          <div className="wr-tactic-title">
            <span className="row" style={{ gap: 5 }}><Crosshair size={13} strokeWidth={1.75} style={{ color: "var(--red)" }} /> 反制對策</span>
            <span className="small mute2">對面先搶參考</span>
          </div>
          {topCounters.length ? topCounters.map((c: any) => {
            const blueQ = encodeURIComponent(c.vs_name);
            const redQ = encodeURIComponent(hero.hero_name);
            return (
              <div key={c.vs_id ?? c.vs} className="wr-tactic-row">
                <div style={{ minWidth: 0 }}>
                  <Link to={`/heroes/${encodeURIComponent(c.vs_name)}`} className="hero-inline" style={{ fontSize: 13 }}>
                    <HeroIcon id={c.vs_id ?? c.vs} name={c.vs_name} size={22} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.vs_name}</span>
                  </Link>
                  <div className="small mute2" style={{ marginTop: 2 }}>
                    我方勝率 <span className="mono" style={{ color: "var(--red)" }}>{fmtPct(c.rate)}</span> · n={c.n}
                  </div>
                </div>
                <Link to={`/lineup-predict?blue=${blueQ}&red=${redQ}`} className="wr-action-link" title={`以 ${c.vs_name} 對陣 ${hero.hero_name} 驗證反制`}>
                  驗證
                </Link>
              </div>
            );
          }) : <div className="small mute2">暫無足夠對位樣本</div>}
        </div>

        <div className="wr-tactic-col">
          <div className="wr-tactic-title">
            <span className="row" style={{ gap: 5 }}><Shield size={13} strokeWidth={1.75} style={{ color: "var(--accent)" }} /> 絕活戰隊</span>
            <span className="small mute2">隊史實戰表現</span>
          </div>
          {topTeams.length ? topTeams.map((t: any) => (
            <div key={t.team} className="wr-tactic-row">
              <div style={{ minWidth: 0 }}>
                <Link to={`/teams/${encodeURIComponent(t.team)}`} style={{ fontSize: 13, fontWeight: 600 }}>
                  {t.team}
                </Link>
                <div className="small mute2" style={{ marginTop: 2 }}>
                  <span className="mono" style={{ color: (t.winrate?.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>
                    {fmtPct(t.winrate?.rate)}
                  </span>
                  {" "}· {t.w}勝{t.n - t.w}負（n={t.n}）
                </div>
              </div>
              <Link to={`/teams/${encodeURIComponent(t.team)}`} className="wr-action-link">
                戰隊
              </Link>
            </div>
          )) : <div className="small mute2">暫無戰隊使用記錄</div>}
        </div>
      </div>
    </section>
  );
}
