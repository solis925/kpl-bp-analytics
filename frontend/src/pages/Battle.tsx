import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight, ArrowRight, BookmarkCheck, Bot, ChevronDown, ChevronUp,
  Flame, ImageDown, Loader2, Pause, Play, RotateCcw, Settings2, SkipForward, Swords, Trophy, Undo2, Users, Zap,
} from "lucide-react";
import { del, get, post, fmtPct } from "../api";
import { exportBpPosterPng, getCurrentBpTheme, type BpPosterHeroMeta } from "../utils/bpPosterExport";
import { useAuth } from "../AuthContext";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import KplDraftBoard from "../components/KplDraftBoard";
import BattleSetupExtras, { KplLaunchOptions } from "../components/BattleSetupExtras";
import RosterPicker, { EMPTY_ROSTER, buildBoardRosters, getTeamDefaultRoster, toApiPlayers, useRosters, useTeamRosterState } from "../components/RosterPicker";
import { TeamBadge } from "../components/TeamBadge";
import { HeroIcon } from "../HeroIcon";

export default function Battle() {
  const { user } = useAuth();
  const [sp] = useSearchParams();
  const [meta, setMeta] = useState<any>(null);
  const [recentGames, setRecentGames] = useState<any[]>([]);
  const [bid, setBid] = useState("");
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [suggLoading, setSuggLoading] = useState(false);
  const [sidePreviewLoading, setSidePreviewLoading] = useState(false);
  const [metaLoading, setMetaLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [sugg, setSugg] = useState<any>(null);
  const [playerSide, setPlayerSide] = useState("B");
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
  const [autoRecordResult, setAutoRecordResult] = useState<"" | "unknown" | "win" | "lose">("");
  const [judgeWinner, setJudgeWinner] = useState<"unset" | "auto" | "B" | "R">("unset");
  const [sidePreview, setSidePreview] = useState<any>(null);
  const [peakDraft, setPeakDraft] = useState<number[]>([]);
  const [aiLivePlaying, setAiLivePlaying] = useState(true);
  const [exportingPoster, setExportingPoster] = useState(false);
  const [setupOpen, setSetupOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 780));
  const autoRunningRef = useRef(false);
  const battleGenRef = useRef(0);
  const syncedRecordRef = useRef<string>("");
  const savedRecordIdRef = useRef<Record<string, number>>({});

  useEffect(() => {
    let cancelled = false;
    get("/api/meta")
      .then(d => { if (!cancelled) setMeta(d); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMetaLoading(false); });
    get("/api/games?limit=120").then(d => {
      if (!cancelled) setRecentGames((d.games || []).filter((g: any) => g.has_order));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const heroNames: Record<number, string> = useMemo(() => {
    if (!meta) return {};
    const m: Record<number, string> = {};
    meta.heroes.forEach((h: any) => { m[h.hero_id] = h.hero_name; });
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

  const newBattle = async (kplOpts?: KplLaunchOptions) => {
    const myGen = ++battleGenRef.current;
    autoRunningRef.current = false;
    setBusy(true); setBusyLabel("建立對局中"); setMsg(""); setSugg(null); setSuggLoading(false); setAutoRecordResult(""); setSidePreview(null); setSidePreviewLoading(false);
    syncedRecordRef.current = "";
    savedRecordIdRef.current = {};
    setJudgeWinner(playerSide === "none" ? "auto" : "unset");
    setPeakDraft([]);
    try {
      const bName = blueTeam || (playerSide === "B" ? "我方戰隊" : playerSide === "R" ? "對手 AI" : "AI 一隊");
      const rName = redTeam || (playerSide === "R" ? "我方戰隊" : playerSide === "B" ? "對手 AI" : "AI 二隊");
      const bpPayload = rosterEnabled ? toApiPlayers(bluePlayers) : null;
      const rpPayload = rosterEnabled ? toApiPlayers(redPlayers) : null;
      const r = await post("/api/battle/new", {
        player_side: playerSide, ai_difficulty: "master", opponent_difficulty: "master",
        series_format: seriesFmt,
        blue_team: bName, red_team: rName,
        ...(bpPayload ? { blue_players: bpPayload } : {}),
        ...(rpPayload ? { red_players: rpPayload } : {}),
        blue_used_ids: blueUsedIds,
        red_used_ids: redUsedIds,
        replay_game_id: kplOpts?.replayGameId || null,
        replay_mode: kplOpts?.replayMode || "branch",
        replay_stop_step: kplOpts?.replayMode === "branch" ? kplOpts.stopStep : null,
        next_blue_team: kplOpts?.nextBlueTeam || null,
      });
      if (myGen !== battleGenRef.current) return;
      setBid(r.battle_id); setState(r);
      if (kplOpts && !blueTeam && !redTeam) {
        const nextBt = r.blue_team && r.blue_team !== "我方戰隊" && r.blue_team !== "對手 AI" && r.blue_team !== "AI 一隊" ? r.blue_team : "";
        const nextRt = r.red_team && r.red_team !== "我方戰隊" && r.red_team !== "對手 AI" && r.red_team !== "AI 二隊" ? r.red_team : "";
        const nextBp = nextBt ? getTeamDefaultRoster(rosters, nextBt) : [...EMPTY_ROSTER];
        const nextRp = nextRt ? getTeamDefaultRoster(rosters, nextRt) : [...EMPTY_ROSTER];
        const nextOn = !manualOffRef.current && (nextBp.some(Boolean) || nextRp.some(Boolean));
        if (nextBt) { setBlueTeamRaw(nextBt); setBluePlayers(nextBp); }
        if (nextRt) { setRedTeamRaw(nextRt); setRedPlayers(nextRp); }
        if (nextOn) setRosterEnabledRaw(true);
        setActiveSlots({ slotA: nextBp, slotB: nextRp, enabled: nextOn });
      } else {
        setActiveSlots({ slotA: [...bluePlayers], slotB: [...redPlayers], enabled: rosterEnabled });
      }
      setAiLivePlaying(true);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  // URL ?replay=<id> 自動載入歷史重演（待 rosters 就緒後啟動）
  useEffect(() => {
    const rid = sp.get("replay");
    if (rid && meta && !bid && !rostersLoading) {
      setReplayGameId(rid);
      newBattle({ replayGameId: rid, replayMode: "branch", stopStep: 10 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, meta, rostersLoading]);

  // 局末自動載入「敗方選邊預覽」（BO5/BO7 用；人機對戰須先判定勝方才顯示；賽點局免查）
  useEffect(() => {
    const humanMode = state?.player_side === "B" || state?.player_side === "R";
    const s = state?.series;
    if (!bid || !state?.finished || !s || s.format === "single" || s.series_winner) {
      setSidePreview(null); setSidePreviewLoading(false);
      return;
    }
    if (humanMode && judgeWinner === "unset") {
      setSidePreview(null); setSidePreviewLoading(false);
      return;
    }
    const target = s.win_target ?? (s.format === "bo7" ? 4 : 3);
    const blueSlot = s.blue_slot || "A";
    const redSlot = blueSlot === "A" ? "B" : "A";
    const effWinSide = (judgeWinner === "B" || judgeWinner === "R")
      ? judgeWinner
      : ((state?.live_winrate?.blue_winrate ?? 0.5) >= 0.5 ? "B" : "R");
    const winSlot = effWinSide === "B" ? blueSlot : redSlot;
    const pA = (s.score_a ?? 0) + (winSlot === "A" ? 1 : 0);
    const pB = (s.score_b ?? 0) + (winSlot === "B" ? 1 : 0);
    if (state?.is_peak_duel || pA >= target || pB >= target) {
      setSidePreview(null); setSidePreviewLoading(false);
      return;
    }
    let cancelled = false;
    setSidePreviewLoading(true);
    const qs = judgeWinner === "auto" || judgeWinner === "unset" ? "" : `?winner_side=${judgeWinner}`;
    get(`/api/battle/${bid}/side-preview${qs}`)
      .then(d => { if (!cancelled) setSidePreview(d); })
      .catch(() => { if (!cancelled) setSidePreview(null); })
      .finally(() => { if (!cancelled) setSidePreviewLoading(false); });
    return () => { cancelled = true; };
  }, [bid, state?.finished, state?.player_side, state?.is_peak_duel, state?.live_winrate?.blue_winrate, state?.series?.game_no, state?.series?.format, state?.series?.series_winner, state?.series?.score_a, state?.series?.score_b, state?.series?.blue_slot, state?.series?.win_target, judgeWinner]);

  // 人機模式 & AI vs AI 逐步直播模式：自動一步一步推進 BP（第 7 局巔峰對決交由盲選或自動開牌）
  useEffect(() => {
    if (!bid || !state || state.finished || autoRunningRef.current) return;
    const isAiVsAi = state.player_side === "none";
    if (isAiVsAi && !aiLivePlaying) return;
    if (state.is_peak_duel) {
      if (!isAiVsAi) return;
      const myGen = battleGenRef.current;
      const tPeak = setTimeout(async () => {
        if (autoRunningRef.current || myGen !== battleGenRef.current) return;
        autoRunningRef.current = true;
        setBusy(true); setBusyLabel("巔峰對決開牌中"); setMsg("");
        try {
          const r = await post(`/api/battle/${bid}/autoplay?difficulty=master&opponent=master`, {});
          if (myGen !== battleGenRef.current) return;
          setState(r);
          setSugg(null);
        } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
        finally {
          if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); }
          autoRunningRef.current = false;
        }
      }, 950);
      return () => clearTimeout(tPeak);
    }
    const st = state.current_step;
    if (!st) return;
    if (!isAiVsAi && st.side === state.player_side) return;
    const delayMs = isAiVsAi ? 650 : 320;
    const myGen = battleGenRef.current;
    const timer = setTimeout(async () => {
      if (autoRunningRef.current || myGen !== battleGenRef.current) return;
      autoRunningRef.current = true;
      setBusy(true); setBusyLabel(st.hand >= 19 ? "AI 深度思考中" : "AI 思考中"); setMsg("");
      try {
        const r = await post(`/api/battle/${bid}/auto`, {
          side: st.side,
          difficulty: "master",
        });
        if (myGen !== battleGenRef.current) return;
        setState(r);
        setSugg(null);
      } catch (e: any) {
        if (myGen === battleGenRef.current) setMsg(e.message);
      } finally {
        if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); }
        autoRunningRef.current = false;
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [bid, state, aiLivePlaying]);

  const doMove = async (heroId: number) => {
    if (!bid || !state || state.finished || busy) return;
    const st = state.current_step;
    if (!st) return;
    const myGen = battleGenRef.current;
    setBusy(true); setBusyLabel("鎖定操作中"); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/move`, { side: st.side, hero_id: heroId });
      if (myGen !== battleGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const doAuto = async () => {
    if (!bid || !state || busy) return;
    const st = state.current_step;
    if (!st) return;
    const myGen = battleGenRef.current;
    setBusy(true); setBusyLabel(st.hand >= 19 ? "AI 深度思考中" : "AI 思考中"); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/auto`, { side: st.side, difficulty: "master" });
      if (myGen !== battleGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const doUndo = async (customSteps?: number) => {
    const evs = state?.events || [];
    if (!bid || !state || busy || !evs.length) return;
    const myGen = battleGenRef.current;
    setAiLivePlaying(false);
    setBusy(true); setBusyLabel("撤回中"); setMsg("");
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
      if (myGen !== battleGenRef.current) return;
      if (existingRecId && !r?.finished) {
        delete savedRecordIdRef.current[curKey];
        syncedRecordRef.current = "";
        setAutoRecordResult("");
        del(`/api/records/${existingRecId}`).catch(() => {});
      }
      setState(r);
      setSugg(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const doUndoGame = async () => {
    if (!bid || !state || busy || !state?.series?.can_undo_game) return;
    const myGen = battleGenRef.current;
    setAiLivePlaying(false);
    setBusy(true); setBusyLabel("撤回中"); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/undo?prev_game=true`, {});
      if (myGen !== battleGenRef.current) return;
      syncedRecordRef.current = "";
      setAutoRecordResult("");
      setPeakDraft([]);
      setState(r);
      setSugg(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const doAutoplay = async () => {
    if (!bid || busy) return;
    const myGen = battleGenRef.current;
    setBusy(true); setBusyLabel(state?.is_peak_duel ? "巔峰對決開牌中" : "AI 推演本局中"); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/autoplay?difficulty=master&opponent=master`, {});
      if (myGen !== battleGenRef.current) return;
      setState(r);
      setSugg(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const doNextGame = async (loserChosenSide?: "B" | "R") => {
    if (!bid || busy) return;
    const myGen = battleGenRef.current;
    setBusy(true); setBusyLabel("結算中"); setMsg(""); setSugg(null); setAutoRecordResult("");
    try {
      const r = await post(`/api/battle/${bid}/next-game`, {
        winner_side: judgeWinner === "auto" || judgeWinner === "unset" ? null : judgeWinner,
        loser_chosen_side: loserChosenSide || null,
      });
      if (myGen !== battleGenRef.current) return;
      syncedRecordRef.current = "";
      setPeakDraft([]);
      setState(r);
      setJudgeWinner(r?.player_side === "none" ? "auto" : "unset");
      setSidePreview(null);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
  };

  const loadSugg = async () => {
    if (!bid || suggLoading) return;
    const myGen = battleGenRef.current;
    setSuggLoading(true); setMsg("");
    try {
      const d = await get(`/api/battle/${bid}/suggest`);
      if (myGen === battleGenRef.current) setSugg(d);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) setSuggLoading(false); }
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
      difficulty: "master",
      result: resVal,
      note: state?.series?.format && state.series.format !== "single"
        ? `${state.series.format.toUpperCase()} 第 ${gno} 局`
        : "單局人機對戰",
    }).then((rec: any) => {
      if (rec?.id) savedRecordIdRef.current[recKey] = rec.id;
      setAutoRecordResult(resVal);
    }).catch(() => {});
  }, [user, bid, state?.finished, state?.player_side, state?.series?.game_no, state?.events, state?.live_winrate, judgeWinner, meta, heroNames]);

  const cur = state?.current_step;
  const myTurn = cur && cur.side === state?.player_side && state?.player_side !== "none";
  const aiThinking = cur && !state?.finished && (
    (state?.player_side !== "none" && cur.side !== state?.player_side) ||
    (state?.player_side === "none" && aiLivePlaying)
  );

  const submitPeak = async (heroIds: number[]) => {
    const myGen = battleGenRef.current;
    setBusy(true); setBusyLabel("巔峰對決開牌中"); setMsg("");
    try {
      const r = await post(`/api/battle/${bid}/peak-submit`, {
        hero_ids: heroIds, opponent_difficulty: "master",
      });
      if (myGen !== battleGenRef.current) return;
      setState(r); setPeakDraft([]);
    } catch (e: any) { if (myGen === battleGenRef.current) setMsg(e.message); }
    finally { if (myGen === battleGenRef.current) { setBusy(false); setBusyLabel(""); } }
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
      lineStyle: { color: "#3b82f6", width: 2.5 },
      itemStyle: { color: (p: any) => (curve[p.dataIndex]?.side === "B" ? "#3b82f6" : "#f04e64") },
      markLine: { silent: true, symbol: "none", lineStyle: { color: "#61708a", type: "dashed" }, label: { formatter: "50%", color: "#93a1b5", fontSize: 10 }, data: [{ yAxis: 0.5 }] },
    }],
  }), [curve]);

  const ser = state?.series;
  const seqSteps = state?.sequence || [];
  const isHumanVsAi = state?.player_side === "B" || state?.player_side === "R";
  const winTarget = ser?.win_target ?? (ser?.format === "bo7" ? 4 : 3);
  const blueSlot = ser?.blue_slot || "A";
  const redSlot = blueSlot === "A" ? "B" : "A";
  const effJudgeSide: "B" | "R" | null =
    judgeWinner === "B" || judgeWinner === "R"
      ? judgeWinner
      : judgeWinner === "auto" || !isHumanVsAi
      ? ((state?.live_winrate?.blue_winrate ?? 0.5) >= 0.5 ? "B" : "R")
      : null;
  const bothMatchPoint = !!(
    ser &&
    ser.format !== "single" &&
    ((ser.score_a ?? 0) + 1 >= winTarget && (ser.score_b ?? 0) + 1 >= winTarget)
  );
  let projectedScoreA = ser?.score_a ?? 0;
  let projectedScoreB = ser?.score_b ?? 0;
  let localWillFinish = false;
  let localProjectedWinner: string | null = null;
  if (ser && ser.format !== "single" && effJudgeSide) {
    const winSlot = effJudgeSide === "B" ? blueSlot : redSlot;
    projectedScoreA = (ser.score_a ?? 0) + (winSlot === "A" ? 1 : 0);
    projectedScoreB = (ser.score_b ?? 0) + (winSlot === "B" ? 1 : 0);
    if (projectedScoreA >= winTarget || projectedScoreB >= winTarget) {
      localWillFinish = true;
      localProjectedWinner = projectedScoreA >= winTarget ? ser.team_a : ser.team_b;
    }
  }
  const willFinishSeries = !!(
    ser &&
    ser.format !== "single" &&
    (state?.is_peak_duel || bothMatchPoint || localWillFinish || sidePreview?.will_finish_series)
  );
  if (sidePreview?.will_finish_series && !localProjectedWinner) {
    localProjectedWinner = sidePreview.projected_series_winner ?? null;
    projectedScoreA = sidePreview.projected_score_a ?? projectedScoreA;
    projectedScoreB = sidePreview.projected_score_b ?? projectedScoreB;
  }
  const projectedWinner = localProjectedWinner;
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
      const allTenLocked = bPicks.length >= 5 && rPicks.length >= 5;
      const canRevealWr = !isHumanVsAi || (allTenLocked && (!!state.finished || !!ser?.series_winner));
      const gNo = useHist ? lastHistGame.game_no : (ser?.game_no || 1);
      const isPeak = useHist ? !!lastHistGame.is_peak_duel : !!state.is_peak_duel;
      const wrVal = useHist ? lastHistGame.blue_winrate : state.live_winrate?.blue_winrate;
      const title = ser && ser.format !== "single"
        ? `${ser.format.toUpperCase()} · 第 ${gNo} 局${isPeak ? " 巔峰對決" : ""}`
        : "AI 對戰 · 單局戰報";
      const scoreText = ser && ser.format !== "single" ? `${ser.score_a ?? 0} : ${ser.score_b ?? 0}` : undefined;
      await exportBpPosterPng({
        blueTeam: bTeam,
        redTeam: rTeam,
        bluePicks: bPicks,
        redPicks: rPicks,
        blueBans: bBans,
        redBans: rBans,
        blueWinrate: canRevealWr && typeof wrVal === "number" ? wrVal : null,
        title,
        scoreText,
        subtitle: ser?.series_winner ? `系列賽冠軍 · ${ser.series_winner}` : undefined,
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
          <h1 style={{ marginBottom: 2 }}>AI 對戰</h1>
          <div className="muted small">
            支援單局 / BO5 / BO7 全局 BP（含第 7 局盲選巔峰對決）與 AI 敗方選邊預測。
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
            {setupOpen ? <ChevronUp size={14} strokeWidth={1.75} /> : <ChevronDown size={14} strokeWidth={1.75} />}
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
          <select
            value={blueTeam}
            onChange={e => setBlueTeam(e.target.value)}
          >
            <option value="">首局藍方戰隊（不限）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            value={redTeam}
            onChange={e => setRedTeam(e.target.value)}
          >
            <option value="">首局紅方戰隊（不限）</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="btn btn-primary hide-sm" disabled={busy} onClick={() => newBattle()}>開始新局</button>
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
          title="按首發 5 人選手風格對戰（選填）"
          subtitle="啟用後 AI 將參考雙方首發 5 人絕活池與針對 Ban 策略"
          disabled={busy}
          style={{ marginBottom: 10 }}
        />

        <div className="row" style={{ gap: 8 }}>
          {state && !state.finished && state.player_side === "none" && (
            <button
              className={`btn btn-sm ${aiLivePlaying ? "" : "btn-primary"}`}
              onClick={() => setAiLivePlaying(v => !v)}
            >
              {aiLivePlaying ? <><Pause size={13} strokeWidth={1.75} /> 暫停觀戰</> : <><Play size={13} strokeWidth={1.75} /> 繼續 AI 逐步直播</>}
            </button>
          )}
          {state && !state.finished && (
            <>
              <button className="btn btn-sm" disabled={busy} onClick={() => { setAiLivePlaying(false); doAuto(); }}>AI 走這步</button>
              <button className="btn btn-sm" disabled={busy || suggLoading} onClick={() => { setAiLivePlaying(false); loadSugg(); }}>
                {suggLoading ? (
                  <>
                    <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> 計算中…
                  </>
                ) : (
                  <>
                    <Zap size={13} strokeWidth={1.75} /> 參謀建議
                  </>
                )}
              </button>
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
              <Undo2 size={13} strokeWidth={1.75} /> 退回上一局
            </button>
          )}
          {bid && !state?.finished && (
            <button className="btn btn-sm" disabled={busy} onClick={doAutoplay}><SkipForward size={13} strokeWidth={1.75} /> 瞬間跑完本局</button>
          )}
          {state?.finished && isHumanVsAi && !user && (
            <Link to="/login" className="small muted">登入後人機對戰將自動記入我的記錄</Link>
          )}
          {state?.finished && isHumanVsAi && autoRecordResult && (
            <span className="pill pill-green">
              <BookmarkCheck size={12} strokeWidth={2} /> 已自動記入我的記錄（{autoRecordResult === "win" ? "勝" : autoRecordResult === "lose" ? "負" : "待判勝"}）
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

      {!state && (
        !meta && metaLoading ? (
          <div className="empty" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
            <span>載入資料中…</span>
          </div>
        ) : (
          <div className="empty">選好賽制與戰隊後按「開始新局」開始對戰</div>
        )
      )}

      {state && (
        <>
          {/* 系列賽敗方選邊決策提示橫幅（頂部全局進度與比分已交由 KPL 舞台呈現） */}
          {ser && ser.format !== "single" && (ser.last_side_decision || ser.series_winner) && (
            <div className="card card-tight bp-side-banner">
              <div className="row-between">
                <div className="row" style={{ gap: 8 }}>
                  <span className="pill pill-accent">{ser.format.toUpperCase()} 全局 BP · 第 {ser.game_no} 局</span>
                  {state.is_peak_duel && <span className="pill pill-amber"><Flame size={12} strokeWidth={2} /> 巔峰對決（無 Ban 盲選）</span>}
                  {ser.series_winner && <span className="pill pill-green"><Trophy size={12} strokeWidth={2} /> 系列賽勝方：{ser.series_winner}</span>}
                </div>
                {ser.last_side_decision && (
                  <div className="small" style={{ display: "inline-flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                    <ArrowLeftRight size={13} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
                    <b>上局敗方選邊（{ser.last_side_decision.decided_by === "human" ? "玩家親選" : "系統決策"}）：</b>
                    {ser.last_side_decision.loser_team} 選
                    <b style={{ color: ser.last_side_decision.chosen_side === "B" ? "var(--blue)" : "var(--red)" }}>
                      {ser.last_side_decision.chosen_side === "B" ? "藍方" : "紅方"}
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
            rosters={boardRosters}
            mode="vs_ai"
            busy={busy}
            busyLabel={busyLabel}
            suggLoading={suggLoading}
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
            undoLabel={state.player_side !== "none" ? "撤回我方上一手" : "撤回上一手"}
          />

          {/* 系列賽完結冠軍卡 */}
          {ser?.series_winner && (
            <div className="card bp-judge-card" style={{ borderColor: "color-mix(in srgb, var(--amber) 45%, var(--bd))" }}>
              <div className="row-between" style={{ gap: 12, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <TeamBadge team={ser.series_winner} side={ser.series_winner === ser.team_a ? "B" : "R"} size={42} />
                  <div>
                    <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                      <span className="pill pill-green"><Trophy size={12} strokeWidth={2} /> {ser.format?.toUpperCase()} 冠軍誕生</span>
                      {peakDuelChampion && (
                        <span className="pill pill-amber"><Flame size={12} strokeWidth={2} /> 巔峰對決奪冠</span>
                      )}
                    </div>
                    <div style={{ fontSize: 19, fontWeight: 800 }}>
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
                  <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => newBattle()}>
                    <RotateCcw size={13} strokeWidth={1.75} /> 開啟新系列賽
                  </button>
                  {ser.can_undo_game && (
                    <button className="btn btn-sm" disabled={busy} onClick={doUndoGame}>
                      <Undo2 size={13} strokeWidth={1.75} /> 退回重判本局
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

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
            <div className="card bp-judge-card">
              <div className="row-between" style={{ gap: 8, marginBottom: 10 }}>
                <h2 style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 0 }}>
                  <Swords size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} /> 本局結束 · 人工判定勝負
                </h2>
                <button type="button" className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
                  {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
                  {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
                </button>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="small mute2">請判定本局勝方：</span>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "B" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("B")}
                >
                  <TeamBadge team={state.blue_team} side="B" size={16} /> 藍方勝（{state.blue_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "R" ? "btn-danger" : ""}`}
                  onClick={() => setJudgeWinner("R")}
                >
                  <TeamBadge team={state.red_team} side="R" size={16} /> 紅方勝（{state.red_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "auto" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("auto")}
                >
                  <Bot size={13} strokeWidth={1.75} /> 按模型結果（偏向 {((state.live_winrate?.blue_winrate ?? 0.5) >= 0.5) ? state.blue_team : state.red_team}）
                </button>
              </div>
              {(judgeWinner === "B" || judgeWinner === "R") && (
                <div className="small muted" style={{ marginTop: 8 }}>
                  已人工判定本局勝方為：
                  <b style={{ color: judgeWinner === "B" ? "var(--blue)" : "var(--red)" }}>
                    {judgeWinner === "B" ? ` ${state.blue_team}` : ` ${state.red_team}`}
                  </b>
                  {user && isHumanVsAi ? "（已自動同步勝負結果至我的記錄）" : ""}
                </div>
              )}
            </div>
          )}

          {/* 局末結算 + 人工判定勝負 + 敗方選邊 / 系列賽完結（BO5/BO7） */}
          {state.finished && ser && ser.format !== "single" && !ser.series_winner && (
            <div className="card bp-judge-card">
              <div className="row-between" style={{ gap: 8, marginBottom: 10 }}>
                <h2 style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 0 }}>
                  <Swords size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
                  {willFinishSeries
                    ? ` 第 ${ser.game_no} 局${state.is_peak_duel ? "巔峰對決" : ""}結束 · 系列賽結算`
                    : ` 第 ${ser.game_no} 局結束 · 結算與敗方選邊`}
                </h2>
                <button type="button" className="btn btn-sm" disabled={busy || exportingPoster} onClick={handleExportPoster}>
                  {exportingPoster ? <Loader2 size={13} strokeWidth={2} style={{ animation: "spin .8s linear infinite" }} /> : <ImageDown size={13} strokeWidth={1.75} />}
                  {exportingPoster ? "匯出中…" : "匯出戰報圖 PNG"}
                </button>
              </div>
              <div className="row" style={{ gap: 8, marginBottom: 12 }}>
                <span className="small mute2">本局勝方判定：</span>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "B" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("B")}
                >
                  <TeamBadge team={state.blue_team} side="B" size={16} /> 藍方勝（{state.blue_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "R" ? "btn-danger" : ""}`}
                  onClick={() => setJudgeWinner("R")}
                >
                  <TeamBadge team={state.red_team} side="R" size={16} /> 紅方勝（{state.red_team}）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${judgeWinner === "auto" ? "btn-primary" : ""}`}
                  onClick={() => setJudgeWinner("auto")}
                >
                  <Bot size={13} strokeWidth={1.75} /> 模型判勝（偏向 {((state.live_winrate?.blue_winrate ?? 0.5) >= 0.5) ? state.blue_team : state.red_team}）
                </button>
              </div>

              {isHumanVsAi && judgeWinner === "unset" ? (
                <div className="small mute2" style={{ padding: "10px 12px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)" }}>
                  {willFinishSeries
                    ? "請先選擇本局勝方，系統將正式結算本場系列賽勝負。"
                    : `請先選擇本局勝方（藍方勝 / 紅方勝 / 模型判勝），系統將揭曉敗方選邊權並進入第 ${ser.game_no + 1} 局。`}
                </div>
              ) : willFinishSeries ? (
                <div className="stack" style={{ gap: 10 }}>
                  <div className="small" style={{ padding: "10px 12px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)" }}>
                    結算後預計大比分：
                    <b className="mono" style={{ marginLeft: 6 }}>
                      {ser.team_a} {projectedScoreA} : {projectedScoreB} {ser.team_b}
                    </b>
                    {projectedWinner && (
                      <span className="pill pill-green" style={{ marginLeft: 8 }}>
                        <Trophy size={11} strokeWidth={2} /> {projectedWinner} 奪冠
                      </span>
                    )}
                  </div>
                  <div className="row">
                    <button className="btn btn-primary" disabled={busy} onClick={() => doNextGame()}>
                      <Trophy size={14} strokeWidth={1.75} /> 確認結算 · 揭曉系列賽冠軍（{projectedWinner || "勝方"}）
                    </button>
                  </div>
                </div>
              ) : sidePreviewLoading ? (
                <div className="small mute2" style={{ padding: "14px 12px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)", display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="spinner" style={{ width: 15, height: 15, borderWidth: 2 }} />
                  <span>計算選邊局勢中…</span>
                </div>
              ) : (
                <>
                  {sidePreview?.prediction && (
                    <div style={{ padding: 12, background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)", marginBottom: 12 }}>
                      <div className="row-between" style={{ marginBottom: 6 }}>
                        <b style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <ArrowLeftRight size={14} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
                          敗方選邊權：{sidePreview.loser_team}
                          {sidePreview.loser_is_human ? "（輪到你選邊）" : "（AI 將自動選邊）"}
                        </b>
                        <span className={`pill ${sidePreview.prediction.pick === "blue" ? "pill-blue" : "pill-red"}`}>
                          模型預測：{sidePreview.prediction.pick === "blue" ? "藍方" : "紅方"}
                        </span>
                      </div>
                      <div className="small" style={{ marginBottom: 6, fontVariantNumeric: "tabular-nums" }}>
                        <span style={{ color: "var(--blue)", fontWeight: 700 }}>選藍機率 {sidePreview.prediction.blue_prob}%</span>
                        <span className="mute2"> vs </span>
                        <span style={{ color: "var(--red)", fontWeight: 700 }}>選紅機率 {sidePreview.prediction.red_prob}%</span>
                      </div>
                      <div className="small mute2">{sidePreview.prediction.reason}</div>
                    </div>
                  )}

                  <div className="row">
                    {sidePreview?.loser_is_human ? (
                      <>
                        <button className="btn btn-primary" disabled={busy} onClick={() => doNextGame("B")}>
                          <span className="bp-dot-b" /> 我選藍方（先手）開下一局
                        </button>
                        <button className="btn btn-danger" disabled={busy} onClick={() => doNextGame("R")}>
                          <span className="bp-dot-r" /> 我選紅方（後手）開下一局
                        </button>
                        <button className="btn btn-sm" disabled={busy} onClick={() => doNextGame()}>
                          讓系統代我選邊
                        </button>
                      </>
                    ) : (
                      <button className="btn btn-primary" disabled={busy} onClick={() => doNextGame()}>
                        <Bot size={14} strokeWidth={1.75} /> 結算並開啟第 {ser.game_no + 1} 局 <ArrowRight size={14} />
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
                        <td style={{ whiteSpace: "nowrap" }}>
                          第 {gh.game_no} 局 {gh.is_peak_duel && <Flame size={12} strokeWidth={2} style={{ color: "var(--amber)", verticalAlign: "-2px" }} />}
                        </td>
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
