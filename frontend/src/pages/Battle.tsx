import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Settings2, Zap, ArrowRight, RotateCcw } from "lucide-react";
import { del, get, post, fmtPct } from "../api";
import { useAuth } from "../AuthContext";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import KplDraftBoard from "../components/KplDraftBoard";
import BattleSetupExtras, { KplLaunchOptions } from "../components/BattleSetupExtras";
import { HeroIcon } from "../HeroIcon";

export default function Battle() {
  const { user } = useAuth();
  const [sp] = useSearchParams();
  const [meta, setMeta] = useState<any>(null);
  const [recentGames, setRecentGames] = useState<any[]>([]);
  const [bid, setBid] = useState("");
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sugg, setSugg] = useState<any>(null);
  const [diff, setDiff] = useState("master");
  const [oppDiff, setOppDiff] = useState("master");
  const [playerSide, setPlayerSide] = useState("B");
  const [seriesFmt, setSeriesFmt] = useState<"single" | "bo5" | "bo7">("bo5");
  const [blueTeam, setBlueTeam] = useState("");
  const [redTeam, setRedTeam] = useState("");
  const [replayGameId, setReplayGameId] = useState(sp.get("replay") || "");
  const [replayStop, setReplayStop] = useState(10);
  const [blueUsedIds, setBlueUsedIds] = useState<number[]>([]);
  const [redUsedIds, setRedUsedIds] = useState<number[]>([]);
  const [autoRecordResult, setAutoRecordResult] = useState<"" | "unknown" | "win" | "lose">("");
  const [judgeWinner, setJudgeWinner] = useState<"unset" | "auto" | "B" | "R">("unset");
  const [sidePreview, setSidePreview] = useState<any>(null);
  const [peakDraft, setPeakDraft] = useState<number[]>([]);
  const [aiLivePlaying, setAiLivePlaying] = useState(true);
  const [setupOpen, setSetupOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 780));
  const autoRunningRef = useRef(false);
  const syncedRecordRef = useRef<string>("");
  const savedRecordIdRef = useRef<Record<string, number>>({});

  useEffect(() => {
    get("/api/meta").then(setMeta).catch(() => {});
    get("/api/games?limit=120").then(d => setRecentGames((d.games || []).filter((g: any) => g.has_order))).catch(() => {});
  }, []);

  const heroNames: Record<number, string> = useMemo(() => {
    if (!meta) return {};
    const m: Record<number, string> = {};
    meta.heroes.forEach((h: any) => { m[h.hero_id] = h.hero_name; });
    return m;
  }, [meta]);

  const newBattle = async (kplOpts?: KplLaunchOptions) => {
    setBusy(true); setMsg(""); setSugg(null); setAutoRecordResult(""); setSidePreview(null);
    syncedRecordRef.current = "";
    savedRecordIdRef.current = {};
    setJudgeWinner(playerSide === "none" ? "auto" : "unset");
    setPeakDraft([]);
    try {
      const bName = blueTeam || (playerSide === "B" ? "我方戰隊" : playerSide === "R" ? "對手 AI" : "AI 一隊");
      const rName = redTeam || (playerSide === "R" ? "我方戰隊" : playerSide === "B" ? "對手 AI" : "AI 二隊");
      const r = await post("/api/battle/new", {
        player_side: playerSide, ai_difficulty: diff, opponent_difficulty: oppDiff,
        series_format: seriesFmt,
        blue_team: bName, red_team: rName,
        blue_used_ids: blueUsedIds,
        red_used_ids: redUsedIds,
        replay_game_id: kplOpts?.replayGameId || null,
        replay_mode: kplOpts?.replayMode || "branch",
        replay_stop_step: kplOpts?.replayMode === "branch" ? kplOpts.stopStep : null,
        next_blue_team: kplOpts?.nextBlueTeam || null,
      });
      setBid(r.battle_id); setState(r);
      setAiLivePlaying(true);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  // URL ?replay=<id> 自動載入歷史重演
  useEffect(() => {
    const rid = sp.get("replay");
    if (rid && meta && !bid) {
      setReplayGameId(rid);
      newBattle({ replayGameId: rid, replayMode: "branch", stopStep: 10 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, meta]);

  // 局末自動載入「敗方選邊預覽」（BO5/BO7 用；人機對戰須先判定勝方才顯示）
  useEffect(() => {
    const humanMode = state?.player_side === "B" || state?.player_side === "R";
    if (!bid || !state?.finished || state?.series?.format === "single" || state?.series?.series_winner) {
      setSidePreview(null);
      return;
    }
    if (humanMode && judgeWinner === "unset") {
      setSidePreview(null);
      return;
    }
    const qs = judgeWinner === "auto" || judgeWinner === "unset" ? "" : `?winner_side=${judgeWinner}`;
    get(`/api/battle/${bid}/side-preview${qs}`).then(setSidePreview).catch(() => setSidePreview(null));
  }, [bid, state?.finished, state?.player_side, state?.series?.game_no, state?.series?.format, state?.series?.series_winner, judgeWinner]);

  // 人機模式 & AI vs AI 逐步直播模式：自動一步一步推進 BP（第 7 局巔峰對決交由盲選或自動開牌）
  useEffect(() => {
    if (!bid || !state || state.finished || autoRunningRef.current) return;
    const isAiVsAi = state.player_side === "none";
    if (isAiVsAi && !aiLivePlaying) return;
    if (state.is_peak_duel) {
      if (!isAiVsAi) return;
      const tPeak = setTimeout(async () => {
        if (autoRunningRef.current) return;
        autoRunningRef.current = true;
        setBusy(true); setMsg("");
        try {
          const r = await post(`/api/battle/${bid}/autoplay?difficulty=${state.ai_difficulty || diff}&opponent=${state.opponent_difficulty || oppDiff}`, {});
          setState(r);
          setSugg(null);
        } catch (e: any) { setMsg(e.message); }
        finally { setBusy(false); autoRunningRef.current = false; }
      }, 950);
      return () => clearTimeout(tPeak);
    }
    const st = state.current_step;
    if (!st) return;
    if (!isAiVsAi && st.side === state.player_side) return;
    const delayMs = isAiVsAi ? 650 : 320;
    const stepDiff = isAiVsAi
      ? (st.side === "B" ? (state.ai_difficulty || diff) : (state.opponent_difficulty || oppDiff))
      : (state.opponent_difficulty || oppDiff);
    const timer = setTimeout(async () => {
      if (autoRunningRef.current) return;
      autoRunningRef.current = true;
      setBusy(true); setMsg("");
      try {
        const r = await post(`/api/battle/${bid}/auto`, {
          side: st.side,
          difficulty: stepDiff,
        });
        setState(r);
        setSugg(null);
      } catch (e: any) {
        setMsg(e.message);
      } finally {
        setBusy(false);
        autoRunningRef.current = false;
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [bid, state, aiLivePlaying, diff, oppDiff]);

  const doMove = async (heroId: number) => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    setBusy(true); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/move`, { side: st.side, hero_id: heroId });
      setState(r);
      setSugg(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const doAuto = async () => {
    if (!bid || !state || busy) return;
    const st = state.current_step;
    if (!st) return;
    setBusy(true); setMsg("");
    try {
      const useDiff = state.player_side === "none"
        ? (st.side === "B" ? diff : oppDiff)
        : (st.side === state.player_side ? diff : oppDiff);
      const r = await post(`/api/battle/${bid}/auto`, { side: st.side, difficulty: useDiff });
      setState(r);
      setSugg(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const doUndo = async (customSteps?: number) => {
    const evs = state?.events || [];
    if (!bid || !state || busy || !evs.length) return;
    setAiLivePlaying(false);
    setBusy(true); setMsg("");
    try {
      let steps = 1;
      if (typeof customSteps === "number" && customSteps > 0) {
        steps = customSteps;
      } else if (state.is_peak_duel && state.finished) {
        steps = evs.length;
      } else if (state.player_side !== "none") {
        let lastMyIdx = -1;
        for (let i = evs.length - 1; i >= 0; i--) {
          if (evs[i].side === state.player_side) {
            lastMyIdx = i;
            break;
          }
        }
        steps = lastMyIdx >= 0 ? evs.length - lastMyIdx : 1;
      }
      const curKey = `${bid}#g${state?.series?.game_no || 1}`;
      const existingRecId = savedRecordIdRef.current[curKey];
      const r = await post(`/api/battle/${bid}/undo?steps=${steps}`, {});
      if (existingRecId && !r?.finished) {
        delete savedRecordIdRef.current[curKey];
        syncedRecordRef.current = "";
        setAutoRecordResult("");
        del(`/api/records/${existingRecId}`).catch(() => {});
      }
      setState(r);
      setSugg(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const doUndoGame = async () => {
    if (!bid || !state || busy || !state?.series?.can_undo_game) return;
    setAiLivePlaying(false);
    setBusy(true); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?prev_game=true`, {});
      syncedRecordRef.current = "";
      setAutoRecordResult("");
      setState(r);
      setSugg(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const doAutoplay = async () => {
    if (!bid || busy) return;
    setBusy(true); setMsg("");
    try {
      const bDiff = state?.player_side === "R" ? oppDiff : diff;
      const rDiff = state?.player_side === "R" ? diff : oppDiff;
      const r = await post(`/api/battle/${bid}/autoplay?difficulty=${bDiff}&opponent=${rDiff}`, {});
      setState(r);
      setSugg(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const doNextGame = async (loserChosenSide?: "B" | "R") => {
    if (!bid || busy) return;
    setBusy(true); setMsg(""); setSugg(null); setAutoRecordResult("");
    try {
      const r = await post(`/api/battle/${bid}/next-game`, {
        winner_side: judgeWinner === "auto" || judgeWinner === "unset" ? null : judgeWinner,
        loser_chosen_side: loserChosenSide || null,
      });
      syncedRecordRef.current = "";
      setState(r);
      setJudgeWinner(r?.player_side === "none" ? "auto" : "unset");
      setSidePreview(null);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const loadSugg = async () => {
    if (!bid) return;
    try { setSugg(await get(`/api/battle/${bid}/suggest`)); } catch (e: any) { setMsg(e.message); }
  };

  // 人 vs AI 對戰完局後自動存入「我的 BP 記錄」（AI vs AI 不存入；判勝後自動同步勝負）
  useEffect(() => {
    const humanMode = state?.player_side === "B" || state?.player_side === "R";
    if (!user || !bid || !state?.finished || !humanMode || !meta) {
      if (!state?.finished) setAutoRecordResult("");
      return;
    }
    const gno = state?.series?.game_no || 1;
    const mySideKey = state.player_side as "B" | "R";
    const decidedWinner =
      judgeWinner === "B" || judgeWinner === "R"
        ? judgeWinner
        : (judgeWinner === "auto" && state.live_winrate
            ? ((state.live_winrate.blue_winrate ?? 0.5) >= 0.5 ? "B" : "R")
            : null);
    const resVal: "unknown" | "win" | "lose" = decidedWinner
      ? (decidedWinner === mySideKey ? "win" : "lose")
      : "unknown";
    const recKey = `${bid}#g${gno}`;
    const evs = state.events || [];
    const syncSig = `${recKey}|${resVal}|${evs.map((e: any) => e.hero_id).join(",")}`;
    if (syncedRecordRef.current === syncSig) return;
    syncedRecordRef.current = syncSig;
    const myB = evs.filter((e: any) => e.action === "ban" && e.side === mySideKey).map((e: any) => heroNames[e.hero_id]).filter(Boolean);
    const opB = evs.filter((e: any) => e.action === "ban" && e.side !== mySideKey).map((e: any) => heroNames[e.hero_id]).filter(Boolean);
    const myP = evs.filter((e: any) => e.action === "pick" && e.side === mySideKey).map((e: any) => heroNames[e.hero_id]).filter(Boolean);
    const opP = evs.filter((e: any) => e.action === "pick" && e.side !== mySideKey).map((e: any) => heroNames[e.hero_id]).filter(Boolean);
    post("/api/records", {
      mode: "vs_ai",
      my_side: mySideKey,
      my_team: mySideKey === "B" ? state.blue_team : state.red_team,
      opp_team: mySideKey === "B" ? state.red_team : state.blue_team,
      my_bans: myB, opp_bans: opB,
      my_picks: myP, opp_picks: opP,
      battle_id: recKey,
      difficulty: oppDiff,
      result: resVal,
      note: state?.series?.format && state.series.format !== "single"
        ? `${state.series.format.toUpperCase()} 第 ${gno} 局`
        : "單局人機對戰",
    }).then((rec: any) => {
      if (rec?.id) savedRecordIdRef.current[recKey] = rec.id;
      setAutoRecordResult(resVal);
    }).catch(() => {});
  }, [user, bid, state?.finished, state?.player_side, state?.series?.game_no, state?.events, state?.live_winrate, judgeWinner, meta, heroNames, oppDiff]);

  const cur = state?.current_step;
  const myTurn = cur && cur.side === state?.player_side && state?.player_side !== "none";
  const aiThinking = cur && !state?.finished && (
    (state?.player_side !== "none" && cur.side !== state?.player_side) ||
    (state?.player_side === "none" && aiLivePlaying)
  );

  const submitPeak = async (heroIds: number[]) => {
    setBusy(true); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/peak-submit`, {
        hero_ids: heroIds, opponent_difficulty: oppDiff,
      });
      setState(r); setPeakDraft([]);
    } catch (e: any) { setMsg(e.message); }
    finally { setBusy(false); }
  };

  const curve = state?.winrate_curve || [];
  const curveOption = useMemo(() => ({
    tooltip: {
      ...tooltipStyle, trigger: "axis",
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
      type: "line", smooth: true, symbolSize: 7,
      data: curve.map((c: any) => c.blue_winrate),
      lineStyle: { color: "#3d7eff", width: 2.5 },
      itemStyle: { color: (p: any) => (curve[p.dataIndex]?.side === "B" ? "#3d7eff" : "#ff5577") },
      markLine: { silent: true, symbol: "none", lineStyle: { color: "#61708a", type: "dashed" }, label: { formatter: "50%", color: "#93a1b5", fontSize: 10 }, data: [{ yAxis: 0.5 }] },
    }],
  }), [curve]);

  const ser = state?.series;
  const seqSteps = state?.sequence || [];
  const isHumanVsAi = state?.player_side === "B" || state?.player_side === "R";

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 4 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>AI 對戰</h1>
          <div className="muted small">
            支援單局 / BO5 / BO7 全局 BP（含第 7 局盲選巔峰對決）與 AI 敗方選邊預測。
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {state?.engine_info?.available && (
            <span className="pill pill-green"><Zap size={12} strokeWidth={2} /> {state.engine_info.engine}</span>
          )}
          <Link to="/draft" className="btn btn-sm">雙邊模擬 BP 沙盤 <ArrowRight size={13} /></Link>
        </div>
      </div>

      <div className="card setup-card" style={{ marginTop: 12 }}>
        <div className="row-between setup-mobile-bar">
          <button
            type="button"
            className="btn btn-sm setup-toggle-btn"
            onClick={() => setSetupOpen(o => !o)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, overflow: "hidden", textOverflow: "ellipsis" }}>
              <Settings2 size={14} strokeWidth={1.75} /> 對局設定（{seriesFmt.toUpperCase()} · {playerSide === "B" ? "我藍" : playerSide === "R" ? "我紅" : "AI對戰"}）
            </span>
            <span>{setupOpen ? "▴" : "▾"}</span>
          </button>
          <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => { newBattle(); if (window.innerWidth <= 780) setSetupOpen(false); }}>開始新局</button>
        </div>
        <div className={`setup-body${setupOpen ? " open" : ""}`}>
        <div className="row setup-controls" style={{ marginBottom: 10 }}>
          <select value={seriesFmt} onChange={e => setSeriesFmt(e.target.value as any)}>
            <option value="single">單局模式</option>
            <option value="bo5">BO5 全局 BP（先 3 勝 + 敗方選邊）</option>
            <option value="bo7">BO7 全局 BP（先 4 勝 + 巔峰對決）</option>
          </select>
          <select value={playerSide} onChange={e => setPlayerSide(e.target.value)}>
            <option value="B">我首局打藍方</option>
            <option value="R">我首局打紅方</option>
            <option value="none">AI vs AI 逐步直播演示</option>
          </select>
          <select value={diff} onChange={e => setDiff(e.target.value)}>
            <option value="master">{playerSide === "none" ? "藍方 AI" : "我方 AI 助手"}：Master（戰術博弈）</option>
            <option value="hard">{playerSide === "none" ? "藍方 AI" : "我方 AI 助手"}：Hard（前瞻）</option>
            <option value="normal">{playerSide === "none" ? "藍方 AI" : "我方 AI 助手"}：Normal</option>
            <option value="easy">{playerSide === "none" ? "藍方 AI" : "我方 AI 助手"}：Easy</option>
          </select>
          <select value={oppDiff} onChange={e => setOppDiff(e.target.value)}>
            <option value="master">{playerSide === "none" ? "紅方 AI" : "對手 AI"}：Master（戰術博弈）</option>
            <option value="hard">{playerSide === "none" ? "紅方 AI" : "對手 AI"}：Hard</option>
            <option value="normal">{playerSide === "none" ? "紅方 AI" : "對手 AI"}：Normal</option>
            <option value="easy">{playerSide === "none" ? "紅方 AI" : "對手 AI"}：Easy</option>
          </select>
          <select value={blueTeam} onChange={e => setBlueTeam(e.target.value)}>
            <option value="">首局藍方戰隊（不限）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={redTeam} onChange={e => setRedTeam(e.target.value)}>
            <option value="">首局紅方戰隊（不限）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="btn btn-primary hide-sm" disabled={busy} onClick={() => newBattle()}>開始新局</button>
        </div>

        <div className="row" style={{ gap: 8 }}>
          {state && !state.finished && state.player_side === "none" && (
            <button
              className={`btn btn-sm ${aiLivePlaying ? "" : "btn-primary"}`}
              onClick={() => setAiLivePlaying(v => !v)}
            >
              {aiLivePlaying ? "⏸ 暫停觀戰" : "▶ 繼續 AI 逐步直播"}
            </button>
          )}
          {state && !state.finished && (
            <>
              <button className="btn btn-sm" disabled={busy} onClick={() => { setAiLivePlaying(false); doAuto(); }}>AI 走這步</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => { setAiLivePlaying(false); loadSugg(); }}><Zap size={13} strokeWidth={1.75} /> 參謀建議</button>
            </>
          )}
          {state && (state.events || []).length > 0 && !ser?.series_winner && (
            <button className="btn btn-sm" disabled={busy} onClick={() => doUndo()}>
              <RotateCcw size={13} strokeWidth={1.75} /> {state.is_peak_duel && state.finished
                ? "撤回盲選重選"
                : state.player_side !== "none"
                ? "撤回我方上一手"
                : "撤回上一手"}
            </button>
          )}
          {ser?.can_undo_game && (
            <button className="btn btn-sm" disabled={busy} onClick={doUndoGame}>
              ↩ 退回上一局
            </button>
          )}
          {bid && !state?.finished && (
            <button className="btn btn-sm" disabled={busy} onClick={doAutoplay}>⏭ 瞬間跑完本局</button>
          )}
          {state?.finished && isHumanVsAi && !user && (
            <Link to="/login" className="small muted">登入後人機對戰將自動記入我的記錄</Link>
          )}
          {state?.finished && isHumanVsAi && autoRecordResult && (
            <span className="pill pill-green">
              📒 已自動記入我的記錄（{autoRecordResult === "win" ? "勝" : autoRecordResult === "lose" ? "負" : "待判勝"}）
            </span>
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
          onLaunchKpl={newBattle}
        />
        </div>
        {msg && <div className="error-box" style={{ marginTop: 10 }}>{msg}</div>}
      </div>

      {!state && <div className="empty">選好賽制與戰隊後按「開始新局」開始對戰</div>}

      {state && (
        <>
          {/* 系列賽敗方選邊決策提示橫幅（頂部全局進度與比分已交由 KPL 舞台呈現） */}
          {ser && ser.format !== "single" && (ser.last_side_decision || ser.series_winner) && (
            <div className="card card-tight" style={{ background: "color-mix(in srgb, var(--accent) 8%, var(--bg-card))" }}>
              <div className="row-between">
                <div className="row" style={{ gap: 10 }}>
                  <span className="pill pill-accent">{ser.format.toUpperCase()} 全局 BP · 第 {ser.game_no} 局</span>
                  {state.is_peak_duel && <span className="pill pill-amber">🔥 巔峰對決（無 Ban 盲選）</span>}
                  {ser.series_winner && <span className="pill pill-green">🏆 系列賽勝方：{ser.series_winner}</span>}
                </div>
                {ser.last_side_decision && (
                  <div className="small">
                    <b>🔄 上局敗方選邊（{ser.last_side_decision.decided_by === "human" ? "玩家親選" : "敗方選邊系統決策"}）：</b>
                    {ser.last_side_decision.loser_team} 選{" "}
                    <b style={{ color: ser.last_side_decision.chosen_side === "B" ? "var(--blue)" : "var(--red)" }}>
                      {ser.last_side_decision.chosen_side === "B" ? "🔵 藍方" : "🔴 紅方"}
                    </b>
                    {(!isHumanVsAi || state.finished) && `（藍 ${ser.last_side_decision.blue_prob}% / 紅 ${ser.last_side_decision.red_prob}% · ${ser.last_side_decision.reason}）`}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* KPL 官方轉播級 BP 舞台 */}
          <KplDraftBoard
            state={state}
            heroesMeta={meta?.heroes || []}
            mode="vs_ai"
            busy={busy}
            myTurn={!!myTurn}
            aiThinking={!!aiThinking}
            sugg={sugg}
            peakDraft={peakDraft}
            setPeakDraft={setPeakDraft}
            onMove={doMove}
            onPeakSubmit={submitPeak}
            onAuto={doAuto}
            onAutoplay={doAutoplay}
            onUndo={doUndo}
            onUndoGame={doUndoGame}
            hideWinrate={isHumanVsAi && !state.finished}
            undoLabel={state.player_side !== "none" ? "↩ 撤回我方上一手" : "↩ 撤回上一手"}
          />

          {/* 實時勝率走勢圖（對戰期間人機隱藏，選完 10 人陣容後即時解鎖） */}
          {(!isHumanVsAi || state.finished) && state.live_winrate && (
            <div className="card">
              <div className="row-between" style={{ marginBottom: 4 }}>
                <div className="stat-label">本局 BP 逐手勝率走勢（{state.live_winrate.mode === "team" ? "含戰隊因子" : "純 BP"}）</div>
                <div className="small mute2">{state.live_winrate.verdict_text}</div>
              </div>
              {curve.length >= 2 ? <Chart option={curveOption} height={155} /> : <div className="empty" style={{ padding: 20 }}>雙方皆有選角後顯示走勢</div>}
            </div>
          )}

          {/* 單局結束 · 人工判定勝負 */}
          {state.finished && (!ser || ser.format === "single") && (
            <div className="card" style={{ borderColor: "var(--accent)" }}>
              <h2>⚔️ 本局結束 · 人工判定勝負</h2>
              <div className="row" style={{ gap: 8 }}>
                <span className="small mute2">請判定本局勝方：</span>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "B" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("B")}
                >
                  🔵 藍方勝（{state.blue_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "R" ? "btn-danger" : ""}`}
                  onClick={() => setJudgeWinner("R")}
                >
                  🔴 紅方勝（{state.red_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "auto" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("auto")}
                >
                  🤖 按模型結果（偏向 {((state.live_winrate?.blue_winrate ?? 0.5) >= 0.5) ? state.blue_team : state.red_team}）
                </button>
              </div>
              {(judgeWinner === "B" || judgeWinner === "R") && (
                <div className="small muted" style={{ marginTop: 8 }}>
                  已人工判定本局勝方為：
                  <b style={{ color: judgeWinner === "B" ? "var(--blue)" : "var(--red)" }}>
                    {judgeWinner === "B" ? `🔵 ${state.blue_team}` : `🔴 ${state.red_team}`}
                  </b>
                  {user && isHumanVsAi ? "（已自動同步勝負結果至我的記錄）" : ""}
                </div>
              )}
            </div>
          )}

          {/* 局末結算 + 人工判定勝負 + 敗方選邊進入下一局（BO5/BO7） */}
          {state.finished && ser && ser.format !== "single" && !ser.series_winner && (
            <div className="card" style={{ borderColor: "var(--accent)" }}>
              <h2>⚔️ 第 {ser.game_no} 局結束 · 結算與敗方選邊</h2>
              <div className="row" style={{ gap: 8, marginBottom: 12 }}>
                <span className="small mute2">本局勝方判定：</span>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "B" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("B")}
                >
                  🔵 藍方勝（{state.blue_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "R" ? "btn-danger" : ""}`}
                  onClick={() => setJudgeWinner("R")}
                >
                  🔴 紅方勝（{state.red_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "auto" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("auto")}
                >
                  {`🤖 模型判勝（偏向 ${((state.live_winrate?.blue_winrate ?? 0.5) >= 0.5) ? state.blue_team : state.red_team}）`}
                </button>
              </div>

              {isHumanVsAi && judgeWinner === "unset" ? (
                <div className="small mute2" style={{ padding: "10px 12px", background: "var(--bg-soft)", borderRadius: 10 }}>
                  👆 請先選擇本局勝方（🔵 藍方勝 / 🔴 紅方勝 / 🤖 模型判勝），系統才會揭曉敗方選邊權與進入第 {ser.game_no + 1} 局。
                </div>
              ) : (
                <>
                  {sidePreview && (
                    <div style={{ padding: 12, background: "var(--bg-soft)", borderRadius: 10, marginBottom: 12 }}>
                      <div className="row-between" style={{ marginBottom: 6 }}>
                        <b>
                          🔄 敗方選邊權：{sidePreview.loser_team}
                          {sidePreview.loser_is_human ? "（輪到你選邊！）" : "（AI 將使用敗方選邊策略自動選邊）"}
                        </b>
                        <span className="pill pill-accent">模型預測：{sidePreview.prediction.pick === "blue" ? "🔵 藍方" : "🔴 紅方"}</span>
                      </div>
                      <div className="small" style={{ marginBottom: 6 }}>
                        🔵 選藍機率 <b>{sidePreview.prediction.blue_prob}%</b> vs 🔴 選紅機率 <b>{sidePreview.prediction.red_prob}%</b>
                      </div>
                      <div className="small mute2">{sidePreview.prediction.reason}</div>
                    </div>
                  )}

                  <div className="row">
                    {sidePreview?.loser_is_human ? (
                      <>
                        <button className="btn btn-primary" disabled={busy} onClick={() => doNextGame("B")}>
                          🔵 我選藍方（先手）開下一局
                        </button>
                        <button className="btn btn-danger" disabled={busy} onClick={() => doNextGame("R")}>
                          🔴 我選紅方（後手）開下一局
                        </button>
                        <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame()}>
                          讓敗方選邊模型代我選
                        </button>
                      </>
                    ) : (
                      <button className="btn btn-primary" disabled={busy} onClick={() => doNextGame()}>
                        🤖 結算並由 AI 用敗方選邊模型開第 {ser.game_no + 1} 局 →
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}



          {/* 系列賽歷史局紀錄 */}
          {ser?.games_history?.length > 0 && (
            <div className="card">
              <h2>本系列賽對局紀錄</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>局次</th><th>藍方</th><th>紅方</th><th>勝方</th>
                      <th className="num">模型勝率（藍 / 紅）</th>
                      <th>藍方陣容</th><th>紅方陣容</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ser.games_history.map((gh: any) => {
                      const bwr = gh.blue_winrate;
                      const rwr = bwr != null ? (1 - bwr) : null;
                      return (
                      <tr key={gh.game_no}>
                        <td style={{ whiteSpace: "nowrap" }}>第 {gh.game_no} 局 {gh.is_peak_duel ? "🔥" : ""}</td>
                        <td><span className="pill pill-blue">{gh.blue_team}</span></td>
                        <td><span className="pill pill-red">{gh.red_team}</span></td>
                        <td style={{ whiteSpace: "nowrap" }}><b>{gh.winner_team}</b></td>
                        <td className="num mono small" style={{ whiteSpace: "nowrap" }}>
                          {bwr != null ? (
                            <>
                              <span style={{ color: "var(--blue)", fontWeight: bwr >= 0.5 ? 800 : 500 }}>{fmtPct(bwr)}</span>
                              <span className="mute2"> : </span>
                              <span style={{ color: "var(--red)", fontWeight: (rwr ?? 0) > 0.5 ? 800 : 500 }}>{fmtPct(rwr)}</span>
                            </>
                          ) : "—"}
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4, minWidth: 165 }}>
                            {(gh.blue_picks || []).map((h: string) => (
                              <span key={h} className="chip pick-b sm" style={{ gap: 4, whiteSpace: "nowrap" }}>
                                <HeroIcon name={h} size={16} />{h}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4, minWidth: 165 }}>
                            {(gh.red_picks || []).map((h: string) => (
                              <span key={h} className="chip pick-r sm" style={{ gap: 4, whiteSpace: "nowrap" }}>
                                <HeroIcon name={h} size={16} />{h}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
