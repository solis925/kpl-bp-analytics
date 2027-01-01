import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw, Trash2, Users } from "lucide-react";
import { get } from "../api";
import { HeroIcon } from "../HeroIcon";
import { KPL_LANES, LaneIcon, normalizeLaneKey } from "./TeamBadge";

export interface RosterTopHero {
  hero: string;
  n: number;
  rate: number;
}

export interface RosterPlayer {
  lane?: string;
  player: string;
  team?: string;
  elo: number;
  games: number;
  top_heroes: RosterTopHero[];
}

export interface RostersResp {
  teams: Record<string, { roster: RosterPlayer[]; subs: string[] }>;
  players_by_lane: Record<string, RosterPlayer[]>;
}

export interface PlayerLayerHighlight {
  player: string;
  hero: string;
  n: number;
  rate: number;
  delta_pp: number;
}

export interface PlayerLayerInfo {
  enabled: boolean;
  blue_elo: number;
  red_elo: number;
  elo_delta_pp: number;
  mastery_delta_pp: number;
  total_delta_pp: number;
  blue_highlights: PlayerLayerHighlight[];
  red_highlights: PlayerLayerHighlight[];
  note?: string;
}

export const ROSTER_LANE_KEYS = ["对抗路", "打野", "中路", "发育路", "游走"] as const;
export const EMPTY_ROSTER: string[] = ["", "", "", "", ""];

export function toApiPlayers(players: string[]): string[] | null {
  const cleaned = players.map(p => (p || "").trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : null;
}

export function getTeamDefaultRoster(data: RostersResp | null, teamName: string): string[] {
  const out = [...EMPTY_ROSTER];
  if (!data || !teamName) return out;
  const entry = data.teams?.[teamName];
  if (!entry || !Array.isArray(entry.roster)) return out;
  const fallback: string[] = [];
  for (const item of entry.roster) {
    const pName = (item?.player || "").trim();
    if (!pName) continue;
    const laneKey = normalizeLaneKey(item.lane);
    const idx = ROSTER_LANE_KEYS.indexOf(laneKey as (typeof ROSTER_LANE_KEYS)[number]);
    if (idx >= 0 && !out[idx]) out[idx] = pName;
    else fallback.push(pName);
  }
  for (const pName of fallback) {
    const emptyIdx = out.findIndex(x => !x);
    if (emptyIdx >= 0) out[emptyIdx] = pName;
  }
  return out;
}

export function useRosters() {
  const [rosters, setRosters] = useState<RostersResp | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ac = new AbortController();
    get("/api/predict/rosters", { signal: ac.signal })
      .then((d: any) => {
        if (ac.signal.aborted) return;
        const hasTeams = d && typeof d.teams === "object" && Object.keys(d.teams).length > 0;
        const hasLanes = d && typeof d.players_by_lane === "object" && Object.keys(d.players_by_lane).length > 0;
        setRosters(hasTeams || hasLanes ? (d as RostersResp) : null);
      })
      .catch(() => {
        if (!ac.signal.aborted) setRosters(null);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, []);

  return { rosters, loading, ready: Boolean(rosters) };
}

function buildPlayerMap(rosters: RostersResp | null): Map<string, RosterPlayer> {
  const m = new Map<string, RosterPlayer>();
  if (!rosters) return m;
  for (const list of Object.values(rosters.players_by_lane || {})) {
    for (const p of list || []) {
      if (p?.player && !m.has(p.player)) m.set(p.player, p);
    }
  }
  for (const entry of Object.values(rosters.teams || {})) {
    for (const p of entry?.roster || []) {
      if (p?.player && !m.has(p.player)) m.set(p.player, p);
    }
  }
  return m;
}

function calcAvgElo(players: string[], pMap: Map<string, RosterPlayer>): number | null {
  const vals = players
    .map(name => pMap.get(name)?.elo)
    .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

interface SideColProps {
  side: "B" | "R";
  team: string;
  players: string[];
  onChange: (next: string[]) => void;
  rosters: RostersResp;
  playerMap: Map<string, RosterPlayer>;
  disabled?: boolean;
}

function RosterSideColumn({ side, team, players, onChange, rosters, playerMap, disabled }: SideColProps) {
  const isBlue = side === "B";
  const sideColor = isBlue ? "var(--blue)" : "var(--red)";
  const teamEntry = team ? rosters.teams?.[team] : undefined;
  const teamStarters = useMemo(() => new Set((teamEntry?.roster || []).map(p => p.player)), [teamEntry]);
  const teamSubs = teamEntry?.subs || [];
  const avgElo = calcAvgElo(players, playerMap);
  const filledCount = players.filter(Boolean).length;
  const hasDefault = Boolean(teamEntry?.roster?.length);

  const setSlot = (idx: number, val: string) => {
    const next = [...EMPTY_ROSTER];
    for (let i = 0; i < 5; i++) next[i] = players[i] || "";
    next[idx] = val;
    onChange(next);
  };

  return (
    <div style={{ minWidth: 0, padding: "10px 11px", borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--bd)" }}>
      <div className="row-between" style={{ gap: 6, marginBottom: 8 }}>
        <div className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, color: sideColor, minWidth: 0 }}>
          <span className={isBlue ? "bp-dot-b" : "bp-dot-r"} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {team || (isBlue ? "藍方" : "紅方")}首發 ({filledCount}/5)
          </span>
          {avgElo !== null && (
            <span className="pill pill-mute" style={{ fontSize: 10.5, padding: "1px 6px", fontVariantNumeric: "tabular-nums" }}>
              均 Elo {Math.round(avgElo)}
            </span>
          )}
        </div>
        <div className="row" style={{ gap: 4 }}>
          {hasDefault && (
            <button type="button" className="btn btn-sm" style={{ padding: "2px 7px", fontSize: 11 }} disabled={disabled}
              onClick={() => onChange(getTeamDefaultRoster(rosters, team))} title="還原為該戰隊最新預設 5 人首發">
              <RotateCcw size={11} strokeWidth={1.75} /> 還原首發
            </button>
          )}
          <button type="button" className="btn btn-sm" style={{ padding: "2px 7px", fontSize: 11 }} disabled={disabled || !filledCount}
            onClick={() => onChange([...EMPTY_ROSTER])} title="清空本方選手">
            <Trash2 size={11} strokeWidth={1.75} /> 清空
          </button>
        </div>
      </div>

      <div className="stack" style={{ gap: 6 }}>
        {ROSTER_LANE_KEYS.map((laneKey, idx) => {
          const laneMeta = KPL_LANES[idx];
          const curName = players[idx] || "";
          const curInfo = curName ? playerMap.get(curName) : undefined;
          const lanePool = rosters.players_by_lane?.[laneKey] || [];
          const teamLocalNames: string[] = [];
          const laneStarter = (teamEntry?.roster || []).find(p => normalizeLaneKey(p.lane) === laneKey)?.player;
          if (laneStarter) teamLocalNames.push(laneStarter);
          for (const p of teamEntry?.roster || []) {
            if (p.player && !teamLocalNames.includes(p.player)) teamLocalNames.push(p.player);
          }
          for (const sub of teamSubs) {
            if (sub && !teamLocalNames.includes(sub)) teamLocalNames.push(sub);
          }
          const localSet = new Set(teamLocalNames);
          const inOptions = !curName || localSet.has(curName) || lanePool.some(p => p.player === curName);
          const topTwo = (curInfo?.top_heroes || []).slice(0, 2);

          return (
            <div key={laneKey} style={{ minWidth: 0, padding: "6px 8px", borderRadius: 7, background: "var(--bg-soft)", border: "1px solid var(--bd)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "0 0 46px", whiteSpace: "nowrap" }}>
                  <LaneIcon lane={laneKey} size={13} /> {laneMeta?.short || laneKey}
                </span>
                <select
                  value={curName}
                  disabled={disabled}
                  onChange={e => setSlot(idx, e.target.value)}
                  aria-label={`${isBlue ? "藍方" : "紅方"}${laneMeta?.label || laneKey}選手`}
                  style={{ flex: "1 1 auto", minWidth: 0, width: "100%", padding: "4px 8px", fontSize: 12.5 }}
                >
                  <option value="">未指定（使用戰隊基準）</option>
                  {!inOptions && curName && <option value={curName}>{curName}（自訂）</option>}
                  {team && teamLocalNames.length > 0 && (
                    <optgroup label={`${team} 首發與替補`}>
                      {teamLocalNames.map(name => {
                        const info = playerMap.get(name);
                        const tag = teamStarters.has(name) ? "首發" : "替補";
                        return (
                          <option key={`t-${name}`} value={name}>
                            {name} [{tag}]{info ? ` · Elo ${Math.round(info.elo)}` : ""}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  <optgroup label={`全聯盟${laneMeta?.label || laneKey}選手`}>
                    {lanePool.filter(p => !localSet.has(p.player)).map(p => (
                      <option key={`l-${p.player}`} value={p.player}>
                        {p.player}{p.team ? `（${p.team}）` : ""} · Elo {Math.round(p.elo)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              {curInfo && (
                <div className="row" style={{ gap: 5, marginTop: 5, paddingLeft: 52, fontSize: 11, color: "var(--tx-dim)", fontVariantNumeric: "tabular-nums" }}>
                  <span style={{ fontWeight: 650, color: "var(--tx)" }}>Elo {Math.round(curInfo.elo)}</span>
                  <span className="mute2">{curInfo.games}場</span>
                  {topTwo.map(h => (
                    <span key={h.hero} className="pill pill-mute" style={{ fontSize: 10.5, padding: "1px 6px", gap: 4 }} title={`${curInfo.player} ${h.hero}：${h.n}場 · 勝率 ${Math.round(h.rate * 100)}%`}>
                      <HeroIcon name={h.hero} size={13} />
                      <span>{h.hero}</span>
                      <span className="mute2">{Math.round(h.rate * 100)}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface RosterPickerProps {
  rosters: RostersResp | null;
  blueTeam: string;
  redTeam: string;
  bluePlayers: string[];
  redPlayers: string[];
  onBluePlayersChange: (next: string[]) => void;
  onRedPlayersChange: (next: string[]) => void;
  enabled: boolean;
  onEnabledChange: (next: boolean) => void;
  title?: string;
  subtitle?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}

export default function RosterPicker({
  rosters,
  blueTeam,
  redTeam,
  bluePlayers,
  redPlayers,
  onBluePlayersChange,
  onRedPlayersChange,
  enabled,
  onEnabledChange,
  title = "啟用首發 5 人選手模擬",
  subtitle = "選隊自動帶入最新 5 路首發，支援替補與跨隊轉會模擬",
  disabled = false,
  style,
}: RosterPickerProps) {
  const [expanded, setExpanded] = useState(false);
  const playerMap = useMemo(() => buildPlayerMap(rosters), [rosters]);

  if (!rosters) return null;

  const blueCount = bluePlayers.filter(Boolean).length;
  const redCount = redPlayers.filter(Boolean).length;
  const blueAvg = calcAvgElo(bluePlayers, playerMap);
  const redAvg = calcAvgElo(redPlayers, playerMap);

  const ensureDefaultsIfEmpty = () => {
    if (blueTeam && blueCount === 0) onBluePlayersChange(getTeamDefaultRoster(rosters, blueTeam));
    if (redTeam && redCount === 0) onRedPlayersChange(getTeamDefaultRoster(rosters, redTeam));
  };

  const toggleEnabled = () => {
    if (disabled) return;
    const next = !enabled;
    onEnabledChange(next);
    if (next) {
      ensureDefaultsIfEmpty();
      setExpanded(true);
    } else {
      setExpanded(false);
    }
  };

  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !enabled && !disabled) {
      onEnabledChange(true);
      ensureDefaultsIfEmpty();
    }
  };

  return (
    <div
      style={{
        borderRadius: 9,
        border: enabled
          ? "1px solid color-mix(in srgb, var(--accent) 42%, var(--bd-strong))"
          : "1px solid var(--bd)",
        background: "var(--bg-soft)",
        padding: "8px 10px",
        minWidth: 0,
        ...style,
      }}
    >
      <div className="row-between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8, minWidth: 0, flex: "1 1 auto" }}>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={disabled}
            onClick={toggleEnabled}
            className={`btn btn-sm ${enabled ? "btn-primary" : ""}`}
            style={{ padding: "4px 9px", fontSize: 12, gap: 5 }}
          >
            <Users size={13} strokeWidth={1.75} />
            {title}
          </button>
          {enabled ? (
            <div className="row small" style={{ gap: 6, minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
              <span className="pill pill-blue" style={{ fontSize: 11, padding: "1px 6px" }}>
                藍 {blueCount}/5{blueAvg !== null ? ` · ${Math.round(blueAvg)}` : ""}
              </span>
              <span className="pill pill-red" style={{ fontSize: 11, padding: "1px 6px" }}>
                紅 {redCount}/5{redAvg !== null ? ` · ${Math.round(redAvg)}` : ""}
              </span>
            </div>
          ) : (
            <span className="small mute2" style={{ minWidth: 0 }}>{subtitle}</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: "3px 8px", fontSize: 11.5, flex: "0 0 auto" }}
          onClick={toggleExpanded}
          aria-expanded={expanded}
        >
          {expanded ? <>收合 <ChevronUp size={13} strokeWidth={1.75} /></> : <>展開配置 <ChevronDown size={13} strokeWidth={1.75} /></>}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: 10 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(245px, 100%), 1fr))",
              gap: 10,
            }}
          >
            <RosterSideColumn
              side="B"
              team={blueTeam}
              players={bluePlayers}
              onChange={onBluePlayersChange}
              rosters={rosters}
              playerMap={playerMap}
              disabled={disabled}
            />
            <RosterSideColumn
              side="R"
              team={redTeam}
              players={redPlayers}
              onChange={onRedPlayersChange}
              rosters={rosters}
              playerMap={playerMap}
              disabled={disabled}
            />
          </div>
          <div className="small mute2" style={{ marginTop: 7 }}>
            可自由切換本隊替補或跨隊轉會選手；取消勾選開關可即時對照純陣容／戰隊基準。
          </div>
        </div>
      )}
    </div>
  );
}

export function buildBoardRosters(
  blueTeam: string,
  redTeam: string,
  bluePlayers: string[],
  redPlayers: string[],
  enabled: boolean,
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!enabled) return out;
  const fill = (teamKey: string, list: string[]) => {
    const k = (teamKey || "").trim();
    if (!k) return;
    const rec: Record<string, string> = {};
    ROSTER_LANE_KEYS.forEach((laneKey, idx) => {
      const p = (list[idx] || "").trim();
      if (p) rec[laneKey] = p;
    });
    if (Object.keys(rec).length > 0) out[k] = rec;
  };
  fill(blueTeam, bluePlayers);
  fill(redTeam, redPlayers);
  return out;
}

export function useTeamRosterState(
  rosters: RostersResp | null,
  initialBlueTeam = "",
  initialRedTeam = "",
) {
  const [blueTeam, setBlueTeamRaw] = useState(initialBlueTeam);
  const [redTeam, setRedTeamRaw] = useState(initialRedTeam);
  const [rosterEnabled, setRosterEnabledRaw] = useState(false);
  const [bluePlayers, setBluePlayers] = useState<string[]>([...EMPTY_ROSTER]);
  const [redPlayers, setRedPlayers] = useState<string[]>([...EMPTY_ROSTER]);
  const manualOffRef = React.useRef(false);
  const syncedInitRef = React.useRef(false);

  const hasTeamEntry = (team: string) => Boolean(team && rosters?.teams?.[team]?.roster?.length);

  useEffect(() => {
    if (!rosters || syncedInitRef.current) return;
    syncedInitRef.current = true;
    let autoOn = false;
    if (hasTeamEntry(blueTeam) && bluePlayers.every(p => !p)) {
      setBluePlayers(getTeamDefaultRoster(rosters, blueTeam));
      autoOn = true;
    }
    if (hasTeamEntry(redTeam) && redPlayers.every(p => !p)) {
      setRedPlayers(getTeamDefaultRoster(rosters, redTeam));
      autoOn = true;
    }
    if (autoOn && !manualOffRef.current) setRosterEnabledRaw(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosters]);

  const setBlueTeam = (next: string) => {
    setBlueTeamRaw(next);
    const nextPlayers = getTeamDefaultRoster(rosters, next);
    setBluePlayers(nextPlayers);
    if (hasTeamEntry(next) && !manualOffRef.current) setRosterEnabledRaw(true);
    else if (!hasTeamEntry(next) && !hasTeamEntry(redTeam) && redPlayers.every(p => !p)) setRosterEnabledRaw(false);
  };

  const setRedTeam = (next: string) => {
    setRedTeamRaw(next);
    const nextPlayers = getTeamDefaultRoster(rosters, next);
    setRedPlayers(nextPlayers);
    if (hasTeamEntry(next) && !manualOffRef.current) setRosterEnabledRaw(true);
    else if (!hasTeamEntry(blueTeam) && !hasTeamEntry(next) && bluePlayers.every(p => !p)) setRosterEnabledRaw(false);
  };

  const setRosterEnabled = (next: boolean) => {
    manualOffRef.current = !next;
    setRosterEnabledRaw(next);
  };

  const swapTeamRosters = () => {
    setBlueTeamRaw(redTeam);
    setRedTeamRaw(blueTeam);
    setBluePlayers([...redPlayers]);
    setRedPlayers([...bluePlayers]);
  };

  return {
    blueTeam, setBlueTeam, setBlueTeamRaw,
    redTeam, setRedTeam, setRedTeamRaw,
    rosterEnabled, setRosterEnabled, setRosterEnabledRaw, manualOffRef,
    bluePlayers, setBluePlayers,
    redPlayers, setRedPlayers,
    swapTeamRosters,
  };
}




