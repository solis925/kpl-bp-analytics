import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, BrainCircuit, ChevronDown, ChevronUp, Flame, ImageDown, Loader2, RotateCcw, Settings2, TrendingUp, Trophy, Undo2, Users } from "lucide-react";
import { get, post, fmtNum, fmtPct } from "../api";
import { exportBpPosterPng, getCurrentBpTheme, type BpPosterHeroMeta } from "../utils/bpPosterExport";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import KplDraftBoard from "../components/KplDraftBoard";
import BattleSetupExtras, { KplLaunchOptions } from "../components/BattleSetupExtras";
import RosterPicker, { EMPTY_ROSTER, buildBoardRosters, getTeamDefaultRoster, toApiPlayers, useRosters, useTeamRosterState } from "../components/RosterPicker";
import { TeamBadge } from "../components/TeamBadge";
import { HeroIcon } from "../HeroIcon";

export default function DraftSandbox() {
  const [sp] = useSearchParams();
  const [meta, setMeta] = useState<any>(null);
  const [recentGames, setRecentGames] = useState<any[]>([]);
  const [bid, setBid] = useState("");
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [suggLoading, setSuggLoading] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [sugg, setSugg] = useState<any>(null);
  const [diag, setDiag] = useState<any>(null);

  const [seriesFmt, setSeriesFmt] = useState<"single" | "bo5" | "bo7">("bo5");
  const { rosters, loading: rostersLoading } = useRosters();
  const {
    blueTeam, setBlueTeam, setBlueTeamRaw,
    redTeam, setRedTeam, setRedTeamRaw,
    rosterEnabled, setRosterEnabled, setRosterEnabledRaw, manualOffRef,
    bluePlayers, setBluePlayers,
    redPlayers, setRedPlayers,
  } = useTeamRosterState(rosters);
  const [activeSlots, setActiveSlots] = useState<{ slotA: string[]; slotB: string[]; enabled: boolean }>({
    slotA: [...EMPTY_ROSTER],
    slotB: [...EMPTY_ROSTER],
    enabled: false,
  });
  const [replayGameId, setReplayGameId] = useState(sp.get("replay") || "");
  const [replayStop, setReplayStop] = useState(10);
  const [blueUsedIds, setBlueUsedIds] = useState<number[]>([]);
  const [redUsedIds, setRedUsedIds] = useState<number[]>([]);
  const [setupOpen, setSetupOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 780));
  const [exportingPoster, setExportingPoster] = useState(false);
  const sandboxGenRef = useRef(0);
  const diagGenRef = useRef(0);

  const heroNames: Record<number, string> = useMemo(() => {
    const m: Record<number, string> = {};
    (meta?.heroes || []).forEach((h: any) => { m[h.hero_id] = h.hero_name; });
    return m;
  }, [meta]);

  const heroMetaMap: Record<string, BpPosterHeroMeta> = useMemo(() => {
    const m: Record<string, BpPosterHeroMeta> = {};
    (meta?.heroes || []).forEach((h: any) => {
      const item: BpPosterHeroMeta = { hero_id: Number(h.hero_id), hero_name: h.hero_name, lane: h.lane };
      if (h.hero_name) m[h.hero_name] = item;
      m[String(h.hero_id)] = item;
    });
    return m;
  }, [meta]);

  const boardRosters = useMemo(() => {
    const bt = state?.blue_team || blueTeam;
    const rt = state?.red_team || redTeam;
    if (state) {
      const flipped = state.series?.blue_slot === "B";
      const bp = flipped ? activeSlots.slotB : activeSlots.slotA;
      const rp = flipped ? activeSlots.slotA : activeSlots.slotB;
      return buildBoardRosters(bt, rt, bp, rp, activeSlots.enabled);
    }
    return buildBoardRosters(bt, rt, bluePlayers, redPlayers, rosterEnabled);
  }, [state, blueTeam, redTeam, bluePlayers, redPlayers, rosterEnabled, activeSlots]);

  useEffect(() => {
    let cancelled = false;
    get("/api/meta").then(d => { if (!cancelled) setMeta(d); }).catch(() => {});
    get("/api/games?limit=120").then(d => {
      if (!cancelled) setRecentGames((d.games || []).filter((g: any) => g.has_order));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const startSandbox = async (kplOpts?: KplLaunchOptions) => {
    const myGen = ++sandboxGenRef.current;
    setBusy(true);
    setBusyLabel("載入模擬沙盤中");
    setMsg("");
    setSugg(null);
    setSuggLoading(false);
    setDiag(null);
    try {
      const bpPayload = rosterEnabled ? toApiPlayers(bluePlayers) : null;
      const rpPayload = rosterEnabled ? toApiPlayers(redPlayers) : null;
      const r = await post("/api/battle/new", {
        player_side: "both",
        ai_difficulty: "master",
        opponent_difficulty: "master",
        series_format: seriesFmt,
        blue_team: blueTeam || "藍方",
        red_team: redTeam || "紅方",
        ...(bpPayload ? { blue_players: bpPayload } : {}),
        ...(rpPayload ? { red_players: rpPayload } : {}),
        blue_used_ids: blueUsedIds,
        red_used_ids: redUsedIds,
        replay_game_id: kplOpts?.replayGameId || null,
        replay_mode: kplOpts?.replayMode || "branch",
        replay_stop_step: kplOpts?.replayMode === "branch" ? kplOpts.stopStep : null,
        next_blue_team: kplOpts?.nextBlueTeam || null,
      });
      if (myGen !== sandboxGenRef.current) return;
      setBid(r.battle_id);
      setState(r);
      if (kplOpts) {
        const nextBt = r.blue_team && r.blue_team !== "藍方" ? r.blue_team : "";
        const nextRt = r.red_team && r.red_team !== "紅方" ? r.red_team : "";
        const nextBp = nextBt ? getTeamDefaultRoster(rosters, nextBt) : [...EMPTY_ROSTER];
        const nextRp = nextRt ? getTeamDefaultRoster(rosters, nextRt) : [...EMPTY_ROSTER];
        const nextOn = !manualOffRef.current && (nextBp.some(Boolean) || nextRp.some(Boolean));
        if (nextBt) {
          setBlueTeamRaw(nextBt);
          setBluePlayers(nextBp);
        }
        if (nextRt) {
          setRedTeamRaw(nextRt);
          setRedPlayers(nextRp);
        }
        if (nextOn) setRosterEnabledRaw(true);
        setActiveSlots({ slotA: nextBp, slotB: nextRp, enabled: nextOn });
      } else {
        setActiveSlots({ slotA: [...bluePlayers], slotB: [...redPlayers], enabled: rosterEnabled });
      }
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  // 若重演在 rosters 就緒前開局，待 rosters 就緒自動補齊 5 人首發（含看板固定 5 格槽位）
  useEffect(() => {
    if (!rosters || !state || activeSlots.enabled || manualOffRef.current) return;
    const bt = state.blue_team && state.blue_team !== "藍方" ? state.blue_team : "";
    const rt = state.red_team && state.red_team !== "紅方" ? state.red_team : "";
    if (!bt && !rt) return;
    const nextBp = bt ? getTeamDefaultRoster(rosters, bt) : [...EMPTY_ROSTER];
    const nextRp = rt ? getTeamDefaultRoster(rosters, rt) : [...EMPTY_ROSTER];
    if (!nextBp.some(Boolean) && !nextRp.some(Boolean)) return;
    if (bt) setBluePlayers(nextBp);
    if (rt) setRedPlayers(nextRp);
    setRosterEnabledRaw(true);
    setActiveSlots({ slotA: nextBp, slotB: nextRp, enabled: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosters, state?.battle_id]);

  // 初次進入自動開一局沙盤（若帶 ?replay= 則載入歷史賽事分支，待 rosters 就緒再啟動）
  useEffect(() => {
    if (!meta || bid || rostersLoading) return;
    const rid = sp.get("replay");
    if (rid) {
      setReplayGameId(rid);
      startSandbox({ replayGameId: rid, replayMode: "branch", stopStep: 10 });
    } else {
      startSandbox();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, rostersLoading]);

  // 雙方各至少有 1 位 Pick 時自動取得陣容診斷與換將建議
  const stateBluePlayersKey = (state?.blue_players || []).join(",");
  const stateRedPlayersKey = (state?.red_players || []).join(",");
  useEffect(() => {
    if (!state || !meta) {
      setDiag(null);
      return;
    }
    const bNames = (state.picks?.B || []).map((id: number) => heroNames[id]).filter(Boolean);
    const rNames = (state.picks?.R || []).map((id: number) => heroNames[id]).filter(Boolean);
    if (!bNames.length || !rNames.length) {
      setDiag(null);
      setDiagLoading(false);
      return;
    }
    const ac = new AbortController();
    const myGen = ++diagGenRef.current;
    setDiagLoading(true);
    const bt = state.blue_team && state.blue_team !== "藍方" ? state.blue_team : null;
    const rt = state.red_team && state.red_team !== "紅方" ? state.red_team : null;
    const bpPayload = (state.blue_players || []).length ? state.blue_players : null;
    const rpPayload = (state.red_players || []).length ? state.red_players : null;
    post("/api/advisor/diagnose", {
      blue: bNames,
      red: rNames,
      blue_team: bt,
      red_team: rt,
      ...(bpPayload ? { blue_players: bpPayload } : {}),
      ...(rpPayload ? { red_players: rpPayload } : {}),
    }, { signal: ac.signal })
      .then(d => { if (myGen === diagGenRef.current && !ac.signal.aborted) setDiag(d); })
      .catch(e => { if (myGen === diagGenRef.current && !ac.signal.aborted && e?.name !== "AbortError") setDiag(null); })
      .finally(() => { if (myGen === diagGenRef.current && !ac.signal.aborted) setDiagLoading(false); });
    return () => ac.abort();
  }, [bid, state?.events?.length, state?.blue_team, state?.red_team, stateBluePlayersKey, stateRedPlayersKey, meta, heroNames]);

  const doMove = async (heroId: number) => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    const myGen = sandboxGenRef.current;
    setBusy(true);
    setBusyLabel("鎖定操作中");
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/move`, { side: st.side, hero_id: heroId });
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  const doAutoStep = async () => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    const myGen = sandboxGenRef.current;
    setBusy(true);
    setBusyLabel(st.hand >= 19 ? "AI 深度思考中" : "AI 思考中");
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/auto`, { side: st.side, difficulty: "master" });
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  const doAutoplay = async () => {
    if (!bid || busy) return;
    const myGen = sandboxGenRef.current;
    setBusy(true);
    setBusyLabel(state?.is_peak_duel ? "巔峰對決開牌中" : "AI 推演本局中");
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/autoplay?difficulty=master&opponent=master`, {});
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  const doUndo = async (customSteps?: number) => {
    const evs = state?.events || [];
    if (!bid || !state || busy || !evs.length) return;
    const myGen = sandboxGenRef.current;
    const steps = typeof customSteps === "number" && customSteps > 0
      ? customSteps
      : (state.is_peak_duel && state.finished ? evs.length : 1);
    setBusy(true);
    setBusyLabel("撤回中");
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?steps=${steps}`, {});
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  const doUndoGame = async () => {
    if (!bid || !state || busy || !state?.series?.can_undo_game) return;
    const myGen = sandboxGenRef.current;
    setBusy(true);
    setBusyLabel("撤回中");
    setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?prev_game=true`, {});
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
    }
  };

  const loadSugg = async () => {
    if (!bid || suggLoading) return;
    const myGen = sandboxGenRef.current;
    setSuggLoading(true);
    setMsg("");
    try {
      const d = await get(`/api/battle/${bid}/suggest`);
      if (myGen === sandboxGenRef.current) setSugg(d);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) setSuggLoading(false);
    }
  };

  const doNextGame = async (chosenSide: "B" | "R", winnerSide?: "B" | "R") => {
    if (!bid || busy) return;
    const myGen = sandboxGenRef.current;
    setBusy(true);
    setBusyLabel("結算中");
    setMsg("");
    setSugg(null);
    try {
      const r = await post(`/api/battle/${bid}/next-game`, {
        winner_side: winnerSide || null,
        loser_chosen_side: chosenSide,
      });
      if (myGen !== sandboxGenRef.current) return;
      setState(r);
    } catch (e: any) {
      if (myGen === sandboxGenRef.current) setMsg(e.message);
    } finally {
      if (myGen === sandboxGenRef.current) { setBusy(false); setBusyLabel(""); }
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
      lineStyle: { color: "#3b82f6", width: 2.5 },
      itemStyle: { color: (p: any) => (curve[p.dataIndex]?.side === "B" ? "#3b82f6" : "#f04e64") },
      markLine: { silent: true, symbol: "none", lineStyle: { color: "#61708a", type: "dashed" }, label: { formatter: "50%", color: "#93a1b5", fontSize: 10 }, data: [{ yAxis: 0.5 }] },
    }],
  }), [curve]);

  const ser = state?.series;
  const winTarget = ser?.win_target ?? (ser?.format === "bo7" ? 4 : 3);
  const blueSlot = ser?.blue_slot || "A";
  const redSlot = blueSlot === "A" ? "B" : "A";
  const blueScoreBefore = blueSlot === "A" ? (ser?.score_a ?? 0) : (ser?.score_b ?? 0);
  const redScoreBefore = redSlot === "A" ? (ser?.score_a ?? 0) : (ser?.score_b ?? 0);
  const blueWillFinish = !!(ser && ser.format !== "single" && blueScoreBefore + 1 >= winTarget);
  const redWillFinish = !!(ser && ser.format !== "single" && redScoreBefore + 1 >= winTarget);
  const bothWillFinish = !!(state?.is_peak_duel || (blueWillFinish && redWillFinish));
  const lastHistGame = ser?.games_history?.length ? ser.games_history[ser.games_history.length - 1] : null;
  const peakDuelChampion = !!lastHistGame?.is_peak_duel;

  const handleExportPoster = async () => {
    if (!state || exportingPoster) return;
    const evs: any[] = state.events || [];
    const useHist = !!ser?.series_winner && evs.length === 0 && !!lastHistGame;
    if (!state.finished && !useHist) return;
    setExportingPoster(true);
    setMsg("");
    try {
      const toInput = (e: any) => {
        const hid = Number(e.hero_id);
        return { hero_id: hid, name: e.hero || heroNames[hid] || "", lane: heroMetaMap[String(hid)]?.lane, hand: e.hand };
      };
      const bTeam = useHist ? (lastHistGame.blue_team || "藍方") : (state.blue_team || "藍方");
      const rTeam = useHist ? (lastHistGame.red_team || "紅方") : (state.red_team || "紅方");
      const bPicks = useHist ? (lastHistGame.blue_picks || []) : evs.filter(e => e.action === "pick" && e.side === "B").map(toInput);
      const rPicks = useHist ? (lastHistGame.red_picks || []) : evs.filter(e => e.action === "pick" && e.side === "R").map(toInput);
      const bBans = useHist ? (lastHistGame.blue_bans || []) : evs.filter(e => e.action === "ban" && e.side === "B").map(toInput);
      const rBans = useHist ? (lastHistGame.red_bans || []) : evs.filter(e => e.action === "ban" && e.side === "R").map(toInput);
      const gNo = useHist ? lastHistGame.game_no : (ser?.game_no || 1);
      const isPeak = useHist ? !!lastHistGame.is_peak_duel : !!state.is_peak_duel;
      const wrVal = useHist ? lastHistGame.blue_winrate : state.live_winrate?.blue_winrate;
      const title = ser && ser.format !== "single"
        ? `模擬 BP 沙盤 · ${ser.format.toUpperCase()} 第 ${gNo} 局${isPeak ? " 巔峰對決" : ""}`
        : "模擬 BP 沙盤";
      const scoreText = ser && ser.format !== "single" ? `${ser.score_a ?? 0} : ${ser.score_b ?? 0}` : undefined;
      await exportBpPosterPng({
        blueTeam: bTeam,
        redTeam: rTeam,
        bluePicks: bPicks,
        redPicks: rPicks,
        blueBans: bBans,
        redBans: rBans,
        blueWinrate: typeof wrVal === "number" ? wrVal : null,
        title,
        scoreText,
        subtitle: ser?.series_winner ? `系列賽冠軍 · ${ser.series_winner}` : "雙邊推演戰報",
        theme: getCurrentBpTheme(),
        heroMetaMap,
        baseUrl: (import.meta as any).env?.BASE_URL || "/",
      });
    } catch (e: any) {
      setMsg(e?.message || "匯出戰報圖失敗");
    } finally {
      setExportingPoster(false);
    }
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 4 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>模擬 BP 沙盤</h1>
          <div className="muted small">
            親手操盤紅藍雙方完整 20 手 KPL 10-Ban 全局 BP；支援戰隊風格、自訂殘餘英雄池、點擊進度回溯及即時換將建議。
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {state && ((state.blue_players?.length || 0) > 0 || (state.red_players?.length || 0) > 0) && (
            <span
              className="pill pill-accent"
              title={`藍方首發：${(state.blue_players || []).join("、") || "預設"} ｜ 紅方首發：${(state.red_players || []).join("、") || "預設"}`}
            >
              <Users size={12} strokeWidth={1.75} /> 首發選手風格已啟用
            </span>
          )}
          <Link to="/lineup-predict" className="btn btn-sm">快速 5v5 陣容直測 <ArrowRight size={13} /></Link>
        </div>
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
            {setupOpen ? <ChevronUp size={14} strokeWidth={1.75} /> : <ChevronDown size={14} strokeWidth={1.75} />}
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
            <button className="btn btn-sm" disabled={busy} onClick={doUndoGame}><Undo2 size={13} strokeWidth={1.75} /> 退回上一局</button>
          )}
          {(state?.finished || ser?.series_winner) && (
            <button className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
              {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
              {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
            </button>
          )}
        </div>

        <RosterPicker
          rosters={rosters}
          blueTeam={blueTeam}
          redTeam={redTeam}
          bluePlayers={bluePlayers}
          redPlayers={redPlayers}
          onBluePlayersChange={setBluePlayers}
          onRedPlayersChange={setRedPlayers}
          enabled={rosterEnabled}
          onEnabledChange={setRosterEnabled}
          title="啟用首發 5 人選手模擬"
          subtitle="選戰隊自動帶入最新 5 路首發，支援替補與跨隊轉會模擬（調整後按重開沙盤套用）"
          disabled={busy}
          style={{ marginBottom: 10 }}
        />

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

      {/* 載入中空態 */}
      {!state && busy && (
        <div className="card">
          <div className="loading" style={{ padding: "36px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
            <span className="small">載入模擬沙盤中…</span>
          </div>
        </div>
      )}

      {/* 主舞台：共用 KPL 官方轉播級 BP 面板 */}
      {state && (
        <KplDraftBoard
          state={state}
          heroesMeta={meta?.heroes || []}
          rosters={boardRosters}
          mode="sandbox"
          busy={busy}
          busyLabel={busyLabel}
          suggLoading={suggLoading}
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

      {/* 系列賽完結冠軍卡 */}
      {ser?.series_winner && (
        <div className="card bp-judge-card" style={{ borderColor: "color-mix(in srgb, var(--amber) 45%, var(--bd))" }}>
          <div className="row-between" style={{ gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <TeamBadge team={ser.series_winner} side={ser.series_winner === ser.team_a ? "B" : "R"} size={40} />
              <div>
                <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                  <span className="pill pill-green"><Trophy size={12} strokeWidth={2} /> {ser.format?.toUpperCase()} 冠軍誕生</span>
                  {peakDuelChampion && (
                    <span className="pill pill-amber"><Flame size={12} strokeWidth={2} /> 巔峰對決奪冠</span>
                  )}
                </div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {ser.series_winner}
                  <span className="small mute2 mono" style={{ marginLeft: 10, fontWeight: 700 }}>
                    {ser.team_a} {ser.score_a} : {ser.score_b} {ser.team_b}
                  </span>
                </div>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
                {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
                {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
              </button>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => startSandbox()}>
                <RotateCcw size={13} strokeWidth={1.75} /> 重開沙盤
              </button>
              {ser.can_undo_game && (
                <button className="btn btn-sm" disabled={busy} onClick={doUndoGame}>
                  <Undo2 size={13} strokeWidth={1.75} /> 退回重判
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 單局沙盤完成快捷戰報匯出卡 */}
      {state?.finished && (!ser || ser.format === "single") && (
        <div className="card card-tight bp-judge-card">
          <div className="row-between" style={{ gap: 8 }}>
            <span className="small" style={{ fontWeight: 700 }}>本局 10 人陣容已鎖定，可一鍵匯出高清轉播戰報圖。</span>
            <button type="button" className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
              {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
              {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
            </button>
          </div>
        </div>
      )}

      {/* 全局 BP 進入下一局或賽點結算快捷區 */}
      {state?.finished && ser && ser.format !== "single" && !ser.series_winner && (
        <div className="card bp-judge-card">
          <div className="row-between" style={{ gap: 8, marginBottom: 10 }}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 0 }}>
              <ArrowLeftRight size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
              {bothWillFinish
                ? `第 ${ser.game_no} 局${state.is_peak_duel ? "巔峰對決" : ""}結束 · 系列賽結算`
                : `全局 BP 沙盤：指定第 ${ser.game_no} 局勝方與敗方選邊，推演第 ${ser.game_no + 1} 局`}
            </h2>
            <button type="button" className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
              {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
              {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
            </button>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {redWillFinish ? (
              <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => doNextGame("R", "R")}>
                <Trophy size={13} strokeWidth={1.75} /> 紅贏奪冠（{state.red_team}）· 結算系列賽
              </button>
            ) : (
              <>
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => doNextGame("B", "R")}>
                  紅贏藍輸 → 藍續執藍（G{ser.game_no + 1}）
                </button>
                <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame("R", "R")}>
                  紅贏藍輸 → 藍改換紅（G{ser.game_no + 1}）
                </button>
              </>
            )}
            {blueWillFinish ? (
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => doNextGame("B", "B")}>
                <Trophy size={13} strokeWidth={1.75} /> 藍贏奪冠（{state.blue_team}）· 結算系列賽
              </button>
            ) : (
              <>
                <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => doNextGame("R", "B")}>
                  藍贏紅輸 → 紅續執紅（G{ser.game_no + 1}）
                </button>
                <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame("B", "B")}>
                  藍贏紅輸 → 紅改搶藍（G{ser.game_no + 1}）
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 實時逐手勝率走勢 + AI 陣容診斷與換將試算 */}
      {state && (
        <div className="grid g2">
          <div className="card mb0">
            <h2 style={{ marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <TrendingUp size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} /> 逐手 BP 勝率走勢
            </h2>
            {curve.length >= 2 ? (
              <Chart option={curveOption} height={190} />
            ) : (
              <div className="empty" style={{ padding: 28 }}>紅藍雙方各自完成第 1 個 Pick 後顯示逐手勝率波動</div>
            )}
          </div>

          <div className="card mb0">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <h2 style={{ marginBottom: 0, display: "flex", alignItems: "center", gap: 6 }}>
                <BrainCircuit size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} /> 即時陣容診斷與替換建議
              </h2>
              {diagLoading && (
                <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> 分析陣容中…
                </span>
              )}
            </div>
            {diagLoading && !diag ? (
              <div className="loading" style={{ padding: "28px 12px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
                <span className="small">分析陣容中…</span>
              </div>
            ) : !diag ? (
              <div className="empty" style={{ padding: 28 }}>雙方選入英雄後即時顯示陣容特徵與優化替換建議</div>
            ) : (
              <>
                <div className="stack" style={{ marginBottom: 10 }}>
                  {(diag.summary || []).map((s: string, i: number) => (
                    <div key={i} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--accent)" }}>{s}</div>
                  ))}
                </div>
                <div className="stack" style={{ gap: 12 }}>
                  {[
                    {
                      key: "blue",
                      title: "藍方陣容微調建議",
                      color: "var(--blue)",
                      dotClass: "bp-dot-b",
                      wrLabel: "新藍方勝率",
                      rows: diag.blue_swap_suggestions ?? diag.swap_suggestions ?? [],
                      getWr: (s: any) => s.projected_blue ?? s.projected_winrate,
                    },
                    {
                      key: "red",
                      title: "紅方陣容微調建議",
                      color: "var(--red)",
                      dotClass: "bp-dot-r",
                      wrLabel: "新紅方勝率",
                      rows: diag.red_swap_suggestions ?? [],
                      getWr: (s: any) => s.projected_red ?? s.projected_winrate,
                    },
                  ].filter(sec => sec.rows.length > 0).map(sec => (
                    <div key={sec.key} style={{ minWidth: 0 }}>
                      <div className="small" style={{ color: sec.color, fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
                        <span className={sec.dotClass} />
                        {sec.title}
                      </div>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>換出</th><th>建議換入</th><th className="num">{sec.wrLabel}</th><th className="num">增幅</th></tr></thead>
                          <tbody>
                            {sec.rows.slice(0, 3).map((s: any, i: number) => (
                              <tr key={i}>
                                <td className="small">{s.out}</td>
                                <td className="small">
                                  <span className="hero-inline">
                                    <HeroIcon name={s.in} size={18} />
                                    <b>{s.in}</b>
                                  </span>
                                </td>
                                <td className="num small">{fmtPct(sec.getWr(s))}</td>
                                <td className="num small" style={{ color: (s.delta ?? 0) > 0 ? "var(--green)" : "var(--red)", fontWeight: 650 }}>
                                  {(s.delta ?? 0) > 0 ? "+" : ""}{fmtNum((s.delta ?? 0) * 100, 1)}pp
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
