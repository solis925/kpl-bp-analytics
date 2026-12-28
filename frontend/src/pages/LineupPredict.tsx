import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, Layers, ArrowRight } from "lucide-react";
import { get, post, fmtPct, fmtNum } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified } from "../locale";
import { KPL_LANES, TeamBadge, normalizeLaneKey } from "../components/TeamBadge";

export default function LineupPredict() {
  const [sp] = useSearchParams();
  const startBlue = sp.get("blue") || "";
  const startRed = sp.get("red") || "";
  const [meta, setMeta] = useState<any>(null);
  const [blueTeam, setBlueTeam] = useState("");
  const [redTeam, setRedTeam] = useState("");
  const [blue, setBlue] = useState<string[]>(() => startBlue ? startBlue.split(",").filter(Boolean).slice(0, 5) : []);
  const [red, setRed] = useState<string[]>(() => startRed ? startRed.split(",").filter(Boolean).slice(0, 5) : []);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pickSide, setPickSide] = useState<"B" | "R">("B");
  const [pickHistory, setPickHistory] = useState<("B" | "R")[]>([]);
  const [laneFilter, setLaneFilter] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => { get("/api/meta").then(setMeta).catch(() => {}); }, []);

  const heroes: any[] = meta?.heroes || [];
  const teams: string[] = meta?.teams || [];
  const used = new Set([...blue, ...red]);

  const filtered = heroes.filter(h => {
    if (used.has(h.hero_name)) return false;
    if (laneFilter && normalizeLaneKey(h.lane) !== laneFilter) return false;
    if (q) {
      const sq = toSimplified(q);
      if (!h.hero_name.includes(q) && !h.hero_name.includes(sq)) return false;
    }
    return true;
  });

  const add = (name: string) => {
    if (pickSide === "B" && blue.length < 5) {
      setBlue([...blue, name]);
      setPickHistory([...pickHistory, "B"]);
    } else if (pickSide === "R" && red.length < 5) {
      setRed([...red, name]);
      setPickHistory([...pickHistory, "R"]);
    }
  };

  const undoLast = () => {
    if (pickHistory.length > 0) {
      const last = pickHistory[pickHistory.length - 1];
      setPickHistory(pickHistory.slice(0, -1));
      if (last === "B" && blue.length) setBlue(blue.slice(0, -1));
      else if (last === "R" && red.length) setRed(red.slice(0, -1));
    } else if (pickSide === "B" ? blue.length : red.length) {
      if (pickSide === "B") setBlue(blue.slice(0, -1));
      else setRed(red.slice(0, -1));
    }
  };

  const evaluate = async (bArr = blue, rArr = red, bt = blueTeam, rt = redTeam) => {
    if (!bArr.length || !rArr.length) return;
    setBusy(true);
    try {
      const [r, p] = await Promise.all([
        post("/api/advisor/diagnose", {
          blue: bArr,
          red: rArr,
          blue_team: bt || null,
          red_team: rt || null,
        }),
        post("/api/predict/bp", {
          blue: bArr,
          red: rArr,
          blue_team: bt || null,
          red_team: rt || null,
        }),
      ]);
      setRes({ ...r, pred: p });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (startBlue && startRed) {
      evaluate(startBlue.split(",").filter(Boolean).slice(0, 5), startRed.split(",").filter(Boolean).slice(0, 5));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startBlue, startRed]);

  const copyShare = () => {
    const url = `${window.location.origin}${window.location.pathname}#/lineup-predict?blue=${encodeURIComponent(blue.join(","))}&red=${encodeURIComponent(red.join(","))}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  const blueWr = res?.pred?.primary?.blue_winrate ?? 0.5;
  const redWr = 1 - blueWr;

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>陣容勝率預測</h1>
          <div className="muted small">
            自由搭配藍紅雙方 5v5 陣容（可選帶入兩隊戰隊風格），即時評估勝率、陣容相性與替換優化建議
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link to="/side-predict" className="btn btn-sm"><ArrowLeftRight size={13} strokeWidth={1.75} /> 敗方選邊預測</Link>
          <Link to="/draft" className="btn btn-primary btn-sm"><Layers size={13} strokeWidth={2} /> 20 手模擬 BP 沙盤 <ArrowRight size={13} /></Link>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row" style={{ gap: 8, marginBottom: 12 }}>
            <TeamBadge team={blueTeam || "BLUE"} side="B" size={28} />
            <select value={blueTeam} onChange={e => setBlueTeam(e.target.value)} style={{ flex: 1 }}>
              <option value="">藍方戰隊（不限 · 純陣容）</option>
              {teams.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <span className="mute2 small">vs</span>
            <select value={redTeam} onChange={e => setRedTeam(e.target.value)} style={{ flex: 1 }}>
              <option value="">紅方戰隊（不限 · 純陣容）</option>
              {teams.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <TeamBadge team={redTeam || "RED"} side="R" size={28} />
          </div>

          <div className="grid g2" style={{ gap: 10 }}>
            <div>
              <h2 style={{ color: "var(--blue)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--blue)", display: "inline-block" }} />
                藍方 5 席（{blue.length}/5）
              </h2>
              <div className="stack" style={{ gap: 6 }}>
                {[0, 1, 2, 3, 4].map(i => {
                  const hn = blue[i];
                  return (
                    <div
                      key={i}
                      onClick={() => hn && setBlue(blue.filter(x => x !== hn))}
                      className={`kpl-pick-slot ${hn ? "filled-b swappable" : pickSide === "B" && blue.length === i ? "active-b" : ""}`}
                      style={{ minHeight: 46, padding: "5px 8px" }}
                      title={hn ? "點擊移除" : ""}
                    >
                      {hn ? <HeroIcon name={hn} size={30} /> : <span className="pill pill-mute" style={{ fontSize: 10 }}>B{i + 1}</span>}
                      <span className="small" style={{ fontWeight: hn ? 700 : 400 }}>{hn || "待選位置"}</span>
                      {hn && <span className="mute2 small" style={{ marginLeft: "auto" }}>✕</span>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <h2 style={{ color: "var(--red)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--red)", display: "inline-block" }} />
                紅方 5 席（{red.length}/5）
              </h2>
              <div className="stack" style={{ gap: 6 }}>
                {[0, 1, 2, 3, 4].map(i => {
                  const hn = red[i];
                  return (
                    <div
                      key={i}
                      onClick={() => hn && setRed(red.filter(x => x !== hn))}
                      className={`kpl-pick-slot ${hn ? "filled-r swappable" : pickSide === "R" && red.length === i ? "active-r" : ""}`}
                      style={{ minHeight: 46, padding: "5px 8px" }}
                      title={hn ? "點擊移除" : ""}
                    >
                      {hn ? <HeroIcon name={hn} size={30} /> : <span className="pill pill-mute" style={{ fontSize: 10 }}>R{i + 1}</span>}
                      <span className="small" style={{ fontWeight: hn ? 700 : 400 }}>{hn || "待選位置"}</span>
                      {hn && <span className="mute2 small" style={{ marginLeft: "auto" }}>✕</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="divider" />
          <div className="row-between" style={{ gap: 8, marginBottom: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              <select value={pickSide} onChange={e => setPickSide(e.target.value as any)}>
                <option value="B">加入藍方</option>
                <option value="R">加入紅方</option>
              </select>
              <input placeholder="搜尋英雄" value={q} onChange={e => setQ(e.target.value)} style={{ width: 130 }} />
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-primary btn-sm" disabled={busy || !blue.length || !red.length} onClick={() => evaluate()}>
                {busy ? "預測中…" : "預測陣容勝率"}
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length} onClick={undoLast}>
                ↩ 撤回
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length} onClick={copyShare}>
                {copied ? "✅ 已複製" : "🔗 分享"}
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length && !res} onClick={() => { setBlue([]); setRed([]); setPickHistory([]); setRes(null); }}>清空</button>
            </div>
          </div>
          <div className="row" style={{ gap: 4, marginBottom: 8 }}>
            <span className={`chip sm ${laneFilter === "" ? "sel" : ""}`} onClick={() => setLaneFilter("")}>全部分路</span>
            {KPL_LANES.map(ln => (
              <span key={ln.key} className={`chip sm ${laneFilter === ln.key ? "sel" : ""}`} onClick={() => setLaneFilter(ln.key)}>
                {ln.icon} {ln.short}
              </span>
            ))}
          </div>
          <div className="row" style={{ gap: 5, maxHeight: 220, overflowY: "auto" }}>
            {filtered.slice(0, 120).map(h => (
              <span key={h.hero_id} className="chip sm" style={{ gap: 5 }} onClick={() => add(h.hero_name)}>
                <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
              </span>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>預測結果</h2>
          {!res && (
            <div className="stack" style={{ gap: 12, paddingTop: 6 }}>
              <div className="stat">
                <div className="stat-label">當前配陣進度（可各選 1～5 位，系統自動補齊基準評估）</div>
                <div className="row-between" style={{ marginTop: 8 }}>
                  <b style={{ color: "var(--blue)", fontSize: 18 }}>🔵 藍方 {blue.length} / 5</b>
                  <span className="mute2 small">VS</span>
                  <b style={{ color: "var(--red)", fontSize: 18 }}>🔴 紅方 {red.length} / 5</b>
                </div>
                <div className="winrate-bar" style={{ marginTop: 8, height: 8 }}>
                  <div className="b" style={{ width: "50%" }} />
                  <div className="r" style={{ flex: 1 }} />
                </div>
              </div>
              <div style={{ padding: "12px 14px", background: "var(--bg-soft)", borderRadius: 10, border: "1px solid var(--bd)" }}>
                <div className="small" style={{ fontWeight: 700, marginBottom: 6 }}>預測結果將提供以下戰術報告：</div>
                <div className="stack small mute2" style={{ gap: 5 }}>
                  <div>1. 雙方綜合勝率估算（支援選入兩隊戰隊風格）</div>
                  <div>2. 四維陣容相性對比（單體強度、配合體系、克制壓制、節奏風格）</div>
                  <div>3. 藍方弱勢位「替換優化建議」與即時勝率增量（pp）</div>
                </div>
              </div>
            </div>
          )}
          {res && (
            <>
              <div className="stat" style={{ marginBottom: 12 }}>
                <div className="stat-label">
                  {blueTeam || "藍方"} vs {redTeam || "紅方"} · 陣容綜合勝率預測
                </div>
                <div className="row-between" style={{ marginTop: 4 }}>
                  <div className="stat-value" style={{ fontSize: 26, color: "var(--blue)" }}>
                    {fmtPct(blueWr)} <span className="muted" style={{ fontSize: 13 }}>藍方</span>
                  </div>
                  <div className="stat-value" style={{ fontSize: 26, color: "var(--red)" }}>
                    {fmtPct(redWr)} <span className="muted" style={{ fontSize: 13 }}>紅方</span>
                  </div>
                </div>
                <div className="winrate-bar" style={{ marginTop: 8, height: 10 }}>
                  <div className="b" style={{ width: `${blueWr * 100}%` }} />
                  <div className="r" style={{ flex: 1 }} />
                </div>
              </div>

              {res.pred?.primary?.insights?.length > 0 && (
                <div className="stack" style={{ marginBottom: 10 }}>
                  {res.pred.primary.insights.map((ins: any, i: number) => (
                    <div key={i} className="row-between small" style={{ padding: "7px 10px", background: "var(--bg-soft)", borderRadius: 8 }}>
                      <span><b>{ins.dimension}</b>：{ins.summary}</span>
                      <span className={`pill ${ins.edge.startsWith("blue") ? "pill-blue" : ins.edge.startsWith("red") ? "pill-red" : "pill-mute"}`}>
                        {ins.edge.startsWith("blue") ? "藍佔優" : ins.edge.startsWith("red") ? "紅佔優" : "均勢"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="stack">
                {(res.summary || []).map((s: string, i: number) => (
                  <div key={i} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--accent)" }}>{s}</div>
                ))}
              </div>

              {res.swap_suggestions?.length > 0 && (
                <>
                  <div className="divider" />
                  <h3>藍方陣容微調建議</h3>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>換出</th><th>換入</th><th className="num">梯隊</th><th className="num">新勝率</th><th className="num">增幅</th></tr></thead>
                      <tbody>
                        {res.swap_suggestions.map((s: any, i: number) => (
                          <tr key={i}>
                            <td>
                              <span className="hero-inline">
                                <HeroIcon name={s.out} size={20} />
                                <span>{s.out}</span>
                                <span className="mute2 small">({fmtNum(s.out_strength, 0)})</span>
                              </span>
                            </td>
                            <td>
                              <span className="hero-inline">
                                <HeroIcon name={s.in} size={20} />
                                <b>{s.in}</b>
                                <span className="mute2 small">({fmtNum(s.in_strength, 0)})</span>
                              </span>
                            </td>
                            <td className="num small">{fmtNum(s.in_strength, 0)}</td>
                            <td className="num small">{fmtPct(s.projected_blue)}</td>
                            <td className="num" style={{ color: (s.delta ?? 0) > 0 ? "var(--green)" : "var(--red)" }}>
                              {(s.delta ?? 0) > 0 ? "+" : ""}{((s.delta ?? 0) * 100).toFixed(1)}pp
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
