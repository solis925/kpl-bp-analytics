import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftRight, Plus, RotateCcw, Scale, Search, Sparkles, Undo2, X,
} from "lucide-react";
import { post, fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import { KPL_LANES, LaneIcon, normalizeLaneKey } from "./TeamBadge";
import "./creativeFeatures.css";

interface Props {
  heroes: any[];
  initialBlue?: string[];
  initialRed?: string[];
  initialSide?: "B" | "R";
}

type StepLog = { side: "B" | "R"; hero: string; source: "manual" | "ai" };

export default function AdvisorBpWorkbench({
  heroes, initialBlue = [], initialRed = [], initialSide = "B",
}: Props) {
  const [blue, setBlue] = useState<string[]>(() => initialBlue.slice(0, 5));
  const [red, setRed] = useState<string[]>(() => initialRed.slice(0, 5));
  const [side, setSide] = useState<"B" | "R">(initialSide);
  const [targetSide, setTargetSide] = useState<"B" | "R">(initialSide);
  const [laneFilter, setLaneFilter] = useState("");
  const [q, setQ] = useState("");
  const [steps, setSteps] = useState<StepLog[]>([]);
  const [bpRes, setBpRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reqGenRef = useRef(0);

  const heroByName = useMemo(() => {
    const m = new Map<string, any>();
    heroes.forEach(h => m.set(h.hero_name, h));
    return m;
  }, [heroes]);

  const runAdvice = async (bArr = blue, rArr = red, s: "B" | "R" = side) => {
    const myGen = ++reqGenRef.current;
    setBusy(true);
    setErr("");
    try {
      const r = await post("/api/advisor/bp", { blue: bArr, red: rArr, side: s });
      if (myGen === reqGenRef.current) setBpRes(r);
    } catch (e: any) {
      if (myGen === reqGenRef.current) setErr(e?.message || "分析失敗");
    } finally {
      if (myGen === reqGenRef.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (initialBlue.length || initialRed.length) {
      runAdvice(initialBlue.slice(0, 5), initialRed.slice(0, 5), initialSide);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const usedSet = useMemo(() => new Set([...blue, ...red]), [blue, red]);

  const filteredPool = useMemo(() => {
    const nq = q.trim();
    const kws = nq ? Array.from(new Set([nq, toSimplified(nq), toTraditional(nq)])) : [];
    return heroes.filter(h => {
      if (usedSet.has(h.hero_name)) return false;
      if (laneFilter && normalizeLaneKey(h.lane) !== laneFilter) return false;
      if (nq && !kws.some(k => h.hero_name.includes(k))) return false;
      return true;
    });
  }, [heroes, usedSet, laneFilter, q]);

  const missingLanes = (list: string[]) => {
    const filled = new Set(list.map(n => normalizeLaneKey(heroByName.get(n)?.lane)).filter(Boolean));
    return KPL_LANES.filter(l => !filled.has(l.key)).map(l => l.short);
  };

  const addHero = (name: string, addSide: "B" | "R" = targetSide, source: "manual" | "ai" = "manual", autoRun = false) => {
    if (usedSet.has(name)) return;
    if (addSide === "B") {
      if (blue.length >= 5) return;
      const nextB = [...blue, name];
      setBlue(nextB);
      setSteps(prev => [...prev, { side: "B", hero: name, source }]);
      if (autoRun) runAdvice(nextB, red, side);
    } else {
      if (red.length >= 5) return;
      const nextR = [...red, name];
      setRed(nextR);
      setSteps(prev => [...prev, { side: "R", hero: name, source }]);
      if (autoRun) runAdvice(blue, nextR, side);
    }
  };

  const removeHero = (name: string, from: "B" | "R") => {
    if (from === "B") setBlue(b => b.filter(x => x !== name));
    else setRed(r => r.filter(x => x !== name));
    setSteps(prev => prev.filter(s => !(s.side === from && s.hero === name)));
  };

  const swapSides = () => {
    const nextB = [...red];
    const nextR = [...blue];
    const nextSide: "B" | "R" = side === "B" ? "R" : "B";
    setBlue(nextB);
    setRed(nextR);
    setSide(nextSide);
    setTargetSide(nextSide);
    if (bpRes) runAdvice(nextB, nextR, nextSide);
  };

  const undoStep = () => {
    if (!steps.length) return;
    const last = steps[steps.length - 1];
    setSteps(prev => prev.slice(0, -1));
    if (last.side === "B") setBlue(b => b.filter(x => x !== last.hero));
    else setRed(r => r.filter(x => x !== last.hero));
  };

  const resetAll = () => {
    setBlue([]); setRed([]); setSteps([]); setBpRes(null); setErr("");
  };

  const applyPreset = (b: string[], r: string[], s: "B" | "R") => {
    setBlue(b); setRed(r); setSide(s); setTargetSide(s); setSteps([]);
    runAdvice(b, r, s);
  };

  const lineupLink = useMemo(() => {
    const p = new URLSearchParams();
    if (blue.length) p.set("blue", blue.join(","));
    if (red.length) p.set("red", red.join(","));
    const qs = p.toString();
    return qs ? `/lineup-predict?${qs}` : "/lineup-predict";
  }, [blue, red]);

  const myWinrate = bpRes?.current_winrate?.[bpRes.side === "B" ? "blue_winrate" : "red_winrate"];
  const blueWr = bpRes?.current_winrate?.blue_winrate;
  const activeSideFull = (side === "B" ? blue.length : red.length) >= 5;

  return (
    <div className="grid g2">
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2 style={{ marginBottom: 0 }}>互動式 BP 推演盤</h2>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn btn-sm" onClick={swapSides} title="互換藍紅雙方陣容">
              <ArrowLeftRight size={13} strokeWidth={1.75} /> 互換
            </button>
            <button className="btn btn-sm" onClick={undoStep} disabled={!steps.length} title="撤回上一步">
              <Undo2 size={13} strokeWidth={1.75} /> 撤回
            </button>
            <button className="btn btn-sm" onClick={resetAll}>
              <RotateCcw size={13} strokeWidth={1.75} /> 清空
            </button>
          </div>
        </div>

        <div className="stack">
          <div className="wr-bp-sides">
            <div className={`wr-bp-box ${targetSide === "B" ? "active-b" : ""}`} onClick={() => setTargetSide("B")} style={{ cursor: "pointer" }}>
              <div className="row-between">
                <span className="small" style={{ color: "var(--blue)", fontWeight: 700 }}>藍方陣容（{blue.length}/5）</span>
                {targetSide === "B" && <span className="pill pill-blue">點選加入中</span>}
              </div>
              <div className="wr-bp-slots">
                {blue.map(h => (
                  <span key={h} className="chip pick-b sm" style={{ gap: 4 }}
                        onClick={e => { e.stopPropagation(); removeHero(h, "B"); }}>
                    <HeroIcon name={h} size={17} />{h} <X size={11} strokeWidth={2} />
                  </span>
                ))}
                {!blue.length && <span className="small mute2">點下方英雄加入藍方</span>}
              </div>
              {blue.length > 0 && blue.length < 5 && (
                <div className="small mute2" style={{ marginTop: 6 }}>尚缺：{missingLanes(blue).join(" / ")}</div>
              )}
            </div>

            <div className={`wr-bp-box ${targetSide === "R" ? "active-r" : ""}`} onClick={() => setTargetSide("R")} style={{ cursor: "pointer" }}>
              <div className="row-between">
                <span className="small" style={{ color: "var(--red)", fontWeight: 700 }}>紅方陣容（{red.length}/5）</span>
                {targetSide === "R" && <span className="pill pill-red">點選加入中</span>}
              </div>
              <div className="wr-bp-slots">
                {red.map(h => (
                  <span key={h} className="chip pick-r sm" style={{ gap: 4 }}
                        onClick={e => { e.stopPropagation(); removeHero(h, "R"); }}>
                    <HeroIcon name={h} size={17} />{h} <X size={11} strokeWidth={2} />
                  </span>
                ))}
                {!red.length && <span className="small mute2">點下方英雄加入紅方</span>}
              </div>
              {red.length > 0 && red.length < 5 && (
                <div className="small mute2" style={{ marginTop: 6 }}>尚缺：{missingLanes(red).join(" / ")}</div>
              )}
            </div>
          </div>

          <div className="row" style={{ gap: 6 }}>
            <span className="small mute2">快速開局：</span>
            <span className="chip sm" onClick={() => applyPreset(["敖隐", "盾山"], ["大司命"], "B")}>敖隐+盾山 vs 大司命</span>
            <span className="chip sm" onClick={() => applyPreset(["海月"], ["苏烈", "苍"], "R")}>海月 vs 苏烈+苍</span>
          </div>

          <div className="row-between" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 5 }}>
              <span className={`chip sm ${laneFilter === "" ? "sel" : ""}`} onClick={() => setLaneFilter("")}>全部</span>
              {KPL_LANES.map(l => (
                <span key={l.key} className={`chip sm ${laneFilter === l.key ? "sel" : ""}`}
                      style={{ gap: 4 }} onClick={() => setLaneFilter(laneFilter === l.key ? "" : l.key)}>
                  <LaneIcon lane={l.key} size={13} />{l.short}
                </span>
              ))}
            </div>
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
              <input placeholder="搜尋英雄（繁/簡）…" value={q} onChange={e => setQ(e.target.value)}
                     style={{ width: 152, paddingLeft: 26, fontSize: 12.5 }} />
            </div>
          </div>

          <div className="wr-bp-pool">
            {filteredPool.slice(0, 70).map(h => (
              <span key={h.hero_id} className="chip sm" style={{ gap: 5 }}
                    onClick={() => addHero(h.hero_name, targetSide, "manual", false)}>
                <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
              </span>
            ))}
            {!filteredPool.length && <span className="small mute2">無符合條件的候選英雄</span>}
          </div>

          <div className="divider" />
          <div className="row-between">
            <div className="row" style={{ gap: 6 }}>
              <button className={`btn btn-sm ${side === "B" ? "btn-primary" : ""}`}
                      onClick={() => { setSide("B"); setTargetSide("B"); if (bpRes) runAdvice(blue, red, "B"); }}>
                幫藍方算建議
              </button>
              <button className={`btn btn-sm ${side === "R" ? "btn-primary" : ""}`}
                      onClick={() => { setSide("R"); setTargetSide("R"); if (bpRes) runAdvice(blue, red, "R"); }}>
                幫紅方算建議
              </button>
            </div>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => runAdvice(blue, red, side)}>
              <Sparkles size={13} strokeWidth={1.75} /> {busy ? "推演中…" : "取得下一手建議"}
            </button>
          </div>
          {err && <div className="error-box">{err}</div>}
        </div>
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2 style={{ marginBottom: 0 }}>參謀即時建議</h2>
          {(blue.length > 0 || red.length > 0) && (
            <Link to={lineupLink} className="btn btn-sm">
              <Scale size={13} strokeWidth={1.75} /> 送入陣容勝率預測
            </Link>
          )}
        </div>

        {steps.length > 0 && (
          <div className="wr-history-strip" style={{ marginBottom: 12 }}>
            <span className="small mute2">推演軌跡：</span>
            {steps.slice(-6).map((st, idx) => (
              <span key={`${st.side}-${st.hero}-${idx}`} className={`pill ${st.side === "B" ? "pill-blue" : "pill-red"}`}>
                {st.side === "B" ? "藍" : "紅"}·{st.hero}{st.source === "ai" ? " (採納)" : ""}
              </span>
            ))}
          </div>
        )}

        {busy && !bpRes && (
          <div className="loading" style={{ padding: "28px 16px" }}><span className="spinner" /></div>
        )}

        {bpRes ? (
          <div>
            <div className="stat" style={{ marginBottom: 12 }}>
              <div className="row-between">
                <div className="stat-label">當前陣容 {bpRes.side_cn}勝率</div>
                {busy && <span className="small mute2">更新中…</span>}
              </div>
              <div className="stat-value" style={{ fontSize: 26, color: bpRes.side === "B" ? "var(--blue)" : "var(--red)" }}>
                {fmtPct(myWinrate)}
              </div>
              {blueWr != null && (
                <div className="winrate-bar" style={{ marginTop: 8 }}>
                  <div className="b" style={{ width: `${(blueWr * 100).toFixed(1)}%` }} />
                  <div className="r" style={{ flex: 1 }} />
                </div>
              )}
            </div>

            <div className="row-between" style={{ marginBottom: 6 }}>
              <h3 style={{ marginBottom: 0 }}>推薦 Pick（點「鎖入並續算」連貫推演）</h3>
              {activeSideFull && <span className="pill pill-accent">{bpRes.side_cn}已滿 5 人</span>}
            </div>
            {(bpRes.pick || []).map((p: any, j: number) => {
              const myWr = p.my_winrate ?? (bpRes.side === "R" ? 1 - p.projected : p.projected);
              const alreadyUsed = usedSet.has(p.hero);
              return (
                <div key={j} className="wr-rec-card">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="hero-inline">
                        <HeroIcon name={p.hero} size={22} /><b>{p.hero}</b>
                      </span>
                      <span className="small mono" style={{ color: "var(--green)", fontWeight: 650 }}>
                        {fmtPct(myWr)}
                      </span>
                      <span className="small mute2 mono">
                        {(p.delta ?? 0) >= 0 ? "+" : ""}{((p.delta ?? 0) * 100).toFixed(1)}pp
                      </span>
                    </div>
                    <div className="small mute2" style={{ marginTop: 4 }}>{p.reason}</div>
                  </div>
                  <button
                    className="btn btn-sm btn-primary"
                    style={{ flexShrink: 0, whiteSpace: "nowrap" }}
                    disabled={busy || activeSideFull || alreadyUsed}
                    onClick={() => addHero(p.hero, side, "ai", true)}
                  >
                    <Plus size={13} strokeWidth={2} /> 鎖入{side === "B" ? "藍方" : "紅方"}續算
                  </button>
                </div>
              );
            })}

            <h3 style={{ marginTop: 14 }}>推薦 Ban</h3>
            {(bpRes.ban || []).map((p: any, j: number) => (
              <div key={j} className="wr-rec-card ban">
                <div style={{ minWidth: 0 }}>
                  <span className="hero-inline">
                    <HeroIcon name={p.hero} size={22} ban /><b>{p.hero}</b>
                  </span>
                  <div className="small mute2" style={{ marginTop: 4 }}>{p.reason}</div>
                </div>
              </div>
            ))}

            {bpRes.conditional_ban?.length > 0 && (
              <>
                <h3 style={{ marginTop: 14 }}>條件式二輪 Ban</h3>
                <div className="row" style={{ gap: 5 }}>
                  {bpRes.conditional_ban.map((c: any, j: number) => (
                    <span key={j} className="chip ban" style={{ gap: 5 }}>
                      <HeroIcon name={c.hero} size={18} ban />{c.hero}
                    </span>
                  ))}
                </div>
                <div className="small mute2" style={{ marginTop: 6 }}>{bpRes.conditional_ban_note}</div>
              </>
            )}
          </div>
        ) : (
          <div className="empty">
            點選左側英雄或快速開局預設，按「取得下一手建議」即可開始即時 BP 連續推演。
          </div>
        )}
      </div>
    </div>
  );
}
