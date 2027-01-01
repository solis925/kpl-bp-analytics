import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Dices, Download, Gamepad2, RotateCcw, Search, X } from "lucide-react";
import { get, post } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { downloadCsv } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import { TeamBadge } from "../components/TeamBadge";
import { SideFlipCompare, SideTendencySpotlights } from "../components/SidePredictInsights";
import RosterPicker, { toApiPlayers, useRosters, useTeamRosterState } from "../components/RosterPicker";
import "../components/bpBroadcast.css";

export default function SidePredict() {
  const [sp] = useSearchParams();
  const [meta, setMeta] = useState<any>(null);
  const [table, setTable] = useState<any>(null);
  const { rosters } = useRosters();
  const {
    blueTeam, setBlueTeam,
    redTeam, setRedTeam,
    rosterEnabled, setRosterEnabled,
    bluePlayers: loserPlayers, setBluePlayers: setLoserPlayers,
    redPlayers: winnerPlayers, setRedPlayers: setWinnerPlayers,
  } = useTeamRosterState(
    rosters,
    sp.get("loser") && sp.get("loser") !== "KPL" ? sp.get("loser")! : "",
    sp.get("winner") && sp.get("winner") !== "KPL" ? sp.get("winner")! : "",
  );
  const loserTeam = blueTeam || "KPL";
  const winnerTeam = redTeam || "KPL";
  const [prevSide, setPrevSide] = useState<"red" | "blue">("red");
  const [loserScore, setLoserScore] = useState(0);
  const [winnerScore, setWinnerScore] = useState(1);
  const [loserUsed, setLoserUsed] = useState<string[]>([]);
  const [winnerUsed, setWinnerUsed] = useState<string[]>([]);
  const [addTo, setAddTo] = useState<"loser" | "winner">("loser");
  const [q, setQ] = useState("");
  const [res, setRes] = useState<any>(null);
  const [altRes, setAltRes] = useState<any>(null);
  const [sampleInfo, setSampleInfo] = useState<{
    gameId: string; label: string; actualNextSide?: "blue" | "red";
  } | null>(null);
  const [sampling, setSampling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reqGenRef = useRef(0);

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setMeta(d); }).catch(() => {});
    get("/api/predict/loser-side/teams", { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setTable(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, []);

  const runPredict = async (
    lt = loserTeam, wt = winnerTeam, ps = prevSide,
    lu = loserUsed, wu = winnerUsed, ls = loserScore, ws = winnerScore,
    lp = loserPlayers, wp = winnerPlayers, useRoster = rosterEnabled,
  ) => {
    const myGen = ++reqGenRef.current;
    setBusy(true); setErr("");
    const oppSide: "red" | "blue" = ps === "red" ? "blue" : "red";
    const lpPayload = useRoster ? toApiPlayers(lp) : null;
    const wpPayload = useRoster ? toApiPlayers(wp) : null;
    const playerFields = {
      ...(lpPayload ? { loser_players: lpPayload } : {}),
      ...(wpPayload ? { winner_players: wpPayload } : {}),
    };
    try {
      const [primary, secondary] = await Promise.all([
        post("/api/predict/loser-side", {
          loser_team: lt, winner_team: wt, prev_side: ps,
          loser_used: lu, winner_used: wu,
          loser_score: ls, winner_score: ws,
          ...playerFields,
        }),
        post("/api/predict/loser-side", {
          loser_team: lt, winner_team: wt, prev_side: oppSide,
          loser_used: lu, winner_used: wu,
          loser_score: ls, winner_score: ws,
          ...playerFields,
        }).catch(() => null),
      ]);
      if (myGen === reqGenRef.current) { setRes(primary); setAltRes(secondary); }
    } catch (e: any) {
      if (myGen === reqGenRef.current) setErr(e.message);
    } finally {
      if (myGen === reqGenRef.current) setBusy(false);
    }
  };

  const loadRandomSeriesSample = async () => {
    setSampling(true); setErr("");
    try {
      const gRes = await get("/api/games?limit=150");
      const list: any[] = gRes?.games || [];
      const midGames = list.filter(g => (g.idx ?? 0) >= 1 && (g.idx ?? 0) <= 4 && g.winner_side);
      const pool = midGames.length ? midGames : list.filter(g => g.winner_side);
      if (!pool.length) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const ctx = await get(`/api/games/${encodeURIComponent(pick.id)}/series-context`);
      const loser = ctx.winner_side === "B" ? ctx.red_team : ctx.blue_team;
      const winner = ctx.winner_side === "B" ? ctx.blue_team : ctx.red_team;
      const ps: "red" | "blue" = ctx.winner_side === "B" ? "red" : "blue";
      const nextGame = list.find(g => g.match_id === ctx.match_id && g.idx === (pick.idx ?? 0) + 1);
      const actualNextSide: "blue" | "red" | undefined = nextGame
        ? (nextGame.blue_team === loser ? "blue" : nextGame.red_team === loser ? "red" : undefined)
        : undefined;
      setBlueTeam(loser && loser !== "KPL" ? loser : "");
      setRedTeam(winner && winner !== "KPL" ? winner : "");
      setPrevSide(ps);
      setLoserScore(Math.min(3, ctx.score_after_by_team?.[loser] ?? 0));
      setWinnerScore(Math.max(1, Math.min(3, ctx.score_after_by_team?.[winner] ?? 1)));
      setLoserUsed(ctx.after_used_by_team?.[loser]?.names || []);
      setWinnerUsed(ctx.after_used_by_team?.[winner]?.names || []);
      setSampleInfo({
        gameId: ctx.game_id,
        label: `${ctx.date} 第 ${ctx.game_no} 局結束後 · ${loser}（敗）vs ${winner}（勝）`,
        actualNextSide,
      });
    } catch (e: any) {
      setErr(e?.message || "載入系列賽範例失敗");
    } finally {
      setSampling(false);
    }
  };

  const loserUsedKey = loserUsed.join(",");
  const winnerUsedKey = winnerUsed.join(",");
  const loserPlayersKey = loserPlayers.join(",");
  const winnerPlayersKey = winnerPlayers.join(",");
  useEffect(() => {
    runPredict();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loserTeam, winnerTeam, prevSide, loserScore, winnerScore, loserUsedKey, winnerUsedKey, rosterEnabled, loserPlayersKey, winnerPlayersKey]);

  const heroes = meta?.heroes || [];
  const filteredHeroes = useMemo(() => {
    const used = new Set(addTo === "loser" ? loserUsed : winnerUsed);
    const nq = q.trim();
    const kws = nq ? Array.from(new Set([nq, toSimplified(nq), toTraditional(nq)])) : [];
    return heroes.filter((h: any) =>
      !used.has(h.hero_name) &&
      (!nq || kws.some(k => h.hero_name.includes(k) || (h.lane || "").includes(k)))
    );
  }, [heroes, addTo, loserUsed, winnerUsed, q]);

  const addHero = (name: string) => {
    if (addTo === "loser") setLoserUsed(x => (x.includes(name) ? x : [...x, name]));
    else setWinnerUsed(x => (x.includes(name) ? x : [...x, name]));
  };

  const rows = table?.rows || [];

  const chartOption = useMemo(() => ({
    tooltip: { ...tooltipStyle, trigger: "axis", axisPointer: { type: "shadow" } },
    legend: { textStyle: { color: "#93a1b5" }, top: 0, itemHeight: 8, itemWidth: 12 },
    grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
    xAxis: { type: "value", min: 0, max: 100, axisLabel: { color: "#93a1b5", formatter: "{value}%" }, ...darkAxis },
    yAxis: { type: "category", data: rows.map((r: any) => r.team).reverse(), ...darkAxis },
    series: [
      {
        name: "輸紅後選藍%", type: "bar", barGap: "10%", barWidth: "38%",
        data: rows.map((r: any) => r.after_red_blue_prob).reverse(),
        itemStyle: { color: "#3b82f6", borderRadius: [0, 3, 3, 0] },
      },
      {
        name: "輸藍後選藍%", type: "bar", barWidth: "38%",
        data: rows.map((r: any) => r.after_blue_blue_prob).reverse(),
        itemStyle: { color: "#e5a93c", borderRadius: [0, 3, 3, 0] },
      },
    ],
  }), [rows]);

  const exportCsv = () => {
    downloadCsv(
      "kpl_loser_side_tendencies.csv",
      ["戰隊", "敗方樣本數", "隊史選藍次數", "隊史選藍%", "輸紅紀錄", "輸藍紀錄", "輸紅後選藍預測%", "輸藍後選藍預測%"],
      rows.map((r: any) => [
        r.team, r.samples, r.blue_count, `${r.raw_blue_pct}%`,
        r.after_red_record, r.after_blue_record, `${r.after_red_blue_prob}%`, `${r.after_blue_blue_prob}%`,
      ]),
    );
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>敗方選邊預測</h1>
          <div className="muted small">
            結合 KPL 賽季選邊歷史與全局 BP 剩餘英雄池局勢，評估敗方下一局優先選藍或選紅的傾向
          </div>
        </div>
        <Link to="/battle" className="btn btn-sm btn-primary"><Gamepad2 size={14} strokeWidth={2} /> BO5/BO7 實戰體驗 <ArrowRight size={13} /></Link>
      </div>

      {err && <div className="error-box">{err}</div>}

      <SideTendencySpotlights
        rows={rows}
        onPickTeam={(team, side) => {
          setBlueTeam(team && team !== "KPL" ? team : "");
          setPrevSide(side);
          setSampleInfo(null);
        }}
      />

      <div className="grid g2">
        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 style={{ marginBottom: 0 }}>互動選邊預測器</h2>
            <button className="btn btn-sm" onClick={loadRandomSeriesSample} disabled={sampling}>
              <Dices size={13} strokeWidth={1.75} /> {sampling ? "載入中…" : "抽一場 KPL 系列賽實測"}
            </button>
          </div>
          {sampleInfo && (
            <div className="wr-history-strip" style={{ marginBottom: 10, justifyContent: "space-between" }}>
              <span className="small">
                <b>實戰範例：</b>{sampleInfo.label}
                {" · "}
                <Link to={`/matches/${sampleInfo.gameId}`}>查看該局</Link>
              </span>
              {sampleInfo.actualNextSide && (
                <span className={`pill ${sampleInfo.actualNextSide === "blue" ? "pill-blue" : "pill-red"}`}>
                  真實下局敗方選{sampleInfo.actualNextSide === "blue" ? "藍" : "紅"}
                </span>
              )}
            </div>
          )}
          <div className="stack">
            <div className="grid g2">
              <div>
                <div className="small mute2" style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                  <TeamBadge team={loserTeam} side="B" size={18} /> 敗方戰隊（擁有選邊權）
                </div>
                <select className="w100" value={loserTeam} onChange={e => setBlueTeam(e.target.value === "KPL" ? "" : e.target.value)}>
                  <option value="KPL">KPL 聯盟平均（不指定戰隊）</option>
                  {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <div className="small mute2" style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                  <TeamBadge team={winnerTeam} side="R" size={18} /> 勝方戰隊（僅作對手池參考）
                </div>
                <select className="w100" value={winnerTeam} onChange={e => setRedTeam(e.target.value === "KPL" ? "" : e.target.value)}>
                  <option value="KPL">不指定對手</option>
                  {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <RosterPicker
              rosters={rosters}
              blueTeam={blueTeam}
              redTeam={redTeam}
              bluePlayers={loserPlayers}
              redPlayers={winnerPlayers}
              onBluePlayersChange={setLoserPlayers}
              onRedPlayersChange={setWinnerPlayers}
              enabled={rosterEnabled}
              onEnabledChange={setRosterEnabled}
              title="首發 5 人選手因素（敗方 / 勝方）"
              subtitle="選戰隊自動帶入最新 5 路首發，可隨時調整或清空"
              disabled={busy}
            />

            <div>
              <div className="small mute2" style={{ marginBottom: 4 }}>敗方上一局所執邊</div>
              <div className="row">
                <button className={`btn btn-sm ${prevSide === "red" ? "btn-primary" : ""}`}
                        onClick={() => setPrevSide("red")}><span className="bp-dot-r" /> 上局輸在紅方</button>
                <button className={`btn btn-sm ${prevSide === "blue" ? "btn-primary" : ""}`}
                        onClick={() => setPrevSide("blue")}><span className="bp-dot-b" /> 上局輸在藍方</button>
              </div>
            </div>

            <div className="grid g2">
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>敗方當前大場勝場</div>
                <select className="w100" value={loserScore} onChange={e => setLoserScore(+e.target.value)}>
                  {[0, 1, 2, 3].map(n => <option key={n} value={n}>{n} 勝</option>)}
                </select>
              </div>
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>勝方當前大場勝場</div>
                <select className="w100" value={winnerScore} onChange={e => setWinnerScore(+e.target.value)}>
                  {[1, 2, 3].map(n => <option key={n} value={n}>{n} 勝</option>)}
                </select>
              </div>
            </div>
            <div className="row" style={{ gap: 5 }}>
              <span className="small mute2">常用比分：</span>
              {([[0, 1], [1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2]] as [number, number][]).map(([l, w]) => (
                <span key={`${l}-${w}`}
                      className={`chip sm ${loserScore === l && winnerScore === w ? "sel" : ""}`}
                      onClick={() => { setLoserScore(l); setWinnerScore(w); }}>
                  {l}:{w}
                </span>
              ))}
            </div>

            <div className="divider" />
            <div className="small mute2">可選：模擬全局 BP 雙方本系列已用英雄（計算剩餘 T0 英雄池差）</div>
            <div>
              <div className="small mute2">敗方已用（{loserUsed.length}）：</div>
              <div className="row" style={{ gap: 5, minHeight: 26, marginTop: 4 }}>
                {loserUsed.map(h => (
                  <span key={h} className="chip pick-b sm" style={{ gap: 5 }} onClick={() => setLoserUsed(loserUsed.filter(x => x !== h))}>
                    <HeroIcon name={h} size={18} />{h} <X size={11} strokeWidth={2} />
                  </span>
                ))}
                {!loserUsed.length && <span className="small mute2">無（例如第 1 局結束前）</span>}
              </div>
            </div>
            <div>
              <div className="small mute2">勝方已用（{winnerUsed.length}）：</div>
              <div className="row" style={{ gap: 5, minHeight: 26, marginTop: 4 }}>
                {winnerUsed.map(h => (
                  <span key={h} className="chip pick-r sm" style={{ gap: 5 }} onClick={() => setWinnerUsed(winnerUsed.filter(x => x !== h))}>
                    <HeroIcon name={h} size={18} />{h} <X size={11} strokeWidth={2} />
                  </span>
                ))}
                {!winnerUsed.length && <span className="small mute2">無</span>}
              </div>
            </div>
            <div className="row">
              <select value={addTo} onChange={e => setAddTo(e.target.value as "loser" | "winner")}>
                <option value="loser">點英雄 → 加到敗方已用</option>
                <option value="winner">點英雄 → 加到勝方已用</option>
              </select>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
                <input placeholder="搜尋英雄加入…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 146, paddingLeft: 26 }} />
              </div>
              <button className="btn btn-sm" onClick={() => { setLoserUsed([]); setWinnerUsed([]); }}>
                <RotateCcw size={13} strokeWidth={1.75} /> 清空已用池
              </button>
            </div>
            <div className="row" style={{ gap: 5, maxHeight: 135, overflowY: "auto" }}>
              {filteredHeroes.slice(0, 60).map((h: any) => (
                <span key={h.hero_id} className="chip sm" style={{ gap: 5 }} onClick={() => addHero(h.hero_name)}>
                  <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 style={{ marginBottom: 0 }}>預測結果</h2>
            {busy && res && (
              <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> 計算中…
              </span>
            )}
          </div>
          {busy && !res && (
            <div className="loading" style={{ padding: "28px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
              <span className="small">計算中…</span>
            </div>
          )}
          {res && (
            <div className="stack">
              <div className="clash-meter">
                <div className="row-between">
                  <span className="stat-label">{res.loser_team}（上局{res.prev_side === "red" ? "輸紅" : "輸藍"}）下一局選邊</span>
                  <span className={`pill ${res.pick === "blue" ? "pill-blue" : "pill-red"}`}>
                    {res.pick === "blue" ? "預測選藍方" : "預測選紅方"}
                  </span>
                </div>
                <div className="clash-meter-nums">
                  <div>
                    <div className="small" style={{ color: "var(--blue)", fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>
                      <span className="bp-dot-b" /> 藍方傾向
                    </div>
                    <div className="clash-meter-val" style={{ color: "var(--blue)" }}>{res.blue_prob.toFixed(1)}%</div>
                  </div>
                  <span className="clash-meter-diff">
                    差值 {res.blue_prob >= res.red_prob ? "藍 +" : "紅 +"}{Math.abs(res.blue_prob - res.red_prob).toFixed(1)}pp
                  </span>
                  <div style={{ textAlign: "right" }}>
                    <div className="small" style={{ color: "var(--red)", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 5 }}>
                      紅方傾向 <span className="bp-dot-r" />
                    </div>
                    <div className="clash-meter-val" style={{ color: "var(--red)" }}>{res.red_prob.toFixed(1)}%</div>
                  </div>
                </div>
                <div className="clash-meter-track">
                  <div className="b" style={{ width: `${res.blue_prob}%` }} />
                  <div className="r" />
                </div>
              </div>

              <div className="small" style={{ padding: "10px 12px", background: "var(--bg-soft)", borderRadius: 8, borderLeft: "3px solid var(--accent)" }}>
                <b>推理依據：</b>{res.reason}
              </div>

              <SideFlipCompare
                redRes={prevSide === "red" ? res : altRes}
                blueRes={prevSide === "blue" ? res : altRes}
                activePrevSide={prevSide}
                onSelectPrevSide={setPrevSide}
              />

              <h3>實戰局勢參考</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>觀察項目</th><th className="num">數值</th><th>說明</th></tr></thead>
                  <tbody>
                    <tr>
                      <td>{res.factors.tm_n > 0 ? "隊史敗方選藍率" : "聯盟敗方選藍基準"}</td>
                      <td className="num mono">
                        {res.factors.tm_raw_pct}%{res.factors.tm_n > 0 ? ` (${res.factors.tm_blue_cnt}/${res.factors.tm_n})` : ""}
                      </td>
                      <td className="small mute2">
                        {res.factors.tm_n > 0
                          ? `輸紅 ${res.factors.tm_after_r} · 輸藍 ${res.factors.tm_after_b}`
                          : "未指定戰隊，採 KPL 全聯盟歷史基準"}
                      </td>
                    </tr>
                    <tr>
                      <td>剩餘強勢池餘量對比</td>
                      <td className="num mono">{res.factors.rem_t0_diff > 0 ? `+${res.factors.rem_t0_diff}` : res.factors.rem_t0_diff}</td>
                      <td className="small mute2">敗方餘 {res.factors.rem_t0_loser}/15 · 勝方餘 {res.factors.rem_t0_winner}/15</td>
                    </tr>
                    <tr>
                      <td>當前系列賽比分</td>
                      <td className="num mono">{res.factors.loser_score ?? 0} : {res.factors.winner_score ?? 0}</td>
                      <td className="small mute2">敗方對勝方大場落後差 {(res.factors.score_diff ?? 0)}</td>
                    </tr>
                    {res.player_context && (() => {
                      const pc = res.player_context;
                      const lElo = pc.loser_elo ?? pc.loser_avg_elo ?? pc.blue_elo;
                      const wElo = pc.winner_elo ?? pc.winner_avg_elo ?? pc.red_elo;
                      const diffVal =
                        typeof lElo === "number" && typeof wElo === "number"
                          ? lElo - wElo
                          : (typeof pc.elo_diff === "number" ? pc.elo_diff * 400 : null);
                      return (
                        <tr>
                          <td>雙方首發實力對比</td>
                          <td className="num mono">
                            {typeof lElo === "number" ? Math.round(lElo) : "—"} : {typeof wElo === "number" ? Math.round(wElo) : "—"}
                            {typeof diffVal === "number" && (
                              <span className="small mute2"> ({diffVal >= 0 ? "+" : ""}{Math.round(diffVal)})</span>
                            )}
                          </td>
                          <td className="small mute2">
                            {pc.note || "首發 Player-Elo 參考（選邊機率維持實證穩定基線）"}
                          </td>
                        </tr>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {!table && !err && (
        <div className="card">
          <div className="loading" style={{ padding: "28px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
            <span className="small">載入圖表中…</span>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="card">
            <h2>KPL {rows.length} 支戰隊敗方選邊傾向對比</h2>
            <div className="muted small" style={{ marginBottom: 8 }}>
              對比各隊在「輸紅後」與「輸藍後」的下一局選藍機率（50% 以上傾向選藍方）
            </div>
            <Chart option={chartOption} height={Math.max(420, rows.length * 28)} />
          </div>

          <div className="card card-tight">
            <div className="row-between" style={{ padding: "4px 4px 10px" }}>
              <h2 style={{ marginBottom: 0 }}>戰隊敗方選邊統計總表</h2>
              <button className="btn btn-sm" onClick={exportCsv}><Download size={13} strokeWidth={1.75} /> CSV</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="num">#</th><th>戰隊</th><th className="num">敗方樣本</th>
                    <th className="num">隊史選藍%</th><th className="num">輸紅→選藍</th>
                    <th className="num">輸藍→選藍</th><th className="num">模型預測(輸紅後)</th>
                    <th className="num">模型預測(輸藍後)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: any, i: number) => (
                    <tr key={r.team}>
                      <td className="num mute2">{i + 1}</td>
                      <td><Link to={`/teams/${encodeURIComponent(r.team)}`}><b>{r.team}</b></Link></td>
                      <td className="num">{r.samples}</td>
                      <td className="num mono">{r.raw_blue_pct}%</td>
                      <td className="num small mute2">{r.after_red_record}</td>
                      <td className="num small mute2">{r.after_blue_record}</td>
                      <td className="num">
                        <span className={`pill ${r.after_red_pick === "blue" ? "pill-blue" : "pill-red"}`}>
                          {r.after_red_pick === "blue" ? "藍" : "紅"} {r.after_red_blue_prob}%
                        </span>
                      </td>
                      <td className="num">
                        <span className={`pill ${r.after_blue_pick === "blue" ? "pill-blue" : "pill-red"}`}>
                          {r.after_blue_pick === "blue" ? "藍" : "紅"} {r.after_blue_blue_prob}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
