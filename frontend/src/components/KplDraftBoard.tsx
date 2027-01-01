import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight, Bot, CheckCircle2, Columns2, Columns3, Flag, Flame,
  LayoutGrid, Loader2, Lock, Rows3, Timer, Undo2, Volume2, VolumeX, X, Zap,
} from "lucide-react";
import { fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified } from "../locale";
import { playHeroVoice, stopHeroVoice } from "../utils/heroVoice";
import { BpBgmPicker } from "./BpBgmPicker";
import { HeroSplash } from "./HeroSplash";
import { BpFocusBanner, BpLaneLamps, BpMiniBans, BpScoreCenter, BpShowcaseClash, BpUsedStrip } from "./BpBroadcastPieces";
import type { FocusActionItem } from "./BpBroadcastPieces";
import { KPL_LANES, LaneIcon, TeamBadge, laneMetaOf, normalizeLaneKey, resolveKplPickLanes } from "./TeamBadge";
import "./bpBroadcast.css";

export interface HeroMetaItem {
  hero_id: number;
  hero_name: string;
  lane?: string | null;
  picks?: number;
  bans?: number;
  presence_rate?: number;
  winrate?: number;
}

export interface KplDraftBoardProps {
  state: any;
  heroesMeta: HeroMetaItem[];
  rosters?: Record<string, Record<string, string>>;
  mode: "vs_ai" | "sandbox" | "replay";
  busy?: boolean;
  busyLabel?: string;
  myTurn?: boolean;
  aiThinking?: boolean;
  sugg?: any;
  suggLoading?: boolean;
  peakDraft?: number[];
  setPeakDraft?: React.Dispatch<React.SetStateAction<number[]>>;
  onMove?: (heroId: number) => void;
  onPeakSubmit?: (heroIds: number[]) => void;
  onAuto?: () => void;
  onAutoplay?: () => void;
  onLoadSugg?: () => void;
  onUndo?: (steps?: number) => void;
  onUndoGame?: () => void;
  undoLabel?: string;
  hideWinrate?: boolean;
  replaySlot?: React.ReactNode;
}

const BAN_HANDS: Record<"B" | "R", number[]> = {
  B: [1, 3, 12, 14, 16],
  R: [2, 4, 11, 13, 15],
};

const PICK_HANDS: Record<"B" | "R", number[]> = {
  B: [5, 8, 9, 18, 19],
  R: [6, 7, 10, 17, 20],
};

const PHASE_GROUPS: { key: string; label: string; hands: number[] }[] = [
  { key: "b1", label: "一輪禁", hands: [1, 2, 3, 4] },
  { key: "p1", label: "一輪選", hands: [5, 6, 7, 8, 9, 10] },
  { key: "b2", label: "二輪禁", hands: [11, 12, 13, 14, 15, 16] },
  { key: "p2", label: "二輪選", hands: [17, 18, 19, 20] },
];

const LANE_ORDER: Record<string, number> = {
  "对抗路": 0, "打野": 1, "中路": 2, "发育路": 3, "游走": 4,
};

function phaseBadge(hand?: number, isPeak?: boolean, finished?: boolean, action?: string, side?: string): string {
  if (finished) return "BP 已鎖定 · 進入陣容博弈";
  if (isPeak) return "巔峰對決 · 互不可見盲選";
  if (!hand) return "準備階段";
  const sideTxt = side === "B" ? "藍方" : "紅方";
  const actTxt = action === "ban" ? "禁用中" : "選角中";
  if (hand <= 4) return `一輪禁 · #${hand} ${sideTxt}${actTxt}`;
  if (hand <= 10) return `一輪選 · #${hand} ${sideTxt}${actTxt}`;
  if (hand <= 16) return `二輪禁 · #${hand} ${sideTxt}${actTxt}`;
  return `二輪選 · #${hand} ${sideTxt}${actTxt}`;
}

export default function KplDraftBoard({
  state,
  heroesMeta,
  rosters = {},
  mode,
  busy = false,
  busyLabel,
  myTurn = false,
  aiThinking = false,
  sugg = null,
  suggLoading = false,
  peakDraft = [],
  setPeakDraft,
  onMove,
  onPeakSubmit,
  onAuto,
  onAutoplay,
  onLoadSugg,
  onUndo,
  onUndoGame,
  undoLabel,
  hideWinrate = false,
  replaySlot,
}: KplDraftBoardProps) {
  const [q, setQ] = useState("");
  const [laneFilter, setLaneFilter] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<"presence" | "winrate" | "name">("presence");
  const [allowWasteBan, setAllowWasteBan] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [busySec, setBusySec] = useState(0);
  const [bpMode, setBpMode] = useState<"obsidian" | "jade">(() => {
    try {
      const m = localStorage.getItem("kpl_bp_mode_v3");
      if (m === "obsidian" || m === "jade") return m;
      if (localStorage.getItem("kpl_bp_palette_v1") === "jade") return "jade";
      if (localStorage.getItem("kpl_bp_theme_v2") === "light") return "jade";
      return "obsidian";
    } catch { return "obsidian"; }
  });
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem("kpl_bp_voice_v1") !== "0"; } catch { return true; }
  });
  const [lockedFlash, setLockedFlash] = useState<{ side: "B" | "R"; slotIdx: number; token: number } | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const bpTheme: "dark" | "light" = bpMode === "jade" ? "light" : "dark";
  const bpPalette: "obsidian" | "jade" = bpMode;
  const [bpLayout, setBpLayout] = useState<"horizontal" | "wings">(() => {
    try { return (localStorage.getItem("kpl_bp_layout_v2") === "horizontal" ? "horizontal" : "wings"); } catch { return "wings"; }
  });
  const [showClash, setShowClash] = useState(false);
  useEffect(() => { try { localStorage.setItem("kpl_bp_mode_v3", bpMode); } catch {} }, [bpMode]);
  useEffect(() => { try { localStorage.setItem("kpl_bp_voice_v1", voiceEnabled ? "1" : "0"); } catch {} if (!voiceEnabled) stopHeroVoice(); }, [voiceEnabled]);
  useEffect(() => { try { localStorage.setItem("kpl_bp_layout_v2", bpLayout); } catch {} }, [bpLayout]);
  useEffect(() => () => {
    stopHeroVoice();
    if (lockTimerRef.current != null) window.clearTimeout(lockTimerRef.current);
  }, []);
  const [swapSel, setSwapSel] = useState<{ side: "B" | "R"; slotIdx: number } | null>(null);
  const [slotPerm, setSlotPerm] = useState<{ B: number[]; R: number[] }>({
    B: [0, 1, 2, 3, 4],
    R: [0, 1, 2, 3, 4],
  });

  const ser = state?.series;
  const cur = state?.current_step;
  const events: any[] = state?.events || [];

  // 追蹤最新 Pick 事件以自動播放英雄語音（跳過首次載入、換局、Ban 與盲選隱藏敵方）
  const prevEvtRef = useRef<{ key: string; len: number }>({ key: "", len: -1 });
  useEffect(() => {
    const gKey = `${state?.battle_id ?? ""}:${ser?.game_no ?? ""}`;
    const prev = prevEvtRef.current;
    if (prev.key !== gKey || prev.len < 0) {
      prevEvtRef.current = { key: gKey, len: events.length };
      return;
    }
    if (events.length > prev.len) {
      const last = events[events.length - 1];
      const isHiddenPeakOpp =
        !state?.finished && state?.is_peak_duel && state?.player_side !== "none" && state?.player_side !== "both" && last?.side !== state?.player_side;
      if (last?.action === "pick" && !isHiddenPeakOpp && last?.hero_id != null) {
        if (voiceEnabled) playHeroVoice(Number(last.hero_id));
        const sd: "B" | "R" = last.side === "R" ? "R" : "B";
        const sidePickArr = events.filter((x: any) => x.action === "pick" && x.side === sd);
        const evIdx = sidePickArr.length - 1;
        const dispSlot = slotPerm[sd].indexOf(evIdx);
        if (dispSlot >= 0) {
          setLockedFlash({ side: sd, slotIdx: dispSlot, token: Date.now() });
          if (lockTimerRef.current != null) window.clearTimeout(lockTimerRef.current);
          lockTimerRef.current = window.setTimeout(() => setLockedFlash(null), 750);
        }
      }
    }
    prevEvtRef.current = { key: gKey, len: events.length };
  }, [events.length, events, state?.battle_id, ser?.game_no, state?.finished, state?.is_peak_duel, state?.player_side, voiceEnabled, slotPerm]);

  // 新局或切換遊戲 ID 時重置換位順序
  useEffect(() => {
    setSlotPerm({ B: [0, 1, 2, 3, 4], R: [0, 1, 2, 3, 4] });
    setSwapSel(null);
  }, [state?.battle_id, ser?.game_no]);

  // 賽事 30 秒倒數計時器（每手自動重置）
  useEffect(() => {
    setSecondsLeft(30);
    if (!timerEnabled || !state || state.finished) return;
    const id = setInterval(() => {
      setSecondsLeft(s => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerEnabled, cur?.hand, state?.finished, state?.battle_id, ser?.game_no]);

  // BP 面板鍵盤快捷鍵（/ 搜尋、Esc 清空失焦、0-5 分路、Ctrl/Cmd+Z 撤回）
  useEffect(() => {
    if (mode === "replay") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const ae = document.activeElement as HTMLElement | null;
      const tag = ae?.tagName || "";
      const isEditing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!ae?.isContentEditable;
      if (isEditing) {
        if (e.key === "Escape" && ae === searchInputRef.current) {
          e.preventDefault();
          setQ("");
          searchInputRef.current?.blur();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (onUndo && !busy && events.length > 0 && !ser?.series_winner) {
          e.preventDefault();
          onUndo();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        if (q) setQ("");
        setSwapSel(null);
        searchInputRef.current?.blur();
        return;
      }
      if (state?.finished) return;
      if (e.key === "/") {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
        return;
      }
      if (e.key === "0") {
        e.preventDefault();
        setLaneFilter("");
        return;
      }
      if (e.key >= "1" && e.key <= "5") {
        const ln = KPL_LANES[Number(e.key) - 1];
        if (ln) {
          e.preventDefault();
          setLaneFilter(ln.key);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, busy, onUndo, events.length, ser?.series_winner, state?.finished, q]);

  // 思考中 / 載入中經過秒數計時器
  const isAnyBusy = !!(busy || aiThinking || suggLoading);
  useEffect(() => {
    if (!isAnyBusy) {
      setBusySec(0);
      return;
    }
    const id = window.setInterval(() => setBusySec(s => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isAnyBusy]);

  const baseStatusText = busyLabel
    || (suggLoading ? "參謀計算中" : "")
    || (aiThinking ? ((cur?.hand >= 19) ? "AI 深度思考中" : "AI 思考中") : "")
    || (busy ? "處理中" : "");
  const liveStatusText = baseStatusText ? (busySec >= 1 ? `${baseStatusText} · ${busySec}s` : baseStatusText) : "";

  const heroById = useMemo(() => {
    const m = new Map<number, HeroMetaItem>();
    heroesMeta.forEach(h => m.set(Number(h.hero_id), h));
    return m;
  }, [heroesMeta]);

  const heroNames: Record<number, string> = useMemo(() => {
    const m: Record<number, string> = {};
    heroesMeta.forEach(h => { m[Number(h.hero_id)] = h.hero_name; });
    return m;
  }, [heroesMeta]);

  const usedInGame = useMemo(() => new Set<number>(events.map(e => Number(e.hero_id))), [events]);
  const seriesUsedForCur = useMemo(() => new Set<number>(
    cur && cur.action === "pick" && !state?.is_peak_duel
      ? (cur.side === "B" ? (state?.blue_used_series || []) : (state?.red_used_series || []))
      : []
  ), [cur, state?.is_peak_duel, state?.blue_used_series, state?.red_used_series]);
  const oppSeriesUsedForBan = useMemo(() => new Set<number>(
    cur && cur.action === "ban" && !state?.is_peak_duel
      ? (cur.side === "B" ? (state?.red_used_series || []) : (state?.blue_used_series || []))
      : []
  ), [cur, state?.is_peak_duel, state?.blue_used_series, state?.red_used_series]);

  const blueUsedSet = useMemo(() => new Set<number>((state?.blue_used_series || []).map(Number)), [state?.blue_used_series]);
  const redUsedSet = useMemo(() => new Set<number>((state?.red_used_series || []).map(Number)), [state?.red_used_series]);
  const showSeriesLegend = !state?.is_peak_duel && (blueUsedSet.size > 0 || redUsedSet.size > 0);
  const seriesView = useMemo(() => {
    const ps = state?.player_side;
    const isPlayerPerspective = ps === "B" || ps === "R";
    const myUsed = ps === "R" ? redUsedSet : blueUsedSet;
    const oppUsed = ps === "R" ? blueUsedSet : redUsedSet;
    let onlyMineCnt = 0;
    let onlyOppCnt = 0;
    let bothCnt = 0;
    new Set<number>([...myUsed, ...oppUsed]).forEach(id => {
      const inM = myUsed.has(id);
      const inO = oppUsed.has(id);
      if (inM && inO) bothCnt++;
      else if (inM) onlyMineCnt++;
      else if (inO) onlyOppCnt++;
    });
    return {
      myUsed, oppUsed, onlyMineCnt, onlyOppCnt, bothCnt,
      mineTag: isPlayerPerspective ? "我用" : "藍用",
      oppTag: isPlayerPerspective ? "敵用" : "紅用",
      bothTag: "雙用",
      mineLabel: isPlayerPerspective ? "我方已選" : "藍方已選",
      oppLabel: isPlayerPerspective ? "對方已選" : "紅方已選",
      bothLabel: "雙方已選",
      mineTitle: isPlayerPerspective ? "我方在前面局已選（本局我方不可再選）" : "藍方在前面局已選（藍方不可再選，紅方可選）",
      oppTitle: isPlayerPerspective ? "僅對方在前面局已選（Pick 階段我方仍可選；Ban 階段預設鎖定）" : "紅方在前面局已選（紅方不可再選，藍方可選）",
      bothTitle: "雙方在前面局皆已選（本局雙方均不可再選）",
    };
  }, [state?.player_side, blueUsedSet, redUsedSet]);

  const pool = useMemo(() => {
    let arr = [...heroesMeta];
    if (laneFilter) {
      arr = arr.filter(h => normalizeLaneKey(h.lane) === laneFilter);
    }
    if (q.trim()) {
      const nq = q.trim();
      const sq = toSimplified(nq);
      arr = arr.filter(h =>
        h.hero_name.includes(nq) || h.hero_name.includes(sq) ||
        (h.lane || "").includes(nq) || (h.lane || "").includes(sq)
      );
    }
    arr.sort((a, b) => {
      if (sortBy === "presence") return (b.presence_rate ?? 0) - (a.presence_rate ?? 0) || (b.picks ?? 0) - (a.picks ?? 0);
      if (sortBy === "winrate") return (b.winrate ?? 0.5) - (a.winrate ?? 0.5) || (b.picks ?? 0) - (a.picks ?? 0);
      return a.hero_name.localeCompare(b.hero_name);
    });
    return arr;
  }, [heroesMeta, laneFilter, q, sortBy]);

  // 解析雙方實際 Ban 與 Pick 事件列表（按登場順序對應 slot 0..4）
  const banEvents: Record<"B" | "R", any[]> = useMemo(() => ({
    B: events.filter(e => e.action === "ban" && e.side === "B"),
    R: events.filter(e => e.action === "ban" && e.side === "R"),
  }), [events]);

  const pickEvents: Record<"B" | "R", any[]> = useMemo(() => ({
    B: events.filter(e => e.action === "pick" && e.side === "B"),
    R: events.filter(e => e.action === "pick" && e.side === "R"),
  }), [events]);

  // 計算當前藍紅勝率（未開始或無選角預設 50/50）
  const blueWr = state?.live_winrate?.blue_winrate ?? 0.5;
  const redWr = state?.live_winrate?.red_winrate ?? (1 - blueWr);

  const handleSlotClick = (side: "B" | "R", slotIdx: number, hasHero: boolean) => {
    if (!hasHero || mode === "replay") return;
    if (!swapSel) {
      setSwapSel({ side, slotIdx });
      return;
    }
    if (swapSel.side !== side) {
      setSwapSel({ side, slotIdx });
      return;
    }
    if (swapSel.slotIdx === slotIdx) {
      setSwapSel(null);
      return;
    }
    setSlotPerm(prev => {
      const next = [...prev[side]];
      const tmp = next[swapSel.slotIdx];
      next[swapSel.slotIdx] = next[slotIdx];
      next[slotIdx] = tmp;
      return { ...prev, [side]: next };
    });
    setSwapSel(null);
  };

  const alignByLane = () => {
    const orderFor = (side: "B" | "R") => {
      const picks = pickEvents[side];
      const lockedAll = mode === "replay" || !!state?.finished || picks.length >= 5;
      const resolved = resolveKplPickLanes(
        picks.map(ev => {
          const hid = Number(ev.hero_id);
          const hm = heroById.get(hid);
          return {
            name: ev.hero || (hid ? heroNames[hid] : "") || "",
            defaultLane: hm?.lane,
            explicitLane: mode === "replay" ? ev.lane : undefined,
          };
        }),
        lockedAll
      );
      const idxs = [0, 1, 2, 3, 4];
      idxs.sort((a, b) => {
        const hasA = a < picks.length;
        const hasB = b < picks.length;
        if (hasA !== hasB) return hasA ? -1 : 1;
        if (!hasA) return a - b;
        const la = resolved[a]?.lane || "";
        const lb = resolved[b]?.lane || "";
        const oa = LANE_ORDER[la] ?? 99;
        const ob = LANE_ORDER[lb] ?? 99;
        return oa - ob || a - b;
      });
      return idxs;
    };
    setSlotPerm({ B: orderFor("B"), R: orderFor("R") });
    setSwapSel(null);
  };

  // 全局已用英雄依場次歷史分組（BO5/BO7 用）
  const globalHistory = useMemo(() => {
    if (!ser || ser.format === "single") return null;
    const hist: any[] = ser.games_history || [];
    const listA: { gameNo: number; heroes: string[] }[] = [];
    const listB: { gameNo: number; heroes: string[] }[] = [];
    hist.forEach(gh => {
      if (gh.is_peak_duel) return;
      const aWasBlue = gh.blue_team === ser.team_a;
      listA.push({ gameNo: gh.game_no, heroes: aWasBlue ? (gh.blue_picks || []) : (gh.red_picks || []) });
      listB.push({ gameNo: gh.game_no, heroes: aWasBlue ? (gh.red_picks || []) : (gh.blue_picks || []) });
    });
    return { listA, listB };
  }, [ser]);

  const seqSteps: any[] = state?.sequence || [];

  const sideData = (side: "B" | "R") => {
    const teamName = side === "B" ? (state.blue_team || "藍方") : (state.red_team || "紅方");
    const teamRoster = rosters[teamName] || {};
    const sidePicks = pickEvents[side];
    const perm = slotPerm[side];
    const lockedAll = mode === "replay" || !!state.finished || sidePicks.length >= 5;
    const resolvedLanes = resolveKplPickLanes(
      sidePicks.map(ev => {
        const hid = Number(ev.hero_id);
        return { name: ev.hero || (hid ? heroNames[hid] : "") || "", defaultLane: heroById.get(hid)?.lane, explicitLane: mode === "replay" ? ev.lane : undefined };
      }),
      lockedAll
    );
    const laneCounts: Record<string, number> = {};
    const flexHintLanes = new Set<string>();
    resolvedLanes.forEach(r => {
      if (r.lane && !r.isFlexPending) laneCounts[r.lane] = (laneCounts[r.lane] || 0) + 1;
      if (r.isFlexPending) r.flexOptions.forEach(opt => flexHintLanes.add(opt));
    });
    const isPeakHiddenOpp = !state.finished && state.is_peak_duel && state.player_side !== "none" && state.player_side !== "both" && state.player_side !== side;
    const lastEv = sidePicks.length ? sidePicks[sidePicks.length - 1] : undefined;
    const lastIdx = sidePicks.length - 1;
    const lastLane = lastEv ? resolvedLanes[lastIdx] : undefined;
    const latestPick: FocusActionItem | undefined = lastEv ? {
      action: "pick",
      hand: lastEv.hand,
      hero_id: Number(lastEv.hero_id),
      hero_name: lastEv.hero || heroNames[Number(lastEv.hero_id)] || "",
      lane: lastLane?.lane,
      player: lastLane?.lane ? teamRoster[lastLane.lane] : undefined,
    } : undefined;
    const sideAll = events.filter(e => e.side === side && (e.action === "ban" || e.action === "pick"));
    const lastAny = sideAll.length ? sideAll[sideAll.length - 1] : undefined;
    const latestAction: FocusActionItem | undefined =
      !state.finished && sidePicks.length < 5 && lastAny?.action === "ban"
        ? {
            action: "ban",
            hand: lastAny.hand,
            hero_id: Number(lastAny.hero_id),
            hero_name: lastAny.hero || heroNames[Number(lastAny.hero_id)] || "",
          }
        : (latestPick || (lastAny ? {
            action: "ban",
            hand: lastAny.hand,
            hero_id: Number(lastAny.hero_id),
            hero_name: lastAny.hero || heroNames[Number(lastAny.hero_id)] || "",
          } : undefined));
    return { teamName, teamRoster, sidePicks, perm, lockedAll, resolvedLanes, laneCounts, flexHintLanes, isPeakHiddenOpp, latestPick, latestAction };
  };

  const renderSlotContent = (side: "B" | "R", slotIdx: number, d: ReturnType<typeof sideData>, modeStyle: "portrait" | "wing") => {
    const evIdx = d.perm[slotIdx];
    const ev = d.sidePicks[evIdx];
    const isActivePick = !state.finished && !state.is_peak_duel && cur?.side === side && cur?.action === "pick" && d.sidePicks.length === slotIdx;
    const hid = ev ? Number(ev.hero_id) : undefined;
    const hName = ev?.hero || (hid ? heroNames[hid] : "") || "";
    const laneInfo = ev ? d.resolvedLanes[evIdx] : undefined;
    const lMeta = laneInfo?.lane ? laneMetaOf(laneInfo.lane) : undefined;
    const playerName = laneInfo?.isFlexPending ? "搖擺位" : (laneInfo?.lane ? d.teamRoster[laneInfo.lane] : undefined);
    const isSwap = swapSel?.side === side && swapSel?.slotIdx === slotIdx;
    const isJustLocked = !!ev && lockedFlash?.side === side && lockedFlash?.slotIdx === slotIdx;
    const pickHand = ev?.hand ?? PICK_HANDS[side][evIdx] ?? PICK_HANDS[side][slotIdx];
    const baseCls = modeStyle === "portrait" ? "bp-portrait-slot" : "bp-w-slot";
    const cls = [baseCls, ev ? "filled" : "", isActivePick ? (side === "B" ? "active-b" : "active-r") : "", isSwap ? "swap-selected" : "", isJustLocked ? "just-locked" : ""].filter(Boolean).join(" ");

    return (
      <div
        key={`${side}-${modeStyle}-${slotIdx}`}
        data-side={side}
        className={cls}
        onClick={() => handleSlotClick(side, slotIdx, !!ev)}
        title={ev && mode !== "replay" ? "點擊可與同隊互換分路" : undefined}
      >
        {ev ? (
          <>
            <HeroSplash id={hid} name={hName} variant={modeStyle === "portrait" ? "portrait" : "banner"} />
            <div className={modeStyle === "portrait" ? "bp-portrait-scrim" : (side === "B" ? "bp-w-scrim-b" : "bp-w-scrim-r")} />
            {modeStyle === "portrait" ? (
              <>
                <div className="bp-portrait-top">
                  <span className="bp-portrait-lane-badge"><LaneIcon lane={laneInfo?.lane} size={11} /></span>
                  <span>#{pickHand}</span>
                </div>
                <div className="bp-portrait-foot">
                  <div className="bp-portrait-name">{hName}</div>
                  <div className="bp-portrait-sub">{playerName || lMeta?.short || "已鎖定"}</div>
                </div>
              </>
            ) : (
              <>
                <span className="bp-w-hand">#{pickHand}</span>
                <div className="bp-w-meta">
                  <div style={{ minWidth: 0 }}>
                    <div className="bp-w-hero">{hName}</div>
                    <div className="bp-w-sub">{playerName || lMeta?.label || `Pick ${slotIdx + 1}`}</div>
                  </div>
                  <span className="bp-portrait-lane-badge"><LaneIcon lane={laneInfo?.lane} size={12} /></span>
                </div>
              </>
            )}
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            {d.isPeakHiddenOpp ? (
              <span className="bp-w-empty-idx">?</span>
            ) : isActivePick ? (
              <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: ".1em", color: side === "B" ? "var(--bp-blue)" : "var(--bp-red)" }}>PICK #{pickHand}</span>
            ) : (
              <span className="bp-w-empty-idx">{modeStyle === "wing" ? `${side}${slotIdx + 1}` : "—"}</span>
            )}
          </div>
        )}
      </div>
    );
  };

  const isPeakHuman = state?.is_peak_duel && state?.player_side !== "none" && state?.player_side !== "both";
  const canPickAnySide = mode === "sandbox" || myTurn;
  const blueD = sideData("B");
  const redD = sideData("R");
  const phaseText = phaseBadge(cur?.hand, state.is_peak_duel, state.finished, cur?.action, cur?.side);

  const centerPoolNode = (
    <div className="bp-pool-box">
          {bpLayout === "wings" && (
            <div className="bp-w-focus-bar">
              {(["B", "R"] as const).map(side => {
                const d = side === "B" ? blueD : redD;
                const act = d.latestAction;
                const show = act && !d.isPeakHiddenOpp;
                const isBan = show && act.action === "ban";
                return (
                  <div key={side} className={`bp-w-focus-mini ${side === "B" ? "b" : "r"}${isBan ? " is-ban" : ""}`}>
                    {show ? (
                      <>
                        <HeroSplash id={act.hero_id} name={act.hero_name} variant="banner" />
                        <div className={`bp-focus-scrim${isBan ? " ban" : ""}`} />
                        {isBan && <span className="bp-wm-sub">BAN{act.hand ? ` #${act.hand}` : ""}</span>}
                        <span className="bp-wm-name">{act.hero_name}</span>
                      </>
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--bp-tx-mute)" }}>{d.teamName}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {/* 工具控制條 & 20 手進度軌 */}
          <div className="row-between" style={{ marginBottom: 8, gap: 6 }}>
            <div className="small" style={{ fontWeight: 700 }}>
              {swapSel ? (
                <span style={{ color: "var(--amber)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <ArrowLeftRight size={13} strokeWidth={2} />
                  已選中 {swapSel.side} 隊第 {swapSel.slotIdx + 1} 席，請點同隊另一席互換分路（
                  <span style={{ textDecoration: "underline", cursor: "pointer" }} onClick={() => setSwapSel(null)}>取消</span>）
                </span>
              ) : (
                <span className="mute2" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {mode === "replay"
                    ? "歷史賽事 20 手 BP 時序還原（對應實際對位分路）"
                    : state.finished
                    ? <><CheckCircle2 size={13} strokeWidth={2} color="var(--green)" /> 本局 BP 已完成（可點席位互換分路，或撤回重下）</>
                    : mode === "sandbox"
                    ? `自由沙盤：輪到 ${cur?.side === "B" ? "藍方" : "紅方"} ${cur?.action === "ban" ? "Ban" : "Pick"}（可點步驟回溯）`
                    : `可用英雄 ${state.available_count ?? pool.length} 位（可點步驟回溯）`}
                </span>
              )}
            </div>
          </div>

          {liveStatusText && (
            <div className="bp-thinking-bar" role="status" aria-live="polite">
              <Loader2 size={13} strokeWidth={2.5} className="bp-spin" />
              <span>{liveStatusText}</span>
            </div>
          )}

          {!state.is_peak_duel && seqSteps.length > 0 && (
            <div className="bp-ruler">
              {PHASE_GROUPS.map(pg => {
                const groupSteps = seqSteps.filter((s: any) => pg.hands.includes(s.hand));
                if (!groupSteps.length) return null;
                const isActiveGrp = !state.finished && pg.hands.includes(cur?.hand);
                return (
                  <div key={pg.key} className={`bp-ruler-grp${isActiveGrp ? " active" : ""}`}>
                    <span className="bp-ruler-lbl">{pg.label}</span>
                    {groupSteps.map((s: any) => {
                      const ev = events.find((x: any) => x.hand === s.hand);
                      const cls = ev
                        ? (ev.action === "ban" ? "done-ban" : ev.side === "B" ? "done-b" : "done-r")
                        : (cur?.hand === s.hand ? "cur" : "");
                      const canJump = !!ev && !!onUndo && mode !== "replay" && !ser?.series_winner;
                      const stepsBack = ev ? events.length - events.indexOf(ev) : 0;
                      return (
                        <span
                          key={s.hand}
                          className={`bp-ruler-dot ${cls} ${canJump ? "jump" : ""}`}
                          onClick={() => canJump && onUndo && onUndo(stepsBack)}
                          title={
                            ev
                              ? `#${s.hand} ${ev.action === "ban" ? "Ban" : "Pick"} ${ev.hero || heroNames[ev.hero_id] || ""}${canJump ? "（點擊回溯）" : ""}`
                              : `#${s.hand} ${s.side === "B" ? "藍" : "紅"} ${s.action}`
                          }
                        >
                          {s.hand}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* 回放專屬控制插槽 */}
          {replaySlot && <div style={{ marginBottom: 10 }}>{replaySlot}</div>}

          {/* AI 參謀建議欄 */}
          {sugg && sugg.rows?.length > 0 && !state.finished && (
            <div className="bp-advisor-box">
              <div className="bp-advisor-head">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Zap size={13} strokeWidth={2} color="var(--bp-gold)" /> 戰術參謀推薦（點擊採用 · {cur?.side === "B" ? "藍方" : "紅方"} {cur?.action === "ban" ? "Ban" : "Pick"}）
                </span>
                <span style={{ fontSize: 10, color: "var(--bp-tx-mute)", fontWeight: 600 }}>TOP {sugg.rows.length}</span>
              </div>
              <div className="bp-advisor-grid">
                {sugg.rows.map((r: any, idx: number) => {
                  const wr = r.my_winrate ?? (cur?.side === "R" ? 1 - r.projected_winrate : r.projected_winrate);
                  const isBan = (r.action || cur?.action) === "ban";
                  return (
                    <button
                      key={r.hero_id}
                      type="button"
                      className="bp-advisor-card"
                      disabled={!canPickAnySide || busy}
                      onClick={() => canPickAnySide && onMove && onMove(r.hero_id)}
                    >
                      <span className="bp-advisor-rank">{idx + 1}</span>
                      <HeroIcon id={r.hero_id} name={r.hero} size={28} />
                      <div className="bp-advisor-info">
                        <div className="bp-advisor-name">{r.hero}</div>
                        <div className="bp-advisor-meta">
                          {isBan ? (
                            r.delta != null ? `防搶 ${r.delta > 0 ? "+" : ""}${(r.delta * 100).toFixed(1)}pp` : "建議 Ban"
                          ) : (
                            `我方 ${fmtPct(wr)}${r.delta != null ? ` (${r.delta > 0 ? "+" : ""}${(r.delta * 100).toFixed(1)}pp)` : ""}`
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* BO7 第 7 局巔峰對決盲選面板 */}
          {!state.finished && isPeakHuman && setPeakDraft && onPeakSubmit && (
            <div className="bp-peak-panel">
              <div className="row-between" style={{ marginBottom: 6 }}>
                <b style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13 }}>
                  <Flame size={15} strokeWidth={2} color="var(--bp-gold)" /> 第 7 局 · 巔峰對決真實盲選（互不可見 · 解禁全局 · 允許鏡像）
                </b>
                <span className="pill pill-amber">已盲選 {peakDraft.length}/5</span>
              </div>
              <div className="row" style={{ gap: 6, marginBottom: 8, minHeight: 32 }}>
                {peakDraft.map(hid => (
                  <span
                    key={hid}
                    className={`chip ${state.player_side === "B" ? "pick-b" : "pick-r"}`}
                    style={{ gap: 6, cursor: "pointer" }}
                    onClick={() => setPeakDraft(prev => prev.filter(x => x !== hid))}
                  >
                    <HeroIcon id={hid} name={heroNames[hid]} size={20} />
                    <b>{heroNames[hid] || hid}</b> <X size={12} strokeWidth={2} />
                  </span>
                ))}
                {peakDraft.length === 0 && <span className="small mute2">點下方英雄頭像秘密選出 5 人終極體系…</span>}
              </div>
              <div className="row">
                <button className="btn btn-primary btn-sm" disabled={busy || peakDraft.length !== 5} onClick={() => onPeakSubmit(peakDraft)}>
                  <Flame size={13} strokeWidth={2} /> 鎖定 5 人陣容 · 同步開牌
                </button>
                <button className="btn btn-sm" disabled={busy} onClick={() => onPeakSubmit([])}>
                  <Bot size={13} strokeWidth={2} /> AI 幫我盲選並開牌
                </button>
                <button className="btn btn-sm" disabled={busy || !peakDraft.length} onClick={() => setPeakDraft([])}>
                  清空
                </button>
              </div>
            </div>
          )}

          {/* 英雄選擇池（對戰或模擬未結束時顯示） */}
          {mode !== "replay" && !state.finished && (
            <>
              <div className="bp-filter-bar">
                <div className="bp-filter-tabs">
                  <div style={{ position: "relative", display: "inline-flex", alignItems: "center", marginRight: 6 }}>
                    <input ref={searchInputRef} className="bp-search-inp" placeholder="搜尋英雄…" value={q} onChange={e => setQ(e.target.value)} />
                    {q && (
                      <button
                        type="button" onClick={() => setQ("")} aria-label="清除搜尋"
                        style={{ position: "absolute", right: 5, background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--bp-tx-mute)", display: "inline-flex" }}
                      >
                        <X size={12} strokeWidth={2} />
                      </button>
                    )}
                  </div>
                  <button type="button" className={`bp-ftab ${laneFilter === "" ? "on" : ""}`} onClick={() => setLaneFilter("")}>全部</button>
                  {KPL_LANES.map(ln => (
                    <button key={ln.key} type="button" className={`bp-ftab ${laneFilter === ln.key ? "on" : ""}`} onClick={() => setLaneFilter(ln.key)}>{ln.short}</button>
                  ))}
                  <button type="button" className={`bp-ftab ${onlyAvailable ? "on" : ""}`} onClick={() => setOnlyAvailable(v => !v)} title="只顯示當前可選英雄">僅可用</button>
                </div>

                <div className="row" style={{ gap: 5 }}>
                  <select value={sortBy} onChange={e => setSortBy(e.target.value as any)}>
                    <option value="presence">熱度 BP%</option>
                    <option value="winrate">KPL 勝率</option>
                    <option value="name">名稱排序</option>
                  </select>
                  {state.player_side === "none" && !state.is_peak_duel && onAuto && (
                    <button className="btn btn-sm" disabled={busy} onClick={onAuto}>AI 走一步</button>
                  )}
                  {state.player_side === "none" && state.is_peak_duel && onAutoplay && (
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={onAutoplay}><Flame size={12} strokeWidth={2} /> 雙方盲選開牌</button>
                  )}
                  {mode === "sandbox" && !state.is_peak_duel && (
                    <>
                      {onAuto && <button className="btn btn-sm" disabled={busy} onClick={onAuto}>AI 代走此手</button>}
                      {onLoadSugg && (
                        <button className="btn btn-sm" disabled={busy || suggLoading} onClick={onLoadSugg}>
                          {suggLoading ? <><Loader2 size={12} className="bp-spin" /> 計算中…</> : <><Zap size={12} strokeWidth={2} /> 參謀</>}
                        </button>
                      )}
                    </>
                  )}
                  {cur?.action === "ban" && oppSeriesUsedForBan.size > 0 && (
                    <label className="bp-tb-check" title="預設鎖定敵方已用英雄防浪費 Ban 位">
                      <input type="checkbox" checked={allowWasteBan} onChange={e => setAllowWasteBan(e.target.checked)} />
                      允許 Ban 敵已用
                    </label>
                  )}
                  <span
                    className="hide-sm"
                    style={{ fontSize: 11, color: "var(--bp-tx-mute)", whiteSpace: "nowrap", marginLeft: 4 }}
                  >
                    快捷鍵: / 搜尋 · 0-5 分路 · Ctrl+Z 撤回
                  </span>
                </div>
              </div>

          {state.is_peak_duel ? (
            <div className="bp-peak-unlock-note">
              <Flame size={12} strokeWidth={2} />
              <span>巔峰對決已解禁全局 · 所有英雄可自由盲選</span>
            </div>
          ) : showSeriesLegend ? (
            <div className="bp-series-legend" aria-label="系列賽已選圖例">
              <span className="bp-sl-item mine" title={seriesView.mineTitle}>
                <span className="bp-sl-swatch" />
                <span>{seriesView.mineLabel}</span>
                <span className="bp-sl-cnt">{seriesView.onlyMineCnt}</span>
              </span>
              <span className="bp-sl-item opp" title={seriesView.oppTitle}>
                <span className="bp-sl-swatch" />
                <span>{seriesView.oppLabel}</span>
                <span className="bp-sl-cnt">{seriesView.onlyOppCnt}</span>
              </span>
              <span className="bp-sl-item both" title={seriesView.bothTitle}>
                <span className="bp-sl-swatch" />
                <span>{seriesView.bothLabel}</span>
                <span className="bp-sl-cnt">{seriesView.bothCnt}</span>
              </span>
            </div>
          ) : null}

              <div className="bp-pool-grid">
                {pool.map(h => {
                  const blockedThisGame = !state.is_peak_duel
                    ? usedInGame.has(h.hero_id)
                    : (isPeakHuman ? peakDraft.includes(h.hero_id) : (cur ? (state.picks?.[cur.side] || []).includes(h.hero_id) : false));
                  const blockedSeries = seriesUsedForCur.has(h.hero_id);
                  const blockedOppBan = !allowWasteBan && oppSeriesUsedForBan.has(h.hero_id);
                  const used = blockedThisGame || blockedSeries || blockedOppBan;
                  if (onlyAvailable && used) return null;
                  const pickable = isPeakHuman ? (!used && !busy && peakDraft.length < 5) : (canPickAnySide && !used && !busy);
                  const lMeta = laneMetaOf(h.lane);
                  const evUsed = events.find(e => Number(e.hero_id) === h.hero_id);
                  const bpPct = h.presence_rate != null && h.presence_rate > 0 ? `${Math.round(h.presence_rate * 100)}%` : "";
                  const wrPct = h.winrate != null && (h.picks || 0) > 0 ? `${Math.round(h.winrate * 100)}%` : "";
                  const inMine = !state.is_peak_duel && seriesView.myUsed.has(h.hero_id);
                  const inOpp = !state.is_peak_duel && seriesView.oppUsed.has(h.hero_id);
                  const seriesKind: "" | "mine" | "opp" | "both" = inMine && inOpp ? "both" : inMine ? "mine" : inOpp ? "opp" : "";
                  const seriesTag = seriesKind === "both" ? seriesView.bothTag : seriesKind === "mine" ? seriesView.mineTag : seriesKind === "opp" ? seriesView.oppTag : "";
                  const seriesTip = seriesKind === "both" ? seriesView.bothLabel : seriesKind === "mine" ? seriesView.mineLabel : seriesKind === "opp" ? seriesView.oppLabel : "";
                  const titleText = [
                    h.hero_name,
                    lMeta?.label || h.lane || "",
                    bpPct ? `BP率 ${bpPct}` : "",
                    wrPct ? `勝率 ${wrPct}` : "",
                    seriesTip ? `系列賽：${seriesTip}` : "",
                  ].filter(Boolean).join(" · ");

                  return (
                    <div
                      key={h.hero_id}
                      className={`bp-pool-card ${used ? "used" : pickable ? "pickable" : ""}${seriesKind ? ` series-${seriesKind}` : ""}`}
                      title={titleText}
                      onClick={() => {
                        if (!pickable) return;
                        if (isPeakHuman && setPeakDraft) {
                          setPeakDraft(prev => {
                            if (prev.includes(h.hero_id) || prev.length >= 5) return prev;
                            if (voiceEnabled) playHeroVoice(h.hero_id);
                            return [...prev, h.hero_id];
                          });
                        } else if (onMove) {
                          onMove(h.hero_id);
                        }
                      }}
                    >
                      <HeroIcon id={h.hero_id} name={h.hero_name} size={66} ban={used} />
                      <div className="bp-pc-scrim" />
                      {seriesKind && (
                        <span className={`bp-pc-series ${seriesKind}`}>{seriesTag}</span>
                      )}
                      {evUsed ? (
                        <span className="bp-pc-badge" style={{ background: evUsed.action === "ban" ? "#be123c" : evUsed.side === "B" ? "#1d4ed8" : "#be123c" }}>
                          {evUsed.action === "ban" ? "禁" : evUsed.side}
                        </span>
                      ) : blockedOppBan ? (
                        <span className="bp-pc-badge" style={{ background: "#475569" }}>鎖</span>
                      ) : blockedSeries ? (
                        <span className="bp-pc-badge" style={{ display: "inline-flex" }}><Lock size={9} /></span>
                      ) : sortBy === "winrate" && wrPct ? (
                        <span className="bp-pc-badge">{wrPct}</span>
                      ) : sortBy === "presence" && bpPct ? (
                        <span className="bp-pc-badge">{bpPct}</span>
                      ) : null}
                      <span className="bp-pc-name">{h.hero_name}</span>
                      {lMeta && <span className="bp-pc-lane" style={{ backgroundColor: lMeta.color }} />}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {state.finished && (
            <div className="bp-finished-card">
              <div className="row-between" style={{ marginBottom: 3 }}>
                <b style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13 }}><Flag size={13} strokeWidth={2} color="var(--bp-gold)" /> 雙方 10 人陣容已鎖定</b>
                {!hideWinrate && state?.live_winrate?.verdict_text && <span className="small muted">{state.live_winrate.verdict_text}</span>}
              </div>
              <div className="small mute2">
                {mode === "replay"
                  ? "可拖動上方拉桿檢視每手禁用與選角順序，或點擊頂部「AI 重演接管」改寫 BP。"
                  : "點擊同一側任意兩位英雄可互換分路（或點「對齊五路」自動排齊）。"}
              </div>
            </div>
          )}
    </div>
  );

  const scoreCenterNode = (
    <BpScoreCenter
      ser={ser} mode={mode} cur={cur} finished={!!state.finished} isPeak={!!state.is_peak_duel}
      aiThinking={aiThinking} timerEnabled={timerEnabled} secondsLeft={secondsLeft}
      hideWinrate={hideWinrate} blueWr={blueWr} redWr={redWr} phaseText={phaseText}
      busyStatus={liveStatusText || undefined}
    />
  );

  const buildClashItems = (d: ReturnType<typeof sideData>) =>
    d.sidePicks.map((ev, idx) => {
      const hid = Number(ev.hero_id);
      const ln = d.resolvedLanes[idx]?.lane;
      return { hero_id: hid, hero_name: ev.hero || heroNames[hid] || "", lane: ln, player: ln ? d.teamRoster[ln] : undefined };
    });

  return (
    <div className="kpl-broadcast" data-bp-theme={bpTheme} data-bp-palette={bpPalette} data-bp-layout={bpLayout}>
      <div className="bp-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <div className="bp-seg" role="group" aria-label="BP 主題切換">
            <button type="button" className={bpMode === "obsidian" ? "on" : ""} onClick={() => setBpMode("obsidian")} title="曜石藍緋（深色）">
              <span className="bp-palette-dot obsidian" />曜石
            </button>
            <button type="button" className={bpMode === "jade" ? "on" : ""} onClick={() => setBpMode("jade")} title="玉石（淺色 · 融合挑盃金韻）">
              <span className="bp-palette-dot jade" />玉石
            </button>
          </div>
          <div className="bp-seg" role="group" aria-label="BP 版面切換">
            <button type="button" className={bpLayout === "wings" ? "on" : ""} onClick={() => { setBpLayout("wings"); setShowClash(false); }}><Columns3 size={12} /> 兩翼</button>
            <button type="button" className={bpLayout === "horizontal" ? "on" : ""} onClick={() => { setBpLayout("horizontal"); setShowClash(false); }}><Rows3 size={12} /> 橫排</button>
          </div>
          {(pickEvents.B.length > 0 || pickEvents.R.length > 0) && (
            <button type="button" className={`bp-tb-btn ${showClash ? "active" : ""}`} onClick={() => setShowClash(v => !v)}>
              <LayoutGrid size={12} /> 對陣海報
            </button>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`bp-tb-btn ${voiceEnabled ? "active" : ""}`}
            onClick={() => setVoiceEnabled(v => !v)}
            title={voiceEnabled ? "點擊靜音英雄出場語音" : "點擊開啟英雄出場語音"}
          >
            {voiceEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />} 語音
          </button>
          <BpBgmPicker isPeakDuel={!!state?.is_peak_duel} gameKey={`${state?.battle_id ?? ""}:${ser?.game_no ?? ""}`} />
          {(pickEvents.B.length >= 2 || pickEvents.R.length >= 2) && (
            <button type="button" className="bp-tb-btn" onClick={alignByLane}><Columns2 size={12} /> 對齊五路</button>
          )}
          {mode !== "replay" && onUndo && events.length > 0 && !ser?.series_winner && (
            <button type="button" className="bp-tb-btn" disabled={busy} onClick={() => onUndo()}>
              <Undo2 size={12} /> {state.is_peak_duel && state.finished ? "撤回盲選" : (undoLabel || "撤回")}
            </button>
          )}
          {mode !== "replay" && onUndoGame && ser?.can_undo_game && events.length === 0 && (
            <button type="button" className="bp-tb-btn" disabled={busy} onClick={onUndoGame}><Undo2 size={12} /> 退回上局</button>
          )}
          {mode !== "replay" && (
            <label className="bp-tb-check"><input type="checkbox" checked={timerEnabled} onChange={e => setTimerEnabled(e.target.checked)} /><Timer size={12} /> 30s</label>
          )}
        </div>
      </div>

      {showClash ? (
        <div className="bp-h-stage">
          <div className="bp-w-board">
            <div className="bp-dock-side b">
              <TeamBadge team={blueD.teamName} side="B" size={34} />
              <div className="bp-dock-team-wrap"><div className="bp-dock-team">{blueD.teamName}</div><span className="bp-dock-side-tag">BLUE SIDE</span></div>
            </div>
            {scoreCenterNode}
            <div className="bp-dock-side r">
              <TeamBadge team={redD.teamName} side="R" size={34} />
              <div className="bp-dock-team-wrap"><div className="bp-dock-team">{redD.teamName}</div><span className="bp-dock-side-tag">RED SIDE</span></div>
            </div>
          </div>
          <BpShowcaseClash
            blueItems={buildClashItems(blueD)}
            redItems={buildClashItems(redD)}
            blueBans={banEvents.B.map(e => ({ hero_id: Number(e.hero_id), hero_name: e.hero || heroNames[Number(e.hero_id)] || "", hand: e.hand }))}
            redBans={banEvents.R.map(e => ({ hero_id: Number(e.hero_id), hero_name: e.hero || heroNames[Number(e.hero_id)] || "", hand: e.hand }))}
            heroNames={heroNames}
            blueTeam={blueD.teamName}
            redTeam={redD.teamName}
          />
          <BpUsedStrip ser={ser} globalHistory={globalHistory} />
        </div>
      ) : bpLayout === "horizontal" ? (
        <div className="bp-h-stage">
          <div className="bp-dock">
            <div className="bp-dock-side b">
              <div className="bp-dock-id b">
                <TeamBadge team={blueD.teamName} side="B" size={32} />
                <div className="bp-dock-team-wrap"><div className="bp-dock-team">{blueD.teamName}</div><span className="bp-dock-side-tag">BLUE SIDE</span></div>
              </div>
              <BpMiniBans side="B" banEvents={banEvents.B} banHands={BAN_HANDS.B} cur={cur} finished={!!state.finished} isPeak={!!state.is_peak_duel} heroNames={heroNames} />
            </div>
            {scoreCenterNode}
            <div className="bp-dock-side r">
              <div className="bp-dock-id r">
                <TeamBadge team={redD.teamName} side="R" size={32} />
                <div className="bp-dock-team-wrap"><div className="bp-dock-team">{redD.teamName}</div><span className="bp-dock-side-tag">RED SIDE</span></div>
              </div>
              <BpMiniBans side="R" banEvents={banEvents.R} banHands={BAN_HANDS.R} cur={cur} finished={!!state.finished} isPeak={!!state.is_peak_duel} heroNames={heroNames} />
            </div>
          </div>
          <div className="bp-h-duo">
            {(["B", "R"] as const).map(side => {
              const d = side === "B" ? blueD : redD;
              const isTurning = !state.finished && cur?.side === side;
              return (
                <div key={side} className="bp-h-side">
                  <BpFocusBanner side={side} teamName={d.teamName} teamRoster={d.teamRoster} latestAction={d.latestAction} heroNames={heroNames} isTurning={isTurning} isPeakHidden={d.isPeakHiddenOpp} />
                  <div className="bp-strip-picks">{[0, 1, 2, 3, 4].map(i => renderSlotContent(side, i, d, "portrait"))}</div>
                  <BpLaneLamps laneCounts={d.laneCounts} flexHintLanes={d.flexHintLanes} />
                </div>
              );
            })}
          </div>
          {centerPoolNode}
          <BpUsedStrip ser={ser} globalHistory={globalHistory} />
        </div>
      ) : (
        <div className="bp-h-stage">
          <div className="bp-w-board">
            <div className="bp-dock-side b">
              <TeamBadge team={blueD.teamName} side="B" size={34} />
              <div className="bp-dock-team-wrap"><div className="bp-dock-team">{blueD.teamName}</div><span className="bp-dock-side-tag">BLUE SIDE · 先手</span></div>
            </div>
            {scoreCenterNode}
            <div className="bp-dock-side r">
              <TeamBadge team={redD.teamName} side="R" size={34} />
              <div className="bp-dock-team-wrap"><div className="bp-dock-team">{redD.teamName}</div><span className="bp-dock-side-tag">RED SIDE · 末手</span></div>
            </div>
          </div>
          <div className="bp-w-arena">
            {(["B", "R"] as const).map(side => {
              const d = side === "B" ? blueD : redD;
              const isBanP1 = !state.finished && !state.is_peak_duel && cur?.side === side && cur?.action === "ban" && (cur?.hand ?? 0) <= 4;
              const isBanP2 = !state.finished && !state.is_peak_duel && cur?.side === side && cur?.action === "ban" && (cur?.hand ?? 0) >= 11 && (cur?.hand ?? 0) <= 16;
              const wingEl = (
                <div key={side} className={`bp-w-wing ${side === "R" ? "r" : "b"}`}>
                  <div className={`bp-w-banbar ${side === "R" ? "r" : "b"}${isBanP1 ? " is-active" : ""}`}>
                    <span className="bp-w-banlabel">BAN P1</span>
                    <BpMiniBans side={side} banEvents={banEvents[side]} banHands={BAN_HANDS[side]} cur={cur} finished={!!state.finished} isPeak={!!state.is_peak_duel} heroNames={heroNames} slice={[0, 2]} />
                  </div>
                  {[0, 1, 2].map(i => renderSlotContent(side, i, d, "wing"))}
                  <div className={`bp-w-banbar ${side === "R" ? "r" : "b"}${isBanP2 ? " is-active" : ""}`}>
                    <span className="bp-w-banlabel">BAN P2</span>
                    <BpMiniBans side={side} banEvents={banEvents[side]} banHands={BAN_HANDS[side]} cur={cur} finished={!!state.finished} isPeak={!!state.is_peak_duel} heroNames={heroNames} slice={[2, 5]} />
                  </div>
                  {[3, 4].map(i => renderSlotContent(side, i, d, "wing"))}
                  <BpLaneLamps laneCounts={d.laneCounts} flexHintLanes={d.flexHintLanes} />
                </div>
              );
              return side === "B" ? <React.Fragment key="bw">{wingEl}{centerPoolNode}</React.Fragment> : wingEl;
            })}
          </div>
          <BpUsedStrip ser={ser} globalHistory={globalHistory} />
        </div>
      )}
    </div>
  );
}
