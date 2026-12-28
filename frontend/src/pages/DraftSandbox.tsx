import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Settings2, ArrowRight, RotateCcw } from "lucide-react";
import { get, post, fmtNum, fmtPct } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import KplDraftBoard from "../components/KplDraftBoard";
import BattleSetupExtras, { KplLaunchOptions } from "../components/BattleSetupExtras";
import { HeroIcon } from "../HeroIcon";

export default function DraftSandbox() {
  const [sp] = useSearchParams();
  const [meta, setMeta] = useState<any>(null);
  const [recentGames, setRecentGames] = useState<any[]>([]);
  const [bid, setBid] = useState("");
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sugg, setSugg] = useState<any>(null);
  const [diag, setDiag] = useState<any>(null);

  const [seriesFmt, setSeriesFmt] = useState<"single" | "bo5" | "bo7">("bo5");
  const [blueTeam, setBlueTeam] = useState("");
  const [redTeam, setRedTeam] = useState("");
  const [replayGameId, setReplayGameId] = useState(sp.get("replay") || "");
  const [replayStop, setReplayStop] = useState(10);
  const [blueUsedIds, setBlueUsedIds] = useState<number[]>([]);
  const [redUsedIds, setRedUsedIds] = useState<number[]>([]);
  const [aiDiff, setAiDiff] = useState("master");
  const [setupOpen, setSetupOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 780));

  const heroNames: Record<number, string> = useMemo(() => {
    const m: Record<number, string> = {};
    (meta?.heroes || []).forEach((h: any) => { m[h.hero_id] = h.hero_name; });
    return m;
  }, [meta]);

  useEffect(() => {
    get("/api/meta").then(setMeta).catch(() => {});
    get("/api/games?limit=120").then(d => setRecentGames((d.games || []).filter((g: any) => g.has_order))).catch(() => {});
  }, []);

  const startSandbox = async (kplOpts?: KplLaunchOptions) => {
    setBusy(true);
    setMsg("");
    setSugg(null);
    setDiag(null);
    try {
      const r = await post("/api/battle/new", {
        player_side: "both",
        ai_difficulty: aiDiff,
        opponent_difficulty: aiDiff,
        series_format: seriesFmt,
        blue_team: blueTeam || "藍方",
        red_team: redTeam || "紅方",
        blue_used_ids: blueUsedIds,
        red_used_ids: redUsedIds,
        replay_game_id: kplOpts?.replayGameId || null,
        replay_mode: kplOpts?.replayMode || "branch",
        replay_stop_step: kplOpts?.replayMode === "branch" ? kplOpts.stopStep : null,
        next_blue_team: kplOpts?.nextBlueTeam || null,
      });
      setBid(r.battle_id);
      setState(r);
      if (kplOpts) {
        if (r.blue_team && r.blue_team !== "藍方") setBlueTeam(r.blue_team);
        if (r.red_team && r.red_team !== "紅方") setRedTeam(r.red_team);
      }
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  // 初次進入自動開一局沙盤（若帶 ?replay= 則載入歷史賽事分支）
  useEffect(() => {
    if (!meta || bid) return;
    const rid = sp.get("replay");
    if (rid) {
      setReplayGameId(rid);
      startSandbox({ replayGameId: rid, replayMode: "branch", stopStep: 10 });
    } else {
      startSandbox();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  // 雙方各至少有 1 位 Pick 時自動取得陣容診斷與換將建議
  useEffect(() => {
    if (!state || !meta) {
      setDiag(null);
      return;
    }
    const bNames = (state.picks?.B || []).map((id: number) => heroNames[id]).filter(Boolean);
    const rNames = (state.picks?.R || []).map((id: number) => heroNames[id]).filter(Boolean);
    if (!bNames.length || !rNames.length) {
      setDiag(null);
      return;
    }
    const bt = state.blue_team && state.blue_team !== "藍方" ? state.blue_team : null;
    const rt = state.red_team && state.red_team !== "紅方" ? state.red_team : null;
    post("/api/advisor/diagnose", { blue: bNames, red: rNames, blue_team: bt, red_team: rt })
      .then(setDiag)
      .catch(() => setDiag(null));
  }, [state?.events?.length, state?.blue_team, state?.red_team, meta, heroNames]);

  const doMove = async (heroId: number) => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/move`, { side: st.side, hero_id: heroId });
      setState(r);
      setSugg(null);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doAutoStep = async () => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/auto`, { side: st.side, difficulty: aiDiff });
      setState(r);
      setSugg(null);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doAutoplay = async () => {
    if (!bid || busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/autoplay?difficulty=${aiDiff}&opponent=${aiDiff}`, {});
      setState(r);
      setSugg(null);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doUndo = async (customSteps?: number) => {
    const evs = state?.events || [];
    if (!bid || !state || busy || !evs.length) return;
    const steps = typeof customSteps === "number" && customSteps > 0
      ? customSteps
      : (state.is_peak_duel && state.finished ? evs.length : 1);
    setBusy(true);
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?steps=${steps}`, {});
      setState(r);
      setSugg(null);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doUndoGame = async () => {
    if (!bid || !state || busy || !state?.series?.can_undo_game) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?prev_game=true`, {});
      setState(r);
      setSugg(null);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const loadSugg = async () => {
    if (!bid) return;
    try {
      setSugg(await get(`/api/battle/${bid}/suggest`));
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  const doNextGame = async (chosenSide: "B" | "R", winnerSide?: "B" | "R") => {
    if (!bid || busy) return;
    setBusy(true);
    setMsg("");
    setSugg(null);
    try {
      const r = await post(`/api/battle/${bid}/next-game`, {
        winner_side: winnerSide || null,
        loser_chosen_side: chosenSide,
      });
      setState(r);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const curve = state?.winrate_curve || [];
  const curveOption = useMemo(() => ({
    tooltip: {
      ...tooltipStyle,
      trigger: "axis",
      formatter: (ps: any) => {
        const pt = Array.isArray(ps) && ps[0] ? curve[ps[0].dataIndex] : null;
        if (!pt) return "";
        return `第 ${pt.hand} 手 · ${pt.side === "B" ? "藍" : "紅"} Pick ${pt.hero}<br/>藍方勝率 ${(pt.blue_winrate * 100).toFixed(1)}%`;
      },
    },
    grid: { left: 10, right: 28, top: 18, bottom: 14, containLabel: true },
    xAxis: { type: "category", data: curve.map((c: any) => `#${c.hand} ${c.hero}`), ...darkAxis, axisLabel: { color: "#93a1b5", fontSize: 10, rotate: 28, hideOverlap: true } },
    yAxis: { type: "value", min: 0.2, max: 0.8, ...darkAxis, axisLabel: { color: "#93a1b5", formatter: (v: number) => `${Math.round(v * 100)}%` } },
    series: [{
      type: "line",
      smooth: true,
      symbolSize: 7,
      data: curve.map((c: any) => c.blue_winrate),
      lineStyle: { color: "#3d7eff", width: 2.5 },
      itemStyle: { color: (p: any) => (curve[p.dataIndex]?.side === "B" ? "#3d7eff" : "#ff5577") },
      markLine: { silent: true, symbol: "none", lineStyle: { color: "#61708a", type: "dashed" }, label: { formatter: "50%", color: "#93a1b5", fontSize: 10 }, data: [{ yAxis: 0.5 }] },
    }],
  }), [curve]);

  const ser = state?.series;

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 4 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>模擬 BP 沙盤</h1>
          <div className="muted small">
            親手操盤紅藍雙方完整 20 手 KPL 10-Ban 全局 BP；支援戰隊風格、自訂殘餘英雄池、點擊進度回溯及即時換將建議。
          </div>
        </div>
        <Link to="/lineup-predict" className="btn btn-sm">快速 5v5 陣容直測 <ArrowRight size={13} /></Link>
      </div>

      {/* 沙盤控制台 */}
      <div className="card setup-card" style={{ marginTop: 12 }}>
        <div className="row-between setup-mobile-bar">
          <button
            type="button"
            className="btn btn-sm setup-toggle-btn"
            onClick={() => setSetupOpen(o => !o)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, overflow: "hidden", textOverflow: "ellipsis" }}>
              <Settings2 size={14} strokeWidth={1.75} /> 沙盤設定（{seriesFmt.toUpperCase()} · {blueTeam || "自由"} vs {redTeam || "自由"}）
            </span>
            <span>{setupOpen ? "▴" : "▾"}</span>
          </button>
          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => startSandbox()}>重開沙盤</button>
        </div>
        <div className={`setup-body${setupOpen ? " open" : ""}`}>
        <div className="row setup-controls" style={{ marginBottom: 10 }}>
          <select value={seriesFmt} onChange={e => setSeriesFmt(e.target.value as any)}>
            <option value="single">單局沙盤</option>
            <option value="bo5">BO5 全局 BP 模擬</option>
            <option value="bo7">BO7 全局 BP 模擬</option>
          </select>
          <select value={blueTeam} onChange={e => setBlueTeam(e.target.value)}>
            <option value="">藍方戰隊（自由）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="mute2 small hide-sm">vs</span>
          <select value={redTeam} onChange={e => setRedTeam(e.target.value)}>
            <option value="">紅方戰隊（自由）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={aiDiff} onChange={e => setAiDiff(e.target.value)} title="沙盤輔助 AI 等級">
            <option value="master">參謀輔助：Master</option>
            <option value="hard">參謀輔助：Hard</option>
            <option value="normal">參謀輔助：Normal</option>
          </select>
          <button className="btn btn-primary hide-sm" disabled={busy} onClick={() => startSandbox()}>重開模擬沙盤</button>
          {bid && !state?.finished && (
            <button className="btn btn-sm" disabled={busy} onClick={doAutoplay}>AI 一鍵推演完本局</button>
          )}
          {state && (state.events || []).length > 0 && !ser?.series_winner && (
            <button className="btn btn-sm" disabled={busy} onClick={() => doUndo()}>
              <RotateCcw size={13} strokeWidth={1.75} /> {state.is_peak_duel && state.finished ? "撤回盲選" : "撤回上一手"}
            </button>
          )}
          {ser?.can_undo_game && (
            <button className="btn btn-sm" disabled={busy} onClick={doUndoGame}>↩ 退回上一局</button>
          )}
        </div>

        <BattleSetupExtras
          heroes={meta?.heroes || []}
          recentGames={recentGames}
          busy={busy}
          blueUsedIds={blueUsedIds}
          redUsedIds={redUsedIds}
          setBlueUsedIds={setBlueUsedIds}
          setRedUsedIds={setRedUsedIds}
          replayGameId={replayGameId}
          setReplayGameId={setReplayGameId}
          replayStop={replayStop}
          setReplayStop={setReplayStop}
          onLaunchKpl={startSandbox}
          launchButtonLabel="重開模擬沙盤"
        />
        </div>
        {msg && <div className="error-box" style={{ marginTop: 10 }}>{msg}</div>}
      </div>

      {/* 主舞台：共用 KPL 官方轉播級 BP 面板 */}
      {state && (
        <KplDraftBoard
          state={state}
          heroesMeta={meta?.heroes || []}
          mode="sandbox"
          busy={busy}
          myTurn={!state.finished}
          sugg={sugg}
          onMove={doMove}
          onAuto={doAutoStep}
          onAutoplay={doAutoplay}
          onLoadSugg={loadSugg}
          onUndo={doUndo}
          onUndoGame={doUndoGame}
        />
      )}

      {/* 全局 BP 進入下一局快捷區 */}
      {state?.finished && ser && ser.format !== "single" && !ser.series_winner && (
        <div className="card" style={{ borderColor: "var(--accent)" }}>
          <h2>🔄 全局 BP 沙盤：指定第 {ser.game_no} 局勝方與敗方選邊，推演第 {ser.game_no + 1} 局</h2>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => doNextGame("B", "R")}>
              設 紅贏藍輸 → 藍續執藍 開 G{ser.game_no + 1}
            </button>
            <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => doNextGame("R", "B")}>
              設 藍贏紅輸 → 紅續執紅 開 G{ser.game_no + 1}
            </button>
            <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame("B", "B")}>
              設 藍贏紅輸 → 紅改搶藍 開 G{ser.game_no + 1}
            </button>
            <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame("R", "R")}>
              設 紅贏藍輸 → 藍改換紅 開 G{ser.game_no + 1}
            </button>
          </div>
        </div>
      )}

      {/* 實時逐手勝率走勢 + AI 陣容診斷與換將試算 */}
      {state && (
        <div className="grid g2">
          <div className="card mb0">
            <h2 style={{ marginBottom: 6 }}>📈 逐手 BP 勝率走勢</h2>
            {curve.length >= 2 ? (
              <Chart option={curveOption} height={190} />
            ) : (
              <div className="empty" style={{ padding: 28 }}>紅藍雙方各自完成第 1 個 Pick 後顯示逐手勝率波動</div>
            )}
          </div>

          <div className="card mb0">
            <h2 style={{ marginBottom: 6 }}>🧠 即時陣容診斷與替換建議</h2>
            {!diag ? (
              <div className="empty" style={{ padding: 28 }}>雙方選入英雄後即時顯示陣容特徵與優化替換建議</div>
            ) : (
              <>
                <div className="stack" style={{ marginBottom: 10 }}>
                  {(diag.summary || []).map((s: string, i: number) => (
                    <div key={i} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--accent)" }}>{s}</div>
                  ))}
                </div>
                {diag.swap_suggestions?.length > 0 && (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>換出</th><th>建議換入</th><th className="num">新藍方勝率</th><th className="num">增幅</th></tr></thead>
                      <tbody>
                        {diag.swap_suggestions.slice(0, 4).map((s: any, i: number) => (
                          <tr key={i}>
                            <td className="small">{s.out}</td>
                            <td className="small">
                              <span className="hero-inline">
                                <HeroIcon name={s.in} size={18} />
                                <b>{s.in}</b>
                              </span>
                            </td>
                            <td className="num small">{fmtPct(s.projected_blue)}</td>
                            <td className="num small" style={{ color: (s.delta ?? 0) > 0 ? "var(--green)" : "var(--red)" }}>
                              {(s.delta ?? 0) > 0 ? "+" : ""}{fmtNum((s.delta ?? 0) * 100, 1)}pp
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
