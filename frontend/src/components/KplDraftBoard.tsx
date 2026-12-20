import React, { useEffect, useMemo, useState } from "react";
import { fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified } from "../locale";
import { KPL_LANES, TeamBadge, laneMetaOf, normalizeLaneKey, resolveKplPickLanes } from "./TeamBadge";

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
  myTurn?: boolean;
  aiThinking?: boolean;
  sugg?: any;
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

function phaseBadge(hand?: number, isPeak?: boolean, finished?: boolean, action?: string, side?: string): string {
  if (finished) return "BP 已鎖定 · 進入陣容博弈";
  if (isPeak) return "🔥 巔峰對決 · 互不可見盲選";
  if (!hand) return "準備階段";
  const sideTxt = side === "B" ? "藍方" : "紅方";
  const actTxt = action === "ban" ? "禁用中" : "選角中";
  if (hand <= 4) return `一輪禁用 · #${hand} ${sideTxt}${actTxt}`;
  if (hand <= 10) return `一輪選角 · #${hand} ${sideTxt}${actTxt}`;
  if (hand <= 16) return `二輪禁用 · #${hand} ${sideTxt}${actTxt}`;
  return `二輪選角 · #${hand} ${sideTxt}${actTxt}`;
}

export default function KplDraftBoard({
  state,
  heroesMeta,
  rosters = {},
  mode,
  busy = false,
  myTurn = false,
  aiThinking = false,
  sugg = null,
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
  const [sortBy, setSortBy] = useState<"presence" | "winrate" | "name">("presence");
  const [allowWasteBan, setAllowWasteBan] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [swapSel, setSwapSel] = useState<{ side: "B" | "R"; slotIdx: number } | null>(null);
  const [slotPerm, setSlotPerm] = useState<{ B: number[]; R: number[] }>({
    B: [0, 1, 2, 3, 4],
    R: [0, 1, 2, 3, 4],
  });

  const ser = state?.series;
  const cur = state?.current_step;
  const events: any[] = state?.events || [];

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

  const renderWing = (side: "B" | "R") => {
    const teamName = side === "B" ? (state.blue_team || "藍方") : (state.red_team || "紅方");
    const teamRoster = rosters[teamName] || {};
    const sidePicks = pickEvents[side];
    const perm = slotPerm[side];
    const hands = PICK_HANDS[side];

    // 智能解析分路：進行中時搖擺位顯示多路彈性，選滿 5 人或複盤模式才鎖定分路
    const lockedAll = mode === "replay" || !!state.finished || sidePicks.length >= 5;
    const resolvedLanes = resolveKplPickLanes(
      sidePicks.map(ev => {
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
    const laneCounts: Record<string, number> = {};
    resolvedLanes.forEach(r => {
      if (r.lane && !r.isFlexPending) laneCounts[r.lane] = (laneCounts[r.lane] || 0) + 1;
    });
    const flexHintLanes = new Set<string>();
    resolvedLanes.forEach(r => {
      if (r.isFlexPending) r.flexOptions.forEach(opt => flexHintLanes.add(opt));
    });

    const isPeakHiddenOpp =
      !state.finished && state.is_peak_duel && state.player_side !== "none" && state.player_side !== "both" && state.player_side !== side;

    return (
      <div className={`kpl-wing ${side === "B" ? "blue" : "red"}`}>
        {[0, 1, 2, 3, 4].map(slotIdx => {
          const evIdx = perm[slotIdx];
          const ev = sidePicks[evIdx];
          const isActivePick =
            !state.finished && !state.is_peak_duel && cur?.side === side && cur?.action === "pick" && sidePicks.length === slotIdx;

          const hid = ev ? Number(ev.hero_id) : undefined;
          const hm = hid ? heroById.get(hid) : undefined;
          const hName = ev?.hero || (hid ? heroNames[hid] : "") || "";
          const laneInfo = ev ? resolvedLanes[evIdx] : undefined;
          const laneKey = laneInfo?.lane || "";
          const lMeta = laneKey ? laneMetaOf(laneKey) : undefined;
          const flexLabels = (laneInfo?.flexOptions || [])
            .map(k => laneMetaOf(k)?.short)
            .filter(Boolean)
            .join("/");
          const flexPlayers = (laneInfo?.flexOptions || [])
            .map(k => teamRoster[k])
            .filter(Boolean)
            .join("/");
          const playerName = laneInfo?.isFlexPending
            ? (flexPlayers ? `${flexPlayers} 搖擺` : undefined)
            : (laneKey ? teamRoster[laneKey] : undefined);
          const isSwapTarget = swapSel?.side === side && swapSel?.slotIdx === slotIdx;
          const pickHand = ev?.hand ?? hands[evIdx] ?? hands[slotIdx];

          return (
            <div
              key={`${side}-slot-${slotIdx}`}
              onClick={() => handleSlotClick(side, slotIdx, !!ev)}
              title={ev && mode !== "replay" ? "點擊可與同隊其他英雄 ⇄ 換位調整分路" : undefined}
              className={[
                "kpl-pick-slot",
                ev ? (side === "B" ? "filled-b" : "filled-r") : "",
                isActivePick ? (side === "B" ? "active-b" : "active-r") : "",
                ev && mode !== "replay" ? "swappable" : "",
                isSwapTarget ? "swap-selected" : "",
              ].filter(Boolean).join(" ")}
            >
              {ev ? (
                <HeroIcon id={hid} name={hName} size={46} />
              ) : (
                <div
                  className="kpl-slot-empty-box"
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 11,
                    display: "grid",
                    placeItems: "center",
                    background: "var(--bg-hover)",
                    border: "1px dashed var(--bd-strong)",
                    color: "var(--tx-mute)",
                    fontSize: 12,
                    fontWeight: 700,
                    flex: "0 0 auto",
                  }}
                >
                  {isPeakHiddenOpp ? "?" : `${side}${slotIdx + 1}`}
                </div>
              )}

              <div className="kpl-slot-meta">
                <div className="kpl-slot-top">
                  <span style={{ fontWeight: 700, color: side === "B" ? "#7fb2ff" : "#ff8fa5" }}>
                    {side}{slotIdx + 1} · #{pickHand}
                  </span>
                  {pickHand === 20 && side === "R" && (
                    <span className="pill pill-amber" style={{ padding: "0 5px", fontSize: 9.5 }}>Counter</span>
                  )}
                  {isActivePick && (
                    <span className={`pill ${side === "B" ? "pill-blue" : "pill-red"}`} style={{ padding: "0 5px", fontSize: 9.5, whiteSpace: "nowrap" }}>
                      選角中
                    </span>
                  )}
                </div>

                <div className="kpl-slot-hero">
                  {ev ? hName : (isPeakHiddenOpp ? "神秘盲選中…" : isActivePick ? "等待鎖定英雄" : "待選席位")}
                </div>

                <div className="kpl-slot-sub">
                  {ev ? (
                    laneInfo?.isFlexPending ? (
                      <span style={{ color: "var(--amber)", fontWeight: 700 }}>
                        ⚖ 搖擺位 ({flexLabels})
                      </span>
                    ) : (
                      lMeta && (
                        <span style={{ color: lMeta.color, fontWeight: 700 }}>
                          {lMeta.icon} {lockedAll ? lMeta.label : `暫定 ${lMeta.label}`}
                        </span>
                      )
                    )
                  ) : (
                    <span className="mute2">位置未定</span>
                  )}
                  {ev && playerName && <span className="mute2">· {playerName}</span>}
                </div>
              </div>
            </div>
          );
        })}

        {/* 5 路陣容完整性檢查燈 */}
        <div className="kpl-lane-lamps" title="五路陣容覆蓋檢查（綠=確定、虛線黃=搖擺候補、實黃=重複分路）">
          {KPL_LANES.map(ln => {
            const cnt = laneCounts[ln.key] || 0;
            const isFlexCand = cnt === 0 && flexHintLanes.has(ln.key);
            const cls = cnt === 1 ? "ok" : (cnt >= 2 || isFlexCand) ? "dup" : "";
            return (
              <div key={ln.key} className={`kpl-lane-lamp ${cls}`}>
                <span>{isFlexCand ? "⚖" : ln.icon}</span>
                <span>{ln.short}{cnt > 1 ? `×${cnt}` : ""}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderBanGroup = (side: "B" | "R") => {
    const bList = banEvents[side];
    const banHands = BAN_HANDS[side];
    const items = [0, 1, 2, 3, 4].map(idx => {
      const ev = bList[idx];
      const isCurBan = !state.finished && !state.is_peak_duel && cur?.side === side && cur?.action === "ban" && bList.length === idx;
      const handNo = ev?.hand ?? banHands[idx];
      const hid = ev ? Number(ev.hero_id) : undefined;
      const hName = ev?.hero || (hid ? heroNames[hid] : "") || "";
      return (
        <React.Fragment key={`${side}-ban-${idx}`}>
          {idx === 2 && <div className="kpl-ban-divider" title="一輪 Ban | 二輪 Ban" />}
          <div
            className={`kpl-ban-slot ${ev ? "filled" : ""} ${isCurBan ? (side === "B" ? "active-b" : "active-r") : ""}`}
            title={ev ? `#${handNo} Ban：${hName}` : `#${handNo} ${idx < 2 ? "一輪" : "二輪"} Ban 位`}
          >
            {ev ? (
              <>
                <HeroIcon id={hid} name={hName} size={42} ban />
                <div className="kpl-ban-slash" />
                <span className="kpl-ban-tag">#{handNo}</span>
              </>
            ) : (
              <span className="kpl-ban-empty-num">B#{handNo}</span>
            )}
          </div>
        </React.Fragment>
      );
    });
    return <div className={`kpl-ban-group ${side === "B" ? "blue" : "red"}`}>{items}</div>;
  };

  const isPeakHuman = state?.is_peak_duel && state?.player_side !== "none" && state?.player_side !== "both";
  const canPickAnySide = mode === "sandbox" || myTurn;

  return (
    <div className="kpl-stage">
      {/* 1. 頂部賽事轉播計分橫幅 */}
      <div className="kpl-hud-header">
        <div className="kpl-hud-team blue">
          <TeamBadge team={state.blue_team} side="B" size={40} />
          <div style={{ minWidth: 0 }}>
            <div className="kpl-hud-team-name" style={{ color: "var(--blue)" }}>
              {state.blue_team || "藍方"}
            </div>
            <div className="row kpl-hud-tags" style={{ gap: 5, marginTop: 2 }}>
              <span className="pill pill-blue" style={{ fontSize: 10, padding: "1px 6px" }}>BLUE · 先手一搶</span>
              {state.player_side === "B" && <span className="pill pill-accent" style={{ fontSize: 10, padding: "1px 6px" }}>我方</span>}
            </div>
          </div>
        </div>

        <div className="kpl-hud-center">
          <div className="kpl-hud-score">
            {ser && ser.format !== "single" ? (
              <>
                <span style={{ color: ser.blue_slot === "A" ? "var(--blue)" : "var(--red)" }}>
                  {ser.blue_slot === "A" ? ser.score_a : ser.score_b}
                </span>
                <span className="small mute2" style={{ fontSize: 12, fontWeight: 700 }}>
                  {ser.format.toUpperCase()} · G{ser.game_no}
                </span>
                <span style={{ color: ser.blue_slot === "B" ? "var(--blue)" : "var(--red)" }}>
                  {ser.blue_slot === "A" ? ser.score_b : ser.score_a}
                </span>
              </>
            ) : (
              <span className="small" style={{ fontSize: 14, fontWeight: 800 }}>
                {mode === "sandbox" ? "KPL 模擬沙盤 · 20 手實戰演練" : mode === "replay" ? "KPL 歷史賽局 · BP 還原" : "KPL 單局對戰"}
              </span>
            )}
          </div>

          <div
            className={`kpl-hud-phase ${
              !state.finished && cur?.side === "B" ? "turn-b" : !state.finished && cur?.side === "R" ? "turn-r" : ""
            }`}
          >
            {phaseBadge(cur?.hand, state.is_peak_duel, state.finished, cur?.action, cur?.side)}
            {aiThinking && <span>· AI 思考中…</span>}
            {timerEnabled && !state.finished && (
              <span className="mono" style={{ color: secondsLeft <= 5 ? "var(--red)" : "inherit", marginLeft: 4 }}>
                ⏱ {String(secondsLeft).padStart(2, "0")}s
              </span>
            )}
          </div>

          {timerEnabled && !state.finished && (
            <div className="kpl-timer-bar" style={{ maxWidth: 220 }}>
              <i
                style={{
                  width: `${(secondsLeft / 30) * 100}%`,
                  backgroundColor: secondsLeft <= 5 ? "var(--red)" : cur?.side === "R" ? "#fb7185" : "#3b82f6",
                }}
              />
            </div>
          )}
        </div>

        <div className="kpl-hud-team red">
          <TeamBadge team={state.red_team} side="R" size={40} />
          <div style={{ minWidth: 0 }}>
            <div className="kpl-hud-team-name" style={{ color: "var(--red)" }}>
              {state.red_team || "紅方"}
            </div>
            <div className="row kpl-hud-tags red" style={{ gap: 5, marginTop: 2 }}>
              {state.player_side === "R" && <span className="pill pill-accent" style={{ fontSize: 10, padding: "1px 6px" }}>我方</span>}
              <span className="pill pill-red" style={{ fontSize: 10, padding: "1px 6px" }}>RED · 末手 Counter</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 雙翼 Ban 位（2+3） ＋ 中央實時勝率對撞條 */}
      <div className="kpl-ban-strip">
        {state.is_peak_duel ? (
          <div className="small mute2">🔥 巔峰對決無 Ban 位</div>
        ) : renderBanGroup("B")}

        <div className="kpl-ban-wr" style={{ textAlign: "center" }}>
          {hideWinrate ? (
            <>
              <div className="row-between small" style={{ marginBottom: 4, fontWeight: 700 }}>
                <span style={{ color: "var(--blue)" }}>🔵 {state.blue_team || "藍方"}</span>
                <span className="mute2" style={{ fontSize: 11 }}>
                  {state.finished ? "BP 已鎖定" : "人機對戰（選完後解鎖勝率）"}
                </span>
                <span style={{ color: "var(--red)" }}>{state.red_team || "紅方"} 🔴</span>
              </div>
              <div className="winrate-bar" style={{ height: 10 }}>
                <div className="b" style={{ width: "50%" }} />
                <div className="r" style={{ flex: 1 }} />
              </div>
            </>
          ) : (
            <>
              <div className="row-between small" style={{ marginBottom: 4, fontWeight: 800 }}>
                <span style={{ color: "var(--blue)" }}>{fmtPct(blueWr)}</span>
                <span className="mute2" style={{ fontSize: 11 }}>
                  {state?.live_winrate ? "模型即時勝率評估" : "等待雙方選角"}
                </span>
                <span style={{ color: "var(--red)" }}>{fmtPct(redWr)}</span>
              </div>
              <div className="winrate-bar" style={{ height: 10 }}>
                <div className="b" style={{ width: `${blueWr * 100}%` }} />
                <div className="r" style={{ flex: 1 }} />
              </div>
            </>
          )}
        </div>

        {state.is_peak_duel ? (
          <div className="small mute2" style={{ textAlign: "right" }}>解禁全部全局英雄池</div>
        ) : renderBanGroup("R")}
      </div>

      {/* 3. 核心三欄舞台：左藍 5 席位 | 中央進度軌＋英雄池 | 右紅 5 席位 */}
      <div className="kpl-arena">
        {renderWing("B")}

        <div className="kpl-center-pool">
          {/* 工具控制條 & 20 手進度軌 */}
          <div className="row-between" style={{ marginBottom: 8, gap: 6 }}>
            <div className="small" style={{ fontWeight: 700 }}>
              {swapSel ? (
                <span style={{ color: "var(--amber)" }}>
                  ⇄ 已選中 {swapSel.side} 隊第 {swapSel.slotIdx + 1} 席，請點擊同隊另一席互換分路（
                  <span style={{ textDecoration: "underline", cursor: "pointer" }} onClick={() => setSwapSel(null)}>取消</span>）
                </span>
              ) : (
                <span className="mute2">
                  {mode === "replay"
                    ? "歷史賽事 20 手 BP 時序還原（對應實際對位分路）"
                    : state.finished
                    ? "✅ 本局 BP 已完成（可點擊已選英雄互換分路，或點「↩ 撤回」重下）"
                    : mode === "sandbox"
                    ? `自由沙盤：目前輪到 ${cur?.side === "B" ? "藍方" : "紅方"} ${cur?.action === "ban" ? "Ban" : "Pick"}（可點進度數字或「↩ 撤回」重下）`
                    : `可用英雄 ${state.available_count ?? pool.length} 位（可點進度數字或「↩ 撤回」重下）`}
                </span>
              )}
            </div>
            {mode !== "replay" && (
              <div className="row" style={{ gap: 8 }}>
                {onUndo && events.length > 0 && !ser?.series_winner && (
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => onUndo()}>
                    {state.is_peak_duel && state.finished ? "↩ 撤回盲選" : (undoLabel || "↩ 撤回上一手")}
                  </button>
                )}
                {onUndoGame && ser?.can_undo_game && events.length === 0 && (
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={onUndoGame}>
                    ↩ 退回上一局
                  </button>
                )}
                <label className="row small mute2" style={{ gap: 5, cursor: "pointer", userSelect: "none" }}>
                  <input type="checkbox" checked={timerEnabled} onChange={e => setTimerEnabled(e.target.checked)} />
                  ⏱ 30s 賽事倒數
                </label>
              </div>
            )}
          </div>

          {!state.is_peak_duel && seqSteps.length > 0 && (
            <div className="bp-line" style={{ marginBottom: 10 }}>
              {seqSteps.map((s: any, idx: number) => {
                const ev = events.find((x: any) => x.hand === s.hand);
                const cls = ev
                  ? (ev.action === "ban" ? "done-ban" : ev.side === "B" ? "done-b" : "done-r")
                  : (cur?.hand === s.hand ? "cur" : "");
                const canJump = !!ev && !!onUndo && mode !== "replay" && !ser?.series_winner;
                const stepsBack = ev ? events.length - events.indexOf(ev) : 0;
                return (
                  <React.Fragment key={s.hand}>
                    {(s.hand === 5 || s.hand === 11 || s.hand === 17) && (
                      <span className="mute2" style={{ fontSize: 10, margin: "0 1px" }}>|</span>
                    )}
                    <span
                      className={`bp-step ${cls} ${canJump ? "jumpable" : ""}`}
                      style={{ width: 27, height: 27, fontSize: 11 }}
                      onClick={() => canJump && onUndo && onUndo(stepsBack)}
                      title={
                        ev
                          ? `#${s.hand} ${ev.action === "ban" ? "Ban" : "Pick"} ${ev.hero || heroNames[ev.hero_id] || ""}${canJump ? "（點擊回溯到此步前重試）" : ""}`
                          : `#${s.hand} ${s.side === "B" ? "藍" : "紅"} ${s.action}`
                      }
                    >
                      {s.hand}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* 回放專屬控制插槽 */}
          {replaySlot && <div style={{ marginBottom: 10 }}>{replaySlot}</div>}

          {/* AI 參謀建議欄 */}
          {sugg && sugg.rows?.length > 0 && !state.finished && (
            <div style={{ marginBottom: 10, padding: "8px 10px", background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--bd)" }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <b className="small">
                  ⚡ 戰術參謀推薦（點擊直接採用 · {cur?.side === "B" ? "藍方" : "紅方"} {cur?.action === "ban" ? "Ban" : "Pick"}）
                </b>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {sugg.rows.map((r: any) => {
                  const wr = r.my_winrate ?? (cur?.side === "R" ? 1 - r.projected_winrate : r.projected_winrate);
                  const isBan = (r.action || cur?.action) === "ban";
                  return (
                    <span
                      key={r.hero_id}
                      className="chip sel"
                      style={{ gap: 6 }}
                      onClick={() => canPickAnySide && onMove && onMove(r.hero_id)}
                    >
                      <HeroIcon id={r.hero_id} name={r.hero} size={22} />
                      <b>{r.hero}</b>
                      <span className="small mute2">
                        {isBan ? (
                          <>
                            {r.delta != null ? `防搶 ${r.delta > 0 ? "+" : ""}${(r.delta * 100).toFixed(1)}pp` : "建議 Ban"}
                            {r.if_stolen_winrate != null ? `（被搶→${fmtPct(r.if_stolen_winrate)}）` : ""}
                          </>
                        ) : (
                          <>
                            我方 {fmtPct(wr)}
                            {r.delta != null ? ` (${r.delta > 0 ? "+" : ""}${(r.delta * 100).toFixed(1)}pp)` : ""}
                          </>
                        )}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* BO7 第 7 局巔峰對決盲選面板 */}
          {!state.finished && isPeakHuman && setPeakDraft && onPeakSubmit && (
            <div style={{ marginBottom: 12, padding: 12, borderRadius: 12, background: "color-mix(in srgb, var(--amber) 10%, var(--bg-card))", border: "1px solid color-mix(in srgb, var(--amber) 45%, var(--bd))" }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <b>🔥 第 7 局 · 巔峰對決真實盲選（互不可見 · 解禁全局 · 允許鏡像）</b>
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
                    <b>{heroNames[hid] || hid}</b> ✕
                  </span>
                ))}
                {peakDraft.length === 0 && <span className="small mute2">點下方英雄頭像秘密選出 5 人終極體系…</span>}
              </div>
              <div className="row">
                <button className="btn btn-primary btn-sm" disabled={busy || peakDraft.length !== 5} onClick={() => onPeakSubmit(peakDraft)}>
                  🔥 鎖定 5 人陣容 · 同步開牌！
                </button>
                <button className="btn btn-sm" disabled={busy} onClick={() => onPeakSubmit([])}>
                  🤖 AI 幫我盲選並開牌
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
              <div className="row-between" style={{ marginBottom: 8, gap: 6 }}>
                <div className="row" style={{ gap: 5 }}>
                  <input
                    placeholder="搜尋英雄 / 分路…"
                    value={q}
                    onChange={e => setQ(e.target.value)}
                    style={{ width: 135, padding: "5px 9px", fontSize: 12 }}
                  />
                  <span
                    className={`chip sm ${laneFilter === "" ? "sel" : ""}`}
                    onClick={() => setLaneFilter("")}
                  >
                    全部
                  </span>
                  {KPL_LANES.map(ln => (
                    <span
                      key={ln.key}
                      className={`chip sm ${laneFilter === ln.key ? "sel" : ""}`}
                      onClick={() => setLaneFilter(ln.key)}
                    >
                      {ln.icon} {ln.short}
                    </span>
                  ))}
                </div>

                <div className="row" style={{ gap: 5 }}>
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as any)}
                    style={{ padding: "4px 8px", fontSize: 12 }}
                  >
                    <option value="presence">排序：版本熱度 BP%</option>
                    <option value="winrate">排序：KPL 勝率</option>
                    <option value="name">排序：名稱</option>
                  </select>
                  {state.player_side === "none" && !state.is_peak_duel && onAuto && (
                    <button className="btn btn-sm" disabled={busy} onClick={onAuto}>AI 走一步</button>
                  )}
                  {state.player_side === "none" && state.is_peak_duel && onAutoplay && (
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={onAutoplay}>🔥 雙方盲選開牌</button>
                  )}
                  {mode === "sandbox" && !state.is_peak_duel && (
                    <>
                      {onAuto && <button className="btn btn-sm" disabled={busy} onClick={onAuto}>AI 代走此手</button>}
                      {onLoadSugg && <button className="btn btn-sm" disabled={busy} onClick={onLoadSugg}>⚡ 參謀建議</button>}
                    </>
                  )}
                  {cur?.action === "ban" && oppSeriesUsedForBan.size > 0 && (
                    <label className="row small mute2" style={{ gap: 4, cursor: "pointer", userSelect: "none" }} title="KPL 全局 BP 規則理論上仍可 Ban 敵方已用英雄，但會浪費 Ban 位；預設已幫你鎖定防誤觸">
                      <input type="checkbox" checked={allowWasteBan} onChange={e => setAllowWasteBan(e.target.checked)} />
                      允許 Ban 敵已用
                    </label>
                  )}
                </div>
              </div>

              <div className="hero-grid" style={{ maxHeight: 332 }}>
                {pool.map(h => {
                  const blockedThisGame = !state.is_peak_duel
                    ? usedInGame.has(h.hero_id)
                    : (isPeakHuman ? peakDraft.includes(h.hero_id) : (cur ? (state.picks?.[cur.side] || []).includes(h.hero_id) : false));
                  const blockedSeries = seriesUsedForCur.has(h.hero_id);
                  const blockedOppBan = !allowWasteBan && oppSeriesUsedForBan.has(h.hero_id);
                  const used = blockedThisGame || blockedSeries || blockedOppBan;
                  const pickable = isPeakHuman ? (!used && !busy && peakDraft.length < 5) : (canPickAnySide && !used && !busy);
                  const lMeta = laneMetaOf(h.lane);
                  const evUsed = events.find(e => Number(e.hero_id) === h.hero_id);
                  const bpPct = h.presence_rate != null ? `${Math.round(h.presence_rate * 100)}%` : "";

                  return (
                    <div
                      key={h.hero_id}
                      className={`kpl-hero-card-pro ${used ? "used" : pickable ? "pickable" : ""}`}
                      title={`${h.hero_name} · ${lMeta?.label || h.lane || ""}${bpPct ? ` · BP率 ${bpPct}` : ""}${blockedSeries ? "（本隊全局 BP 已用）" : blockedOppBan ? "（對方全局已用無法 Pick，預設鎖定防浪費 Ban 位）" : ""}`}
                      onClick={() => {
                        if (!pickable) return;
                        if (isPeakHuman && setPeakDraft) {
                          setPeakDraft(prev => (prev.includes(h.hero_id) || prev.length >= 5 ? prev : [...prev, h.hero_id]));
                        } else if (onMove) {
                          onMove(h.hero_id);
                        }
                      }}
                    >
                      {lMeta && <span className="kpl-hero-lane-dot" style={{ backgroundColor: lMeta.color }} />}
                      {evUsed ? (
                        <span className="kpl-hero-badge" style={{ background: evUsed.action === "ban" ? "#be123c" : "#1d4ed8" }}>
                          {evUsed.action === "ban" ? "禁" : evUsed.side}
                        </span>
                      ) : blockedOppBan ? (
                        <span className="kpl-hero-badge" style={{ background: "#475569" }}>敵鎖</span>
                      ) : blockedSeries ? (
                        <span className="kpl-hero-badge">🔒</span>
                      ) : bpPct && sortBy === "presence" ? (
                        <span className="kpl-hero-badge">{bpPct}</span>
                      ) : null}

                      <HeroIcon id={h.hero_id} name={h.hero_name} size={42} ban={used} />
                      <span className="hc-name">{h.hero_name}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {state.finished && (
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--bg-card)", border: "1px solid var(--bd)" }}>
              <div className="row-between" style={{ marginBottom: 4 }}>
                <b>🏁 雙方 10 人陣容已鎖定</b>
                {!hideWinrate && state?.live_winrate?.verdict_text && (
                  <span className="small muted">{state.live_winrate.verdict_text}</span>
                )}
              </div>
              <div className="small mute2">
                {mode === "replay"
                  ? "可拖動上方拉桿檢視每手禁用與選角順序，或點擊頁面頂部「🎮 AI 重演接管」從中斷手改寫 BP。"
                  : "現在處於 KPL 最後換位整理階段：點擊同一側任意兩位英雄即可 ⇄ 互換分路位置；完成後可在下方結算或進入下一局全局 BP。"}
              </div>
            </div>
          )}
        </div>

        {renderWing("R")}
      </div>

      {/* 4. 底部全局 BP / 開局殘餘池已用英雄牆 */}
      {ser && (ser.format !== "single" || (ser.used_a_names || []).length > 0 || (ser.used_b_names || []).length > 0) && (
        <div className="kpl-global-wall">
          {[
            { label: ser.team_a, list: globalHistory?.listA || [], rawNames: ser.used_a_names || [], isBlue: ser.blue_slot === "A" },
            { label: ser.team_b, list: globalHistory?.listB || [], rawNames: ser.used_b_names || [], isBlue: ser.blue_slot === "B" },
          ].map(sideBox => {
            const histNames = new Set(sideBox.list.flatMap((gItem: any) => gItem.heroes || []));
            const extraCustom = (sideBox.rawNames || []).filter((hn: string) => !histNames.has(hn));
            return (
              <div className="kpl-global-side" key={sideBox.label}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <b className="small" style={{ color: sideBox.isBlue ? "var(--blue)" : "var(--red)" }}>
                    🔒 {sideBox.label} 全局已鎖英雄 ({sideBox.rawNames.length})
                  </b>
                  <span className="small mute2" style={{ fontSize: 11 }}>後續 Pick 不可重複選用</span>
                </div>
                {sideBox.list.length > 0 || extraCustom.length > 0 ? (
                  <div className="row" style={{ gap: 6 }}>
                    {extraCustom.length > 0 && (
                      <div className="kpl-global-game-group">
                        <span className="small mute2" style={{ fontSize: 10, fontWeight: 700 }}>自訂/前置</span>
                        {extraCustom.map((hn: string) => (
                          <span key={hn} title={`前置已用：${hn}`} style={{ opacity: 0.72, filter: "grayscale(0.7)" }}>
                            <HeroIcon name={hn} size={22} />
                          </span>
                        ))}
                      </div>
                    )}
                    {sideBox.list.map(gItem => (
                      <div key={gItem.gameNo} className="kpl-global-game-group">
                        <span className="small mute2" style={{ fontSize: 10, fontWeight: 700 }}>G{gItem.gameNo}</span>
                        {gItem.heroes.map((hn: string) => (
                          <span key={hn} title={`G${gItem.gameNo} 已用：${hn}`} style={{ opacity: 0.72, filter: "grayscale(0.7)" }}>
                            <HeroIcon name={hn} size={22} />
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="small mute2">尚未消耗英雄池</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
