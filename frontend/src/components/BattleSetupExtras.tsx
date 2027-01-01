import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Lock, Search, Tv, X } from "lucide-react";
import { get } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified } from "../locale";
import { KPL_LANES, LaneIcon, normalizeLaneKey } from "./TeamBadge";

export interface KplLaunchOptions {
  replayGameId: string;
  replayMode: "branch" | "continue_next";
  stopStep: number;
  nextBlueTeam?: string;
}

interface BattleSetupExtrasProps {
  heroes: any[];
  recentGames: any[];
  busy: boolean;
  blueUsedIds: number[];
  redUsedIds: number[];
  setBlueUsedIds: React.Dispatch<React.SetStateAction<number[]>>;
  setRedUsedIds: React.Dispatch<React.SetStateAction<number[]>>;
  replayGameId: string;
  setReplayGameId: (id: string) => void;
  replayStop: number;
  setReplayStop: (step: number) => void;
  onLaunchKpl: (opts: KplLaunchOptions) => void;
  launchButtonLabel?: string;
}

export default function BattleSetupExtras({
  heroes,
  recentGames,
  busy,
  blueUsedIds,
  redUsedIds,
  setBlueUsedIds,
  setRedUsedIds,
  replayGameId,
  setReplayGameId,
  replayStop,
  setReplayStop,
  onLaunchKpl,
  launchButtonLabel = "開始新局",
}: BattleSetupExtrasProps) {
  const [showPool, setShowPool] = useState(false);
  const [editSide, setEditSide] = useState<"B" | "R">("B");
  const [q, setQ] = useState("");
  const [lane, setLane] = useState("");
  const [ctx, setCtx] = useState<any>(null);
  const [nextBlueTeam, setNextBlueTeam] = useState("");

  useEffect(() => {
    setNextBlueTeam("");
    if (!replayGameId) {
      setCtx(null);
      return;
    }
    let cancelled = false;
    get(`/api/games/${encodeURIComponent(replayGameId)}/series-context`)
      .then(d => { if (!cancelled) setCtx(d); })
      .catch(() => { if (!cancelled) setCtx(null); });
    return () => { cancelled = true; };
  }, [replayGameId]);

  const heroNameMap = useMemo(() => {
    const m: Record<number, string> = {};
    heroes.forEach(h => { m[Number(h.hero_id)] = h.hero_name; });
    return m;
  }, [heroes]);

  const filteredHeroes = useMemo(() => {
    const nq = q.trim();
    const sq = toSimplified(nq);
    return heroes.filter(h => {
      if (lane && normalizeLaneKey(h.lane) !== lane) return false;
      if (nq && !h.hero_name.includes(nq) && !h.hero_name.includes(sq)) return false;
      return true;
    });
  }, [heroes, q, lane]);

  const activeSet = useMemo(
    () => new Set(editSide === "B" ? blueUsedIds : redUsedIds),
    [editSide, blueUsedIds, redUsedIds]
  );

  const toggleUsed = (hid: number) => {
    const setter = editSide === "B" ? setBlueUsedIds : setRedUsedIds;
    setter(prev => (prev.includes(hid) ? prev.filter(x => x !== hid) : [...prev, hid]));
  };

  const importContextPool = (stage: "before" | "after") => {
    if (!ctx) return;
    if (stage === "before") {
      setBlueUsedIds(ctx.before_blue_used_ids || []);
      setRedUsedIds(ctx.before_red_used_ids || []);
    } else {
      const bIds = ctx.after_used_by_team?.[ctx.blue_team]?.ids || [];
      const rIds = ctx.after_used_by_team?.[ctx.red_team]?.ids || [];
      setBlueUsedIds(bIds);
      setRedUsedIds(rIds);
    }
    setShowPool(true);
  };

  const totalCustom = blueUsedIds.length + redUsedIds.length;

  return (
    <div className="stack" style={{ gap: 8, marginTop: 8 }}>
      {/* 一列：殘餘池切換鈕 + KPL 接續選擇列 */}
      <div className="row" style={{ gap: 8 }}>
        <button
          type="button"
          className={`btn btn-sm ${showPool || totalCustom > 0 ? "btn-primary" : ""}`}
          onClick={() => setShowPool(v => !v)}
        >
          <Lock size={13} strokeWidth={1.75} />
          自訂殘餘池（藍 {blueUsedIds.length} / 紅 {redUsedIds.length}）
        </button>

        <select
          value={replayGameId}
          onChange={e => setReplayGameId(e.target.value)}
          style={{ flex: "1 1 220px", minWidth: 0, maxWidth: "100%" }}
          aria-label="從 KPL 對局接續"
        >
          <option value="">從 KPL 對局接續（帶入全局已用池）…</option>
          {recentGames.map((g: any) => (
            <option key={g.id} value={g.id}>
              {g.date} 第 {(g.idx ?? 0) + 1} 局 · {g.blue_team} vs {g.red_team}
            </option>
          ))}
        </select>

        {replayGameId && (
          <>
            <select value={replayStop} onChange={e => setReplayStop(+e.target.value)} style={{ flex: "0 1 220px", minWidth: 0, maxWidth: "100%" }}>
              <option value={0}>重打此局第 1 手（僅帶前面已用池）</option>
              <option value={4}>一輪 Ban 後（第 5 手前接手）</option>
              <option value={10}>一輪 Pick 後（第 11 手前接手）</option>
              <option value={16}>二輪 Ban 後（第 17 手前接手）</option>
              <option value={18}>第 19 手前（藍 5 / 紅 5 博弈）</option>
            </select>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => onLaunchKpl({ replayGameId, replayMode: "branch", stopStep: replayStop })}
            >
              載入此局分支
            </button>
            {ctx && !ctx.series_finished_after && (
              <>
                <select value={nextBlueTeam} onChange={e => setNextBlueTeam(e.target.value)} style={{ flex: "0 1 220px", minWidth: 0, maxWidth: "100%" }}>
                  <option value="">下局藍方：由敗方選邊模型決定</option>
                  <option value={ctx.blue_team}>下局藍方：{ctx.blue_team}</option>
                  <option value={ctx.red_team}>下局藍方：{ctx.red_team}</option>
                </select>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    onLaunchKpl({
                      replayGameId,
                      replayMode: "continue_next",
                      stopStep: 0,
                      nextBlueTeam: nextBlueTeam || undefined,
                    })
                  }
                >
                  延續開第 {ctx.game_no + 1} 局 <ArrowRight size={13} strokeWidth={1.75} />
                </button>
              </>
            )}
          </>
        )}
      </div>

      {/* 所選 KPL 對局的系列賽前面已用英雄預覽 */}
      {ctx && (
        <div style={{ padding: "8px 10px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)" }}>
          <div className="row-between" style={{ gap: 8, marginBottom: 4 }}>
            <span className="small" style={{ display: "inline-flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <Tv size={13} strokeWidth={1.75} style={{ color: "var(--accent)", flex: "0 0 auto" }} />
              <b>{ctx.date} {ctx.stage || ""} 第 {ctx.game_no}/{ctx.total_games} 局</b>：
              {ctx.blue_team}（開局前已鎖 {ctx.before_blue_used_ids.length} 隻）vs {ctx.red_team}（開局前已鎖 {ctx.before_red_used_ids.length} 隻）
              · 開局前比數 <b className="mono">{ctx.score_blue_before}:{ctx.score_red_before}</b>
              {ctx.series_finished_after && <span className="pill pill-amber" style={{ marginLeft: 4 }}>此戰完賽即分出系列賽勝負</span>}
            </span>
            <div className="row" style={{ gap: 6 }}>
              {ctx.before_blue_used_ids.length + ctx.before_red_used_ids.length > 0 && (
                <button type="button" className="btn btn-sm" onClick={() => importContextPool("before")}>
                  匯入開賽前池到自訂編輯
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={() => importContextPool("after")}>
                匯入含本局池到自訂編輯
              </button>
            </div>
          </div>
          {(ctx.before_blue_used_names.length > 0 || ctx.before_red_used_names.length > 0) && (
            <div className="small mute2">
              {ctx.blue_team} 前置已鎖：{ctx.before_blue_used_names.join("、") || "無"} ｜{" "}
              {ctx.red_team} 前置已鎖：{ctx.before_red_used_names.join("、") || "無"}
            </div>
          )}
        </div>
      )}

      {/* 展開的自訂殘餘（已用）英雄池設定面板 */}
      {showPool && (
        <div style={{ padding: 10, background: "var(--bg-soft)", borderRadius: 10, border: "1px solid var(--bd)" }}>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`chip sm ${editSide === "B" ? "pick-b sel" : ""}`}
                onClick={() => setEditSide("B")}
              >
                <span className="bp-dot-b" /> 編輯藍方已用 ({blueUsedIds.length})
              </button>
              <button
                type="button"
                className={`chip sm ${editSide === "R" ? "pick-r sel" : ""}`}
                onClick={() => setEditSide("R")}
              >
                <span className="bp-dot-r" /> 編輯紅方已用 ({redUsedIds.length})
              </button>
              <span className="small mute2">設定後按「{launchButtonLabel}」即以殘餘英雄池開打</span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={editSide === "B" ? !blueUsedIds.length : !redUsedIds.length}
                onClick={() => (editSide === "B" ? setBlueUsedIds([]) : setRedUsedIds([]))}
              >
                清空此方
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!totalCustom}
                onClick={() => { setBlueUsedIds([]); setRedUsedIds([]); }}
              >
                全部清空
              </button>
            </div>
          </div>

          <div className="row" style={{ gap: 6, marginBottom: 8, minHeight: 28 }}>
            {(editSide === "B" ? blueUsedIds : redUsedIds).map(hid => (
              <span
                key={hid}
                className={`chip sm ${editSide === "B" ? "pick-b" : "pick-r"}`}
                style={{ gap: 5 }}
                onClick={() => toggleUsed(hid)}
              >
                <HeroIcon id={hid} name={heroNameMap[hid] || ""} size={18} />
                {heroNameMap[hid] || hid}
                <X size={11} strokeWidth={2} />
              </span>
            ))}
            {(editSide === "B" ? blueUsedIds : redUsedIds).length === 0 && (
              <span className="small mute2">點選下方英雄加入「{editSide === "B" ? "藍方" : "紅方"}已用池」（此方後續不可再 Pick）</span>
            )}
          </div>

          <div className="row" style={{ gap: 5, marginBottom: 8 }}>
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 7, color: "var(--tx-mute)", pointerEvents: "none" }} />
              <input
                placeholder="搜尋英雄…"
                value={q}
                onChange={e => setQ(e.target.value)}
                style={{ width: 136, padding: "4px 8px 4px 24px", fontSize: 12 }}
              />
            </div>
            <span className={`chip sm ${lane === "" ? "sel" : ""}`} onClick={() => setLane("")}>全部</span>
            {KPL_LANES.map(ln => (
              <span key={ln.key} className={`chip sm ${lane === ln.key ? "sel" : ""}`} style={{ gap: 4 }} onClick={() => setLane(ln.key)}>
                <LaneIcon lane={ln.key} size={12} /> {ln.short}
              </span>
            ))}
          </div>

          <div className="row" style={{ gap: 5, maxHeight: 160, overflowY: "auto" }}>
            {filteredHeroes.slice(0, 120).map(h => {
              const sel = activeSet.has(Number(h.hero_id));
              return (
                <span
                  key={h.hero_id}
                  className={`chip sm ${sel ? (editSide === "B" ? "pick-b" : "pick-r") : ""}`}
                  style={{ gap: 4, opacity: sel ? 1 : 0.85 }}
                  onClick={() => toggleUsed(Number(h.hero_id))}
                >
                  <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />
                  {h.hero_name}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
