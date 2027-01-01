import React from "react";
import { ChevronLeft, ChevronRight, Flame, Loader2, Timer } from "lucide-react";
import { fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import { HeroSplash } from "./HeroSplash";
import { KPL_LANES, LaneIcon, TeamBadge, laneMetaOf } from "./TeamBadge";

export function BpMiniBans({
  side,
  banEvents,
  banHands,
  cur,
  finished,
  isPeak,
  heroNames,
  slice,
}: {
  side: "B" | "R";
  banEvents: any[];
  banHands: number[];
  cur: any;
  finished: boolean;
  isPeak: boolean;
  heroNames: Record<number, string>;
  slice?: [number, number];
}) {
  if (isPeak) return <span className="bp-w-banlabel">無 Ban 位</span>;
  const [from, to] = slice || [0, 5];
  const indices = Array.from({ length: to - from }, (_, i) => from + i);
  return (
    <div className={`bp-dock-bans ${side === "R" ? "r" : ""}`}>
      {indices.map(idx => {
        const ev = banEvents[idx];
        const isCur = !finished && cur?.side === side && cur?.action === "ban" && banEvents.length === idx;
        const handNo = ev?.hand ?? banHands[idx];
        const hid = ev ? Number(ev.hero_id) : undefined;
        const hName = ev?.hero || (hid ? heroNames[hid] : "") || "";
        return (
          <React.Fragment key={`${side}-mb-${idx}`}>
            {!slice && idx === 2 && <div className="bp-ban-sep" />}
            <div
              className={`bp-ban-mini ${ev ? "filled" : "is-empty"} ${isCur ? "cur" : ""}`}
              title={ev ? `#${handNo} Ban：${hName}` : `#${handNo} Ban 位`}
            >
              {ev ? (
                <>
                  <HeroIcon id={hid} name={hName} size={38} />
                  <span className="bp-ban-name">{hName}</span>
                </>
              ) : null}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function BpScoreCenter({
  ser,
  mode,
  cur,
  finished,
  isPeak,
  aiThinking,
  timerEnabled,
  secondsLeft,
  hideWinrate,
  blueWr,
  redWr,
  phaseText,
  busyStatus,
}: {
  ser: any;
  mode: string;
  cur: any;
  finished: boolean;
  isPeak: boolean;
  aiThinking: boolean;
  timerEnabled: boolean;
  secondsLeft: number;
  hideWinrate: boolean;
  blueWr: number;
  redWr: number;
  phaseText: string;
  busyStatus?: string;
}) {
  const activeBusyText = busyStatus || (aiThinking ? "AI 思考中" : "");
  const showScore = ser && ser.format !== "single";
  const leftNum = showScore ? (ser.blue_slot === "A" ? ser.score_a : ser.score_b) : 0;
  const rightNum = showScore ? (ser.blue_slot === "A" ? ser.score_b : ser.score_a) : 0;
  return (
    <div className="bp-dock-center">
      <div className="bp-dock-score">
        {!finished && cur?.side === "B" && <ChevronLeft size={16} strokeWidth={2.5} color="var(--bp-blue)" />}
        {timerEnabled && !finished ? (
          <span style={{ color: secondsLeft <= 5 ? "var(--bp-red)" : "var(--bp-tx)" }}>
            {String(secondsLeft).padStart(2, "0")}
          </span>
        ) : showScore ? (
          <>
            <span style={{ color: "var(--bp-blue)" }}>{leftNum}</span>
            <span className="vs">vs</span>
            <span style={{ color: "var(--bp-red)" }}>{rightNum}</span>
          </>
        ) : (
          <span className="vs" style={{ fontSize: 13 }}>{mode === "replay" ? "BP 回放" : mode === "sandbox" ? "模擬沙盤" : "單局對戰"}</span>
        )}
        {!finished && cur?.side === "R" && <ChevronRight size={16} strokeWidth={2.5} color="var(--bp-red)" />}
      </div>
      <div className="bp-dock-phase">
        {isPeak && <Flame size={12} strokeWidth={2} color="var(--bp-gold)" />}
        <span>{phaseText}</span>
        {activeBusyText && (
          <span className="bp-phase-busy" role="status" aria-live="polite">
            <Loader2 size={11} strokeWidth={2.5} className="bp-spin" />
            <span>{activeBusyText}</span>
          </span>
        )}
        {timerEnabled && !finished && <Timer size={11} strokeWidth={2} />}
      </div>
      {timerEnabled && !finished && (
        <div className="bp-timer-track" aria-hidden>
          <div
            className={`bp-timer-fill${secondsLeft <= 5 ? " danger" : ""}`}
            style={{ width: `${Math.max(0, Math.min(100, (secondsLeft / 30) * 100))}%` }}
          />
        </div>
      )}
      {!hideWinrate && (
        <div className="bp-dock-wr">
          <div className="bp-wr-nums">
            <span style={{ color: "var(--bp-blue)" }}>{fmtPct(blueWr)}</span>
            <span style={{ color: "var(--bp-red)" }}>{fmtPct(redWr)}</span>
          </div>
          <div className="bp-wr-track">
            <div className="b" style={{ width: `${Math.max(2, Math.min(98, blueWr * 100))}%` }} />
            <div className="r" />
          </div>
        </div>
      )}
    </div>
  );
}

export interface FocusActionItem {
  action: "ban" | "pick";
  hand?: number;
  hero_id: number;
  hero_name: string;
  lane?: string;
  player?: string;
}

export function BpFocusBanner({
  side,
  teamName,
  teamRoster,
  latestAction,
  heroNames,
  isTurning,
  isPeakHidden,
}: {
  side: "B" | "R";
  teamName: string;
  teamRoster: Record<string, string>;
  latestAction?: FocusActionItem;
  heroNames: Record<number, string>;
  isTurning: boolean;
  isPeakHidden: boolean;
}) {
  const showHero = latestAction && !isPeakHidden;
  const isBan = showHero && latestAction.action === "ban";
  const lMeta = showHero && !isBan ? laneMetaOf(latestAction.lane) : undefined;
  const hName = latestAction ? (latestAction.hero_name || heroNames[latestAction.hero_id] || "") : "";
  return (
    <div className={`bp-focus-card ${side === "B" ? "b" : "r"}${isTurning ? " is-turning" : ""}${isBan ? " is-ban" : ""}`}>
      {showHero ? (
        <>
          <HeroSplash id={latestAction.hero_id} name={hName} variant="banner" />
          <div className={`bp-focus-scrim${isBan ? " ban" : ""}`} />
          <div className="bp-focus-caption">
            <div>
              {isBan && (
                <span className="bp-ban-tag-badge">BAN{latestAction.hand ? ` #${latestAction.hand}` : ""}</span>
              )}
              <div className="bp-fc-name">{hName}</div>
              <div className="bp-fc-sub">
                {isBan ? (
                  <span>已禁用英雄</span>
                ) : (
                  <>
                    <LaneIcon lane={latestAction.lane} size={13} />
                    <span>{lMeta?.label || "待定分路"}{latestAction.player ? ` · ${latestAction.player}` : ""}</span>
                  </>
                )}
              </div>
            </div>
            <TeamBadge team={teamName} side={side} size={34} />
          </div>
        </>
      ) : (
        <div className="bp-focus-watermark">
          <div className="bp-focus-teamline">
            <TeamBadge team={teamName} side={side} size={36} />
            <span>{teamName}</span>
          </div>
          <div className="bp-focus-roster">
            {KPL_LANES.map(ln => (
              <div key={ln.key} className="bp-fr-item">
                <LaneIcon lane={ln.key} size={18} />
                <b>{teamRoster[ln.key] || ln.short}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function BpUsedStrip({ ser, globalHistory }: { ser: any; globalHistory: any }) {
  if (!ser || (ser.format === "single" && !(ser.used_a_names || []).length && !(ser.used_b_names || []).length)) return null;
  const sides = [
    { key: "b", list: globalHistory?.listA || [], raw: ser.used_a_names || [], isBlue: ser.blue_slot === "A" },
    { key: "r", list: globalHistory?.listB || [], raw: ser.used_b_names || [], isBlue: ser.blue_slot === "B" },
  ];
  const ordered = sides[0].isBlue ? sides : [sides[1], sides[0]];
  return (
    <div className="bp-used-strip">
      {ordered.map((sb, i) => {
        const histSet = new Set(sb.list.flatMap((g: any) => g.heroes || []));
        const extra = (sb.raw || []).filter((hn: string) => !histSet.has(hn));
        return (
          <React.Fragment key={sb.key}>
            {i === 1 && <div className="bp-used-label">已使用英雄</div>}
            <div className={`bp-used-side ${i === 1 ? "r" : "b"}`}>
              {extra.length > 0 && (
                <div className="bp-used-grp">
                  <span className="bp-used-gno">前置</span>
                  {extra.map((hn: string) => <HeroIcon key={hn} name={hn} size={22} className="bp-used-ico" />)}
                </div>
              )}
              {sb.list.map((g: any) => (
                <div key={g.gameNo} className="bp-used-grp">
                  <span className="bp-used-gno">G{g.gameNo}</span>
                  {(g.heroes || []).map((hn: string) => <HeroIcon key={`${g.gameNo}-${hn}`} name={hn} size={22} className="bp-used-ico" />)}
                </div>
              ))}
              {!sb.list.length && !extra.length && <span style={{ fontSize: 10.5, color: "var(--bp-tx-mute)" }}>尚無</span>}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function BpLaneLamps({ laneCounts, flexHintLanes }: { laneCounts: Record<string, number>; flexHintLanes: Set<string> }) {
  return (
    <div className="bp-lane-lamps" title="五路陣容覆蓋檢查">
      {KPL_LANES.map(ln => {
        const cnt = laneCounts[ln.key] || 0;
        const isFlex = cnt === 0 && flexHintLanes.has(ln.key);
        const cls = cnt === 1 ? "ok" : cnt >= 2 || isFlex ? "dup" : "";
        return (
          <div key={ln.key} className={`bp-lane-chip ${cls}`}>
            <LaneIcon lane={ln.key} size={11} />
            <span>{ln.short}{cnt > 1 ? `×${cnt}` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

export interface ClashItem {
  hero_id?: number;
  hero_name?: string;
  lane?: string;
  player?: string;
}

export interface ClashBanItem {
  hero_id?: number;
  hero_name?: string;
  hand?: number;
}

/** 5v5 陣容對撞海報（左右雙翼大立繪 + 中央五路中軸 + 底部 Ban 英雄列）。 */
export function BpShowcaseClash({
  blueItems,
  redItems,
  blueBans = [],
  redBans = [],
  heroNames,
  blueTeam,
  redTeam,
}: {
  blueItems: ClashItem[];
  redItems: ClashItem[];
  blueBans?: ClashBanItem[];
  redBans?: ClashBanItem[];
  heroNames: Record<number, string>;
  blueTeam?: string;
  redTeam?: string;
}) {
  const isFull = blueItems.length >= 5 && redItems.length >= 5;
  const assignSlots = (items: ClashItem[]): (ClashItem | undefined)[] => {
    const slots: (ClashItem | undefined)[] = Array(KPL_LANES.length).fill(undefined);
    const used = new Set<number>();
    KPL_LANES.forEach((ln, idx) => {
      const hitIdx = items.findIndex((x, i) => !used.has(i) && x.lane === ln.key);
      if (hitIdx >= 0) {
        slots[idx] = items[hitIdx];
        used.add(hitIdx);
      }
    });
    // 搖擺或撞路未落位的英雄依序補進空位（保證每位英雄只出現一次）
    items.forEach((x, i) => {
      if (used.has(i)) return;
      const emptyIdx = slots.findIndex(s => !s);
      if (emptyIdx >= 0) {
        slots[emptyIdx] = x;
        used.add(i);
      }
    });
    return slots;
  };

  const renderHalf = (items: ClashItem[], side: "B" | "R") => {
    const slots = assignSlots(items);
    return (
    <div className="bp-clash-col">
      {KPL_LANES.map((ln, idx) => {
        const it = slots[idx];
        const name = it?.hero_name || (it?.hero_id ? heroNames[it.hero_id] : "") || "";
        return (
          <div key={`${side}-${ln.key}`} className={`bp-clash-row ${side === "B" ? "b" : "r"}`}>
            {it?.hero_id ? (
              <>
                <HeroSplash id={it.hero_id} name={name} variant="banner" />
                <div className={side === "B" ? "bp-clash-scrim-b" : "bp-clash-scrim-r"} />
                <div className="bp-clash-meta">
                  <div className="bp-clash-hero">{name}</div>
                  <div className="bp-clash-sub">{it.player ? `${it.player} · ${ln.label}` : ln.label}</div>
                </div>
              </>
            ) : (
              <span style={{ fontSize: 11, color: "var(--bp-tx-mute)", letterSpacing: ".1em" }}>待選</span>
            )}
          </div>
        );
      })}
    </div>
    );
  };

  return (
    <div className={`bp-clash-shell${isFull ? " is-full" : ""}`}>
      <div className="bp-clash-banner">
        <span className="bp-cb-side">{blueTeam || "藍方"}</span>
        <span>{isFull ? "FINAL DRAFT · 5V5 CLASH" : `陣容集結中 · ${blueItems.length}v${redItems.length}`}</span>
        <span className="bp-cb-side">{redTeam || "紅方"}</span>
      </div>
      <div className="bp-clash">
        {renderHalf(blueItems, "B")}
        <div className="bp-clash-mid">
          {KPL_LANES.map(ln => (
            <div key={ln.key} className="bp-clash-lane-cell">
              <LaneIcon lane={ln.key} size={17} />
              <span>{ln.short}</span>
            </div>
          ))}
        </div>
        {renderHalf(redItems, "R")}
      </div>
      {(blueBans.length > 0 || redBans.length > 0) && (
        <div className="bp-clash-bans">
          <div className="bp-cb-list b">
            {blueBans.map((b, i) => {
              const nm = b.hero_name || (b.hero_id ? heroNames[b.hero_id] : "") || "";
              return (
                <span key={`bb-${i}`} className="bp-cb-item" title={`藍方 Ban #${b.hand ?? i + 1}：${nm}`}>
                  <HeroIcon id={b.hero_id} name={nm} size={22} />
                  <span>{nm}</span>
                </span>
              );
            })}
          </div>
          <span className="bp-cb-mid">BAN</span>
          <div className="bp-cb-list r">
            {redBans.map((b, i) => {
              const nm = b.hero_name || (b.hero_id ? heroNames[b.hero_id] : "") || "";
              return (
                <span key={`rb-${i}`} className="bp-cb-item" title={`紅方 Ban #${b.hand ?? i + 1}：${nm}`}>
                  <HeroIcon id={b.hero_id} name={nm} size={22} />
                  <span>{nm}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
