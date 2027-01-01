import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight, ArrowRight, Check, ExternalLink, Info, Layers, Link2, RefreshCw, RotateCcw, Search, Shuffle, Swords, Undo2, Users, X,
} from "lucide-react";
import { get, post, fmtPct, fmtNum } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import { playHeroVoice } from "../utils/heroVoice";
import { HeroSplash } from "../components/HeroSplash";
import { KPL_LANES, LaneIcon, TeamBadge, laneMetaOf, normalizeLaneKey } from "../components/TeamBadge";
import RosterPicker, {
  getTeamDefaultRoster,
  toApiPlayers,
  useRosters,
  useTeamRosterState,
  type PlayerLayerInfo,
} from "../components/RosterPicker";
import "../components/bpBroadcast.css";

interface LoadedGameMeta {
  id: string;
  date?: string;
  stage?: string;
  blue_team?: string;
  red_team?: string;
  winner_team?: string;
  winner_side?: string;
}

interface SwapCompareState {
  origBlueLabel: string;
  origRedLabel: string;
  origBlueWr: number;
}

export default function LineupPredict() {
  const [sp] = useSearchParams();
  const startBlue = sp.get("blue") || "";
  const startRed = sp.get("red") || "";
  const [meta, setMeta] = useState<any>(null);
  const { rosters } = useRosters();
  const {
    blueTeam, setBlueTeam, setBlueTeamRaw,
    redTeam, setRedTeam, setRedTeamRaw,
    rosterEnabled, setRosterEnabled, setRosterEnabledRaw, manualOffRef,
    bluePlayers, setBluePlayers,
    redPlayers, setRedPlayers,
    swapTeamRosters,
  } = useTeamRosterState(rosters);
  const [blue, setBlue] = useState<string[]>(() => startBlue ? startBlue.split(",").filter(Boolean).slice(0, 5) : []);
  const [red, setRed] = useState<string[]>(() => startRed ? startRed.split(",").filter(Boolean).slice(0, 5) : []);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [loadedGame, setLoadedGame] = useState<LoadedGameMeta | null>(null);
  const [swapCompare, setSwapCompare] = useState<SwapCompareState | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const evalGenRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const samplePoolRef = useRef<string[]>([]);
  const lastSampleIdRef = useRef<string>("");
  const [pickSide, setPickSide] = useState<"B" | "R">("B");
  const [pickHistory, setPickHistory] = useState<("B" | "R")[]>([]);
  const [laneFilter, setLaneFilter] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => () => {
    if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setMeta(d); }).catch(() => {});
    return () => ac.abort();
  }, []);

  const heroes: any[] = meta?.heroes || [];
  const teams: string[] = meta?.teams || [];
  const heroByName = useMemo(() => {
    const m = new Map<string, any>();
    heroes.forEach(h => m.set(h.hero_name, h));
    return m;
  }, [heroes]);
  const used = new Set([...blue, ...red]);

  const filtered = heroes.filter(h => {
    if (used.has(h.hero_name)) return false;
    if (laneFilter && normalizeLaneKey(h.lane) !== laneFilter) return false;
    if (q) {
      const nq = q.trim();
      const kws = Array.from(new Set([nq, toSimplified(nq), toTraditional(nq)]));
      if (!kws.some(k => h.hero_name.includes(k))) return false;
    }
    return true;
  });

  const add = (name: string) => {
    const hm = heroByName.get(name);
    if (pickSide === "B" && blue.length < 5) {
      setBlue([...blue, name]);
      setPickHistory([...pickHistory, "B"]);
      setLoadedGame(null);
      setSwapCompare(null);
      try { if (localStorage.getItem("kpl_bp_voice_v1") !== "0" && hm?.hero_id) playHeroVoice(hm.hero_id); } catch {}
    } else if (pickSide === "R" && red.length < 5) {
      setRed([...red, name]);
      setPickHistory([...pickHistory, "R"]);
      setLoadedGame(null);
      setSwapCompare(null);
      try { if (localStorage.getItem("kpl_bp_voice_v1") !== "0" && hm?.hero_id) playHeroVoice(hm.hero_id); } catch {}
    }
  };

  const undoLast = () => {
    setLoadedGame(null);
    setSwapCompare(null);
    if (pickHistory.length > 0) {
      const last = pickHistory[pickHistory.length - 1];
      setPickHistory(pickHistory.slice(0, -1));
      if (last === "B" && blue.length) setBlue(blue.slice(0, -1));
      else if (last === "R" && red.length) setRed(red.slice(0, -1));
    } else if (pickSide === "B" ? blue.length : red.length) {
      if (pickSide === "B") setBlue(blue.slice(0, -1));
      else setRed(red.slice(0, -1));
    }
  };

  const evaluate = async (
    bArr = blue,
    rArr = red,
    bt = blueTeam,
    rt = redTeam,
    bpArr = bluePlayers,
    rpArr = redPlayers,
    useRoster = rosterEnabled,
  ) => {
    if (!bArr.length || !rArr.length) return;
    const myGen = ++evalGenRef.current;
    setBusy(true);
    setErr("");
    const bpPayload = useRoster ? toApiPlayers(bpArr) : null;
    const rpPayload = useRoster ? toApiPlayers(rpArr) : null;
    try {
      const [r, p] = await Promise.all([
        post("/api/advisor/diagnose", {
          blue: bArr,
          red: rArr,
          blue_team: bt || null,
          red_team: rt || null,
          ...(bpPayload ? { blue_players: bpPayload } : {}),
          ...(rpPayload ? { red_players: rpPayload } : {}),
        }),
        post("/api/predict/bp", {
          blue: bArr,
          red: rArr,
          blue_team: bt || null,
          red_team: rt || null,
          ...(bpPayload ? { blue_players: bpPayload } : {}),
          ...(rpPayload ? { red_players: rpPayload } : {}),
        }),
      ]);
      if (myGen === evalGenRef.current) setRes({ ...r, pred: p });
    } catch (e: any) {
      if (myGen === evalGenRef.current) setErr(e?.message || "預測請求失敗，請稍後再試");
    } finally {
      if (myGen === evalGenRef.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (startBlue && startRed) {
      evaluate(startBlue.split(",").filter(Boolean).slice(0, 5), startRed.split(",").filter(Boolean).slice(0, 5));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startBlue, startRed]);

  const copyShare = () => {
    const url = `${window.location.origin}${window.location.pathname}#/lineup-predict?blue=${encodeURIComponent(blue.join(","))}&red=${encodeURIComponent(red.join(","))}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  const swapSides = () => {
    const nextBlue = [...red];
    const nextRed = [...blue];
    const nextBt = redTeam;
    const nextRt = blueTeam;
    const nextBp = [...redPlayers];
    const nextRp = [...bluePlayers];
    const hadRes = Boolean(res);
    const prevWr = res?.pred?.primary?.blue_winrate ?? null;
    setBlue(nextBlue);
    setRed(nextRed);
    swapTeamRosters();
    setPickHistory(prev => prev.map(s => (s === "B" ? "R" : "B")));
    setLoadedGame(null);
    if (hadRes && nextBlue.length && nextRed.length) {
      setSwapCompare(prevWr != null ? {
        origBlueLabel: blueTeam || "原藍方陣容",
        origRedLabel: redTeam || "原紅方陣容",
        origBlueWr: prevWr,
      } : null);
      evaluate(nextBlue, nextRed, nextBt, nextRt, nextBp, nextRp, rosterEnabled);
    } else {
      setSwapCompare(null);
    }
  };

  const applySwap = (side: "B" | "R", outHero: string, inHero: string) => {
    if (busy || !outHero || !inHero) return;
    if (side === "B") {
      if (!blue.includes(outHero) || blue.includes(inHero) || red.includes(inHero)) return;
      const nextBlue = blue.map(h => (h === outHero ? inHero : h));
      setBlue(nextBlue);
      setLoadedGame(null);
      setSwapCompare(null);
      evaluate(nextBlue, red, blueTeam, redTeam);
    } else {
      if (!red.includes(outHero) || red.includes(inHero) || blue.includes(inHero)) return;
      const nextRed = red.map(h => (h === outHero ? inHero : h));
      setRed(nextRed);
      setLoadedGame(null);
      setSwapCompare(null);
      evaluate(blue, nextRed, blueTeam, redTeam);
    }
  };

  const loadSampleGame = async () => {
    if (loadingSample || busy) return;
    setLoadingSample(true);
    setErr("");
    try {
      let pool = samplePoolRef.current;
      if (!pool.length) {
        const mRes = await get("/api/matches?limit=30");
        const ids: string[] = [];
        for (const m of (mRes?.matches || [])) {
          for (const gid of (m?.battle_ids || [])) {
            if (gid) ids.push(String(gid));
          }
        }
        pool = ids;
        samplePoolRef.current = pool;
      }
      if (!pool.length) {
        setErr("暫無可載入的 KPL 實戰對局");
        return;
      }
      let pickedGame: any = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const candidates = pool.length > 1 ? pool.filter(id => id !== lastSampleIdRef.current) : pool;
        const gid = candidates[Math.floor(Math.random() * candidates.length)];
        const g = await get(`/api/games/${encodeURIComponent(gid)}`);
        const bPicks = (g?.picks || []).filter((p: any) => p.side === "B").map((p: any) => p.hero).slice(0, 5);
        const rPicks = (g?.picks || []).filter((p: any) => p.side === "R").map((p: any) => p.hero).slice(0, 5);
        if (bPicks.length >= 5 && rPicks.length >= 5 && !g?.is_mirror) {
          pickedGame = { g, bPicks, rPicks };
          break;
        }
        if (!pickedGame && bPicks.length && rPicks.length) {
          pickedGame = { g, bPicks, rPicks };
        }
      }
      if (!pickedGame) {
        setErr("讀取 KPL 實戰對局失敗，請再試一次");
        return;
      }
      const { g, bPicks, rPicks } = pickedGame;
      lastSampleIdRef.current = String(g.id);
      const bt = g.blue_team || "";
      const rt = g.red_team || "";
      const nextBp = getTeamDefaultRoster(rosters, bt);
      const nextRp = getTeamDefaultRoster(rosters, rt);
      const nextRosterOn = !manualOffRef.current && (nextBp.some(Boolean) || nextRp.some(Boolean));
      setBlue(bPicks);
      setRed(rPicks);
      setBlueTeamRaw(bt);
      setRedTeamRaw(rt);
      setBluePlayers(nextBp);
      setRedPlayers(nextRp);
      setRosterEnabledRaw(nextRosterOn);
      setPickHistory([]);
      setSwapCompare(null);
      setLoadedGame({
        id: String(g.id),
        date: g.date,
        stage: g.stage,
        blue_team: bt,
        red_team: rt,
        winner_team: g.winner_team,
        winner_side: g.winner_side,
      });
      await evaluate(bPicks, rPicks, bt, rt, nextBp, nextRp, nextRosterOn);
    } catch (e: any) {
      setErr(e?.message || "載入 KPL 實戰對局失敗，請稍後再試");
    } finally {
      setLoadingSample(false);
    }
  };

  useEffect(() => {
    if (!rosters || !loadedGame || manualOffRef.current) return;
    if (bluePlayers.some(Boolean) || redPlayers.some(Boolean)) return;
    const bt = loadedGame.blue_team || "";
    const rt = loadedGame.red_team || "";
    const nextBp = getTeamDefaultRoster(rosters, bt);
    const nextRp = getTeamDefaultRoster(rosters, rt);
    if (!nextBp.some(Boolean) && !nextRp.some(Boolean)) return;
    setBluePlayers(nextBp);
    setRedPlayers(nextRp);
    setRosterEnabledRaw(true);
    if (blue.length && red.length) {
      evaluate(blue, red, bt, rt, nextBp, nextRp, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosters, loadedGame?.id]);

  const blueWr = res?.pred?.primary?.blue_winrate ?? 0.5;
  const redWr = 1 - blueWr;
  const wrDiffPp = (blueWr - redWr) * 100;
  const blueSwaps: any[] = res?.blue_swap_suggestions ?? res?.swap_suggestions ?? [];
  const redSwaps: any[] = res?.red_swap_suggestions ?? [];
  const matchups: any[] = res?.matchups ?? [];
  const blueSynergy: any[] = res?.analysis?.blue?.synergy ?? [];
  const redSynergy: any[] = res?.analysis?.red?.synergy ?? [];
  const playerLayer: PlayerLayerInfo | null =
    (res?.pred?.player_layer?.enabled ? res.pred.player_layer : null)
    || (res?.pred?.primary?.player_layer?.enabled ? res.pred.primary.player_layer : null);
  const fmtSignedPp = (v?: number | null) => {
    if (typeof v !== "number" || Number.isNaN(v)) return "0.0pp";
    return `${v > 0 ? "+" : ""}${v.toFixed(1)}pp`;
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>陣容勝率預測</h1>
          <div className="muted small">
            自由搭配藍紅雙方 5v5 陣容（可選帶入兩隊戰隊風格），即時評估勝率、陣容相性與替換優化建議
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link to="/side-predict" className="btn btn-sm"><ArrowLeftRight size={13} strokeWidth={1.75} /> 敗方選邊預測</Link>
          <Link to="/draft" className="btn btn-primary btn-sm"><Layers size={13} strokeWidth={2} /> 20 手模擬 BP 沙盤 <ArrowRight size={13} /></Link>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row-between" style={{ gap: 6, marginBottom: 10 }}>
            <div className="small muted" style={{ fontWeight: 600 }}>5v5 陣容配置</div>
            <div className="row" style={{ gap: 6 }}>
              <button
                className="btn btn-sm"
                disabled={loadingSample || busy}
                onClick={loadSampleGame}
                title="隨機載入近期真實 KPL 5v5 對局並即時評估"
              >
                {loadingSample ? (
                  <span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                ) : (
                  <Shuffle size={13} strokeWidth={1.75} />
                )}
                抽一場 KPL 實戰對局
              </button>
              <button
                className="btn btn-sm"
                disabled={busy || (!blue.length && !red.length && !blueTeam && !redTeam)}
                onClick={swapSides}
                title="一鍵互換藍紅雙方陣容與戰隊，即時對照執藍 vs 執紅勝率差"
              >
                <ArrowLeftRight size={13} strokeWidth={1.75} /> 藍紅互換
              </button>
            </div>
          </div>

          {loadedGame && (
            <div
              className="row-between small"
              style={{
                gap: 8,
                marginBottom: 10,
                padding: "7px 10px",
                borderRadius: 8,
                background: "var(--bg-soft)",
                border: "1px solid var(--bd-strong)",
              }}
            >
              <div style={{ minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span className="pill pill-accent">KPL 實戰</span>
                <span className="muted">{loadedGame.date || ""}{loadedGame.stage ? ` · ${loadedGame.stage}` : ""}</span>
                <span>
                  <b>{loadedGame.blue_team || "藍方"}</b> vs <b>{loadedGame.red_team || "紅方"}</b>
                </span>
                {loadedGame.winner_team && (
                  <span className={`pill ${loadedGame.winner_side === "B" ? "pill-blue" : "pill-red"}`}>
                    實際勝方：{loadedGame.winner_team}
                  </span>
                )}
              </div>
              <Link to={`/matches/${loadedGame.id}`} className="small nowrap" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                對局詳情 <ExternalLink size={12} strokeWidth={1.75} />
              </Link>
            </div>
          )}

          <div className="lp-team-row">
            <div className="lp-team-field b">
              <TeamBadge team={blueTeam || "BLUE"} side="B" size={28} />
              <select
                value={blueTeam}
                onChange={e => {
                  setBlueTeam(e.target.value);
                  setLoadedGame(null);
                  setSwapCompare(null);
                }}
                aria-label="藍方戰隊"
              >
                <option value="">藍方戰隊（不限 · 純陣容）</option>
                {teams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <span className="lp-team-vs">VS</span>
            <div className="lp-team-field r">
              <select
                value={redTeam}
                onChange={e => {
                  setRedTeam(e.target.value);
                  setLoadedGame(null);
                  setSwapCompare(null);
                }}
                aria-label="紅方戰隊"
              >
                <option value="">紅方戰隊（不限 · 純陣容）</option>
                {teams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <TeamBadge team={redTeam || "RED"} side="R" size={28} />
            </div>
          </div>

          <RosterPicker
            rosters={rosters}
            blueTeam={blueTeam}
            redTeam={redTeam}
            bluePlayers={bluePlayers}
            redPlayers={redPlayers}
            onBluePlayersChange={next => { setBluePlayers(next); setSwapCompare(null); }}
            onRedPlayersChange={next => { setRedPlayers(next); setSwapCompare(null); }}
            enabled={rosterEnabled}
            onEnabledChange={next => { setRosterEnabled(next); setSwapCompare(null); }}
            disabled={busy}
            style={{ marginBottom: 10 }}
          />

          <div className="grid g2" style={{ gap: 10 }}>
            <div>
              <h2 style={{ color: "var(--blue)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <span className="bp-dot-b" />
                藍方 5 席（{blue.length}/5）
              </h2>
              <div className="stack" style={{ gap: 6 }}>
                {[0, 1, 2, 3, 4].map(i => {
                  const hn = blue[i];
                  const hm = hn ? heroByName.get(hn) : undefined;
                  const lMeta = hm ? laneMetaOf(hm.lane) : undefined;
                  return (
                    <div
                      key={i}
                      onClick={() => { if (hn) { setBlue(blue.filter(x => x !== hn)); setLoadedGame(null); setSwapCompare(null); } }}
                      className={`lp-slot b ${hn ? "filled" : pickSide === "B" && blue.length === i ? "active-b" : ""}`}
                      title={hn ? "點擊移除" : ""}
                    >
                      {hn && (
                        <>
                          <HeroSplash id={hm?.hero_id} name={hn} variant="banner" className="lp-slot-bg" />
                          <div className="lp-slot-scrim-b" />
                        </>
                      )}
                      <div className="lp-slot-fg">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          {!hn && <span className="pill pill-mute" style={{ fontSize: 10 }}>B{i + 1}</span>}
                          <div style={{ minWidth: 0 }}>
                            <div className="lp-slot-name" style={{ fontWeight: hn ? 800 : 400 }}>{hn || "待選位置"}</div>
                            {hn && lMeta && <div className="lp-slot-sub"><LaneIcon lane={hm?.lane} size={11} /> {lMeta.label}</div>}
                          </div>
                        </div>
                        {hn && <X size={14} strokeWidth={2} style={{ opacity: 0.85, flex: "0 0 auto" }} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <h2 style={{ color: "var(--red)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <span className="bp-dot-r" />
                紅方 5 席（{red.length}/5）
              </h2>
              <div className="stack" style={{ gap: 6 }}>
                {[0, 1, 2, 3, 4].map(i => {
                  const hn = red[i];
                  const hm = hn ? heroByName.get(hn) : undefined;
                  const lMeta = hm ? laneMetaOf(hm.lane) : undefined;
                  return (
                    <div
                      key={i}
                      onClick={() => { if (hn) { setRed(red.filter(x => x !== hn)); setLoadedGame(null); setSwapCompare(null); } }}
                      className={`lp-slot r ${hn ? "filled" : pickSide === "R" && red.length === i ? "active-r" : ""}`}
                      title={hn ? "點擊移除" : ""}
                    >
                      {hn && (
                        <>
                          <HeroSplash id={hm?.hero_id} name={hn} variant="banner" className="lp-slot-bg" />
                          <div className="lp-slot-scrim-r" />
                        </>
                      )}
                      <div className="lp-slot-fg">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          {!hn && <span className="pill pill-mute" style={{ fontSize: 10 }}>R{i + 1}</span>}
                          <div style={{ minWidth: 0 }}>
                            <div className="lp-slot-name" style={{ fontWeight: hn ? 800 : 400 }}>{hn || "待選位置"}</div>
                            {hn && lMeta && <div className="lp-slot-sub"><LaneIcon lane={hm?.lane} size={11} /> {lMeta.label}</div>}
                          </div>
                        </div>
                        {hn && <X size={14} strokeWidth={2} style={{ opacity: 0.85, flex: "0 0 auto" }} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="divider" />
          <div className="row-between" style={{ gap: 8, marginBottom: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              <select value={pickSide} onChange={e => setPickSide(e.target.value as any)}>
                <option value="B">加入藍方</option>
                <option value="R">加入紅方</option>
              </select>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
                <input placeholder="搜尋英雄" value={q} onChange={e => setQ(e.target.value)} style={{ width: 132, paddingLeft: 26 }} />
              </div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-primary btn-sm" disabled={busy || !blue.length || !red.length} onClick={() => evaluate()}>
                {busy ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <span className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> 計算中…
                  </span>
                ) : "預測陣容勝率"}
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length} onClick={undoLast}>
                <Undo2 size={13} strokeWidth={1.75} /> 撤回
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length} onClick={copyShare}>
                {copied ? <><Check size={13} strokeWidth={2} /> 已複製</> : <><Link2 size={13} strokeWidth={1.75} /> 分享</>}
              </button>
              <button className="btn btn-sm" disabled={!blue.length && !red.length && !res} onClick={() => { setBlue([]); setRed([]); setPickHistory([]); setRes(null); setLoadedGame(null); setSwapCompare(null); }}>
                <RotateCcw size={13} strokeWidth={1.75} /> 清空
              </button>
            </div>
          </div>
          <div className="row" style={{ gap: 4, marginBottom: 8 }}>
            <span className={`chip sm ${laneFilter === "" ? "sel" : ""}`} onClick={() => setLaneFilter("")}>全部分路</span>
            {KPL_LANES.map(ln => (
              <span key={ln.key} className={`chip sm ${laneFilter === ln.key ? "sel" : ""}`} style={{ gap: 4 }} onClick={() => setLaneFilter(ln.key)}>
                <LaneIcon lane={ln.key} size={12} /> {ln.short}
              </span>
            ))}
          </div>
          <div className="row" style={{ gap: 5, maxHeight: 220, overflowY: "auto" }}>
            {!meta ? (
              <div style={{ width: "100%", padding: "18px 8px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--tx-dim)" }}>
                <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                <span className="small">載入英雄中…</span>
              </div>
            ) : (
              filtered.slice(0, 200).map(h => (
                <span key={h.hero_id} className="chip sm" style={{ gap: 5 }} onClick={() => add(h.hero_name)}>
                  <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 style={{ marginBottom: 0 }}>預測結果</h2>
            {busy && (
              <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> 計算中…
              </span>
            )}
          </div>
          {err && <div className="error-box" style={{ marginBottom: 10 }}>{err}</div>}
          {busy && !res && (
            <div className="loading" style={{ padding: "24px 12px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
              <span className="small">計算中…</span>
            </div>
          )}
          {!res && !busy && (
            <div className="stack" style={{ gap: 12, paddingTop: 6 }}>
              <div className="clash-meter">
                <div className="stat-label">當前配陣進度（可各選 1～5 位，系統自動補齊基準評估）</div>
                <div className="clash-meter-nums">
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="bp-dot-b" />
                    <b style={{ color: "var(--blue)", fontSize: 20, fontVariantNumeric: "tabular-nums" }}>藍方 {blue.length}/5</b>
                  </div>
                  <span className="clash-meter-diff">VS</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <b style={{ color: "var(--red)", fontSize: 20, fontVariantNumeric: "tabular-nums" }}>紅方 {red.length}/5</b>
                    <span className="bp-dot-r" />
                  </div>
                </div>
                <div className="clash-meter-track">
                  <div className="b" style={{ width: "50%" }} />
                  <div className="r" />
                </div>
              </div>
              <div style={{ padding: "12px 14px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)" }}>
                <div className="small" style={{ fontWeight: 700, marginBottom: 6 }}>預測結果將提供以下戰術報告：</div>
                <div className="stack small mute2" style={{ gap: 5 }}>
                  <div>1. 雙方綜合勝率估算（支援選入兩隊戰隊風格與藍紅一鍵互換）</div>
                  <div>2. 四維陣容相性對比與 KPL 歷史實戰對位、隊內協同透明對照</div>
                  <div>3. 雙方弱勢位替換建議與一鍵套用重算（即時看勝率增量 pp）</div>
                </div>
              </div>
            </div>
          )}
          {res && (
            <>
              <div className="clash-meter" style={{ marginBottom: 12 }}>
                <div className="row-between">
                  <span className="stat-label">{blueTeam || "藍方"} vs {redTeam || "紅方"} · 綜合勝率預測</span>
                  <span className={`pill ${blueWr >= 0.5 ? "pill-blue" : "pill-red"}`}>
                    {Math.abs(wrDiffPp) < 1 ? "勢均力敵" : blueWr >= 0.5 ? "藍方佔優" : "紅方佔優"}
                  </span>
                </div>
                <div className="clash-meter-nums">
                  <div>
                    <div className="small" style={{ color: "var(--blue)", fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>
                      <span className="bp-dot-b" /> {blueTeam || "藍方"}
                    </div>
                    <div className="clash-meter-val" style={{ color: "var(--blue)" }}>{fmtPct(blueWr)}</div>
                  </div>
                  <span className="clash-meter-diff">
                    {wrDiffPp >= 0 ? "藍 +" : "紅 +"}{Math.abs(wrDiffPp).toFixed(1)}pp
                  </span>
                  <div style={{ textAlign: "right" }}>
                    <div className="small" style={{ color: "var(--red)", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 5 }}>
                      {redTeam || "紅方"} <span className="bp-dot-r" />
                    </div>
                    <div className="clash-meter-val" style={{ color: "var(--red)" }}>{fmtPct(redWr)}</div>
                  </div>
                </div>
                <div className="clash-meter-track">
                  <div className="b" style={{ width: `${Math.max(2, Math.min(98, blueWr * 100))}%` }} />
                  <div className="r" />
                </div>
              </div>

              {swapCompare && !busy && (
                <div
                  className="row-between small"
                  style={{
                    gap: 8,
                    marginBottom: 10,
                    padding: "8px 11px",
                    borderRadius: 8,
                    background: "color-mix(in srgb, var(--accent) 10%, var(--bg-soft))",
                    border: "1px solid color-mix(in srgb, var(--accent) 32%, var(--bd))",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                    <ArrowLeftRight size={13} strokeWidth={1.75} style={{ color: "var(--accent)", flex: "0 0 auto" }} />
                    <span>
                      選邊差對照：<b>{swapCompare.origBlueLabel}</b> 執藍 {fmtPct(swapCompare.origBlueWr)} → 執紅 {fmtPct(redWr)}
                    </span>
                    <span className="pill pill-accent">
                      執藍紅利 {(swapCompare.origBlueWr - redWr) >= 0 ? "+" : ""}
                      {((swapCompare.origBlueWr - redWr) * 100).toFixed(1)}pp
                    </span>
                  </span>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: "2px 7px", fontSize: 11.5 }}
                    onClick={swapSides}
                  >
                    換回
                  </button>
                </div>
              )}

              {res.pred?.primary?.sample_note && (
                <div
                  className="small"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 7,
                    marginBottom: 10,
                    padding: "8px 11px",
                    borderRadius: 8,
                    background: "color-mix(in srgb, var(--amber) 10%, var(--bg-soft))",
                    border: "1px solid color-mix(in srgb, var(--amber) 32%, var(--bd))",
                    color: "var(--tx-dim)",
                    lineHeight: 1.5,
                  }}
                >
                  <Info size={14} strokeWidth={1.75} style={{ color: "var(--amber)", flex: "0 0 auto", marginTop: 2 }} />
                  <span>{res.pred.primary.sample_note}</span>
                </div>
              )}

              {playerLayer && (
                <div
                  style={{
                    marginBottom: 10,
                    padding: "10px 12px",
                    borderRadius: 9,
                    background: "var(--bg-soft)",
                    border: "1px solid color-mix(in srgb, var(--accent) 34%, var(--bd-strong))",
                  }}
                >
                  <div className="row-between" style={{ gap: 6, marginBottom: 8 }}>
                    <div className="small" style={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Users size={14} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
                      首發選手實力與絕活影響
                    </div>
                    <span
                      className={`pill ${
                        playerLayer.total_delta_pp > 0.05
                          ? "pill-blue"
                          : playerLayer.total_delta_pp < -0.05
                          ? "pill-red"
                          : "pill-mute"
                      }`}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      淨影響：{playerLayer.total_delta_pp > 0.05 ? "藍 " : playerLayer.total_delta_pp < -0.05 ? "紅 " : ""}
                      {playerLayer.total_delta_pp < -0.05
                        ? `+${Math.abs(playerLayer.total_delta_pp).toFixed(1)}pp`
                        : fmtSignedPp(playerLayer.total_delta_pp)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(min(130px, 100%), 1fr))",
                      gap: 7,
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ padding: "6px 8px", borderRadius: 7, background: "var(--bg-card)", border: "1px solid var(--bd)", fontVariantNumeric: "tabular-nums" }}>
                      <div className="mute2" style={{ fontSize: 11 }}>首發均 Elo（藍 / 紅）</div>
                      <div className="small" style={{ fontWeight: 700, marginTop: 2 }}>
                        <span style={{ color: "var(--blue)" }}>{fmtNum(playerLayer.blue_elo, 1)}</span>
                        <span className="mute2"> / </span>
                        <span style={{ color: "var(--red)" }}>{fmtNum(playerLayer.red_elo, 1)}</span>
                      </div>
                    </div>
                    <div style={{ padding: "6px 8px", borderRadius: 7, background: "var(--bg-card)", border: "1px solid var(--bd)", fontVariantNumeric: "tabular-nums" }}>
                      <div className="mute2" style={{ fontSize: 11 }}>選手 Elo 影響</div>
                      <div className="small" style={{ fontWeight: 700, marginTop: 2, color: playerLayer.elo_delta_pp > 0.05 ? "var(--blue)" : playerLayer.elo_delta_pp < -0.05 ? "var(--red)" : "var(--tx-dim)" }}>
                        {fmtSignedPp(playerLayer.elo_delta_pp)}
                      </div>
                    </div>
                    <div style={{ padding: "6px 8px", borderRadius: 7, background: "var(--bg-card)", border: "1px solid var(--bd)", fontVariantNumeric: "tabular-nums" }}>
                      <div className="mute2" style={{ fontSize: 11 }}>絕活熟練度影響</div>
                      <div className="small" style={{ fontWeight: 700, marginTop: 2, color: playerLayer.mastery_delta_pp > 0.05 ? "var(--blue)" : playerLayer.mastery_delta_pp < -0.05 ? "var(--red)" : "var(--tx-dim)" }}>
                        {fmtSignedPp(playerLayer.mastery_delta_pp)}
                      </div>
                    </div>
                  </div>

                  {((playerLayer.blue_highlights?.length || 0) > 0 || (playerLayer.red_highlights?.length || 0) > 0) ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(210px, 100%), 1fr))",
                        gap: 7,
                        marginBottom: playerLayer.note ? 7 : 0,
                      }}
                    >
                      {[
                        { key: "b", label: "藍方絕活亮點", color: "var(--blue)", list: playerLayer.blue_highlights || [] },
                        { key: "r", label: "紅方絕活亮點", color: "var(--red)", list: playerLayer.red_highlights || [] },
                      ].map(sec => (
                        <div key={sec.key} style={{ padding: "6px 8px", borderRadius: 7, background: "var(--bg-card)", border: "1px solid var(--bd)", minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: sec.color, marginBottom: 4 }}>{sec.label}</div>
                          {sec.list.length === 0 ? (
                            <div className="mute2" style={{ fontSize: 11.5 }}>本局暫無觸發高場次絕活</div>
                          ) : (
                            <div className="stack" style={{ gap: 4 }}>
                              {sec.list.map((hl, idx) => (
                                <div key={`${hl.player}-${hl.hero}-${idx}`} className="row-between" style={{ gap: 5, fontSize: 11.5, fontVariantNumeric: "tabular-nums" }}>
                                  <span className="hero-inline" style={{ minWidth: 0 }}>
                                    <HeroIcon name={hl.hero} size={16} />
                                    <b>{hl.player}</b>
                                    <span className="muted">{hl.hero}</span>
                                  </span>
                                  <span className="nowrap mute2">
                                    {hl.n}場 · <b style={{ color: hl.rate >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(hl.rate)}</b>
                                    {Math.abs(hl.delta_pp || 0) >= 0.05 && (
                                      <span style={{ marginLeft: 4, color: hl.delta_pp > 0 ? "var(--green)" : "var(--red)" }}>
                                        ({fmtSignedPp(hl.delta_pp)})
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="small mute2" style={{ marginBottom: playerLayer.note ? 6 : 0 }}>
                      本局已鎖英雄尚未命中雙方首發的高場次絕活紀錄，僅反映首發整體實力基準。
                    </div>
                  )}

                  {playerLayer.note && (
                    <div className="small muted" style={{ lineHeight: 1.5, paddingLeft: 8, borderLeft: "2px solid var(--accent)" }}>
                      {playerLayer.note}
                    </div>
                  )}
                </div>
              )}

              {res.pred?.primary?.insights?.length > 0 && (
                <div className="stack" style={{ marginBottom: 10 }}>
                  {res.pred.primary.insights.map((ins: any, i: number) => (
                    <div key={i} className="row-between small" style={{ padding: "7px 10px", background: "var(--bg-soft)", borderRadius: 8 }}>
                      <span><b>{ins.dimension}</b>：{ins.summary}</span>
                      <span className={`pill ${ins.edge.startsWith("blue") ? "pill-blue" : ins.edge.startsWith("red") ? "pill-red" : "pill-mute"}`}>
                        {ins.edge.startsWith("blue") ? "藍佔優" : ins.edge.startsWith("red") ? "紅佔優" : "均勢"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="stack">
                {(res.summary || []).map((s: string, i: number) => (
                  <div key={i} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--accent)" }}>{s}</div>
                ))}
              </div>

              {(blueSwaps.length > 0 || redSwaps.length > 0) && (
                <>
                  <div className="divider" />
                  <div className="stack" style={{ gap: 14 }}>
                    {[
                      {
                        key: "blue",
                        side: "B" as const,
                        title: "藍方陣容微調建議",
                        color: "var(--blue)",
                        dotClass: "bp-dot-b",
                        wrLabel: "新藍方勝率",
                        rows: blueSwaps,
                        getWr: (s: any) => s.projected_blue ?? s.projected_winrate,
                      },
                      {
                        key: "red",
                        side: "R" as const,
                        title: "紅方陣容微調建議",
                        color: "var(--red)",
                        dotClass: "bp-dot-r",
                        wrLabel: "新紅方勝率",
                        rows: redSwaps,
                        getWr: (s: any) => s.projected_red ?? s.projected_winrate,
                      },
                    ].filter(sec => sec.rows.length > 0).map(sec => (
                      <div key={sec.key} style={{ minWidth: 0 }}>
                        <h3 style={{ color: sec.color, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                          <span className={sec.dotClass} />
                          {sec.title}
                        </h3>
                        <div className="table-wrap">
                          <table>
                            <thead>
                              <tr>
                                <th>換出</th>
                                <th>換入</th>
                                <th className="num">梯隊</th>
                                <th className="num">{sec.wrLabel}</th>
                                <th className="num">增幅</th>
                                <th className="num">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sec.rows.map((s: any, i: number) => (
                                <tr key={i}>
                                  <td>
                                    <span className="hero-inline">
                                      <HeroIcon name={s.out} size={20} />
                                      <span>{s.out}</span>
                                      <span className="mute2 small">({fmtNum(s.out_strength, 0)})</span>
                                    </span>
                                  </td>
                                  <td>
                                    <span className="hero-inline">
                                      <HeroIcon name={s.in} size={20} />
                                      <b>{s.in}</b>
                                      <span className="mute2 small">({fmtNum(s.in_strength, 0)})</span>
                                    </span>
                                  </td>
                                  <td className="num small">{fmtNum(s.in_strength, 0)}</td>
                                  <td className="num small">{fmtPct(sec.getWr(s))}</td>
                                  <td className="num small" style={{ color: (s.delta ?? 0) > 0 ? "var(--green)" : "var(--red)", fontWeight: 650 }}>
                                    {(s.delta ?? 0) > 0 ? "+" : ""}{((s.delta ?? 0) * 100).toFixed(1)}pp
                                  </td>
                                  <td className="num">
                                    <button
                                      className="btn btn-sm"
                                      style={{ padding: "3px 8px", fontSize: 11.5 }}
                                      disabled={busy}
                                      onClick={() => applySwap(sec.side, s.out, s.in)}
                                      title={`將 ${s.out} 替換為 ${s.in} 並立即重算`}
                                    >
                                      <RefreshCw size={11} strokeWidth={2} /> 套用
                                    </button>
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

              <div className="divider" />
              <div className="stack" style={{ gap: 12 }}>
                <div>
                  <div className="row-between" style={{ marginBottom: 6, gap: 6 }}>
                    <h3 style={{ marginBottom: 0, display: "flex", alignItems: "center", gap: 6 }}>
                      <Swords size={14} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
                      實戰歷史對位明細
                    </h3>
                    <span className="small mute2">KPL 實戰交手 n ≥ 5 · 含 95% Wilson 區間</span>
                  </div>
                  {matchups.length === 0 ? (
                    <div className="small mute2" style={{ padding: "10px 12px", borderRadius: 8, background: "var(--bg-soft)", border: "1px solid var(--bd)" }}>
                      當前雙方英雄尚無 ≥ 5 場的 KPL 實戰直接交手樣本。
                    </div>
                  ) : (
                    <div className="stack" style={{ gap: 7 }}>
                      {matchups.map((m: any, idx: number) => {
                        const br = typeof m.blue_rate === "number" ? m.blue_rate : 0.5;
                        const rateColor = br > 0.5 ? "var(--blue)" : br < 0.5 ? "var(--red)" : "var(--tx-dim)";
                        return (
                          <div
                            key={`${m.blue_hero}-${m.red_hero}-${idx}`}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 8,
                              background: "var(--bg-soft)",
                              border: "1px solid var(--bd)",
                              minWidth: 0,
                            }}
                          >
                            <div className="row-between" style={{ gap: 6, marginBottom: 5 }}>
                              <div className="row" style={{ gap: 6, minWidth: 0 }}>
                                <span className="hero-inline small" style={{ fontWeight: 700, color: "var(--blue)" }}>
                                  <HeroIcon name={m.blue_hero} size={18} />
                                  {m.blue_hero}
                                </span>
                                <span className="mute2 small">vs</span>
                                <span className="hero-inline small" style={{ fontWeight: 700, color: "var(--red)" }}>
                                  <HeroIcon name={m.red_hero} size={18} />
                                  {m.red_hero}
                                </span>
                                <span className={`pill ${m.same_lane ? "pill-accent" : "pill-mute"}`} style={{ fontSize: 10.5, padding: "1px 6px" }}>
                                  {m.same_lane ? "同路" : "全局"}
                                </span>
                              </div>
                              <div className="row small" style={{ gap: 6, fontVariantNumeric: "tabular-nums" }}>
                                <b style={{ color: rateColor }}>藍 {fmtPct(br)}</b>
                                <span className="mute2">
                                  {m.blue_wins}勝/{m.n}場 · CI {fmtPct(m.ci_low)}~{fmtPct(m.ci_high)}
                                </span>
                              </div>
                            </div>
                            <div className="winrate-bar" style={{ height: 4 }}>
                              <div className="b" style={{ width: `${Math.max(2, Math.min(98, br * 100))}%` }} />
                              <div className="r" style={{ flex: 1 }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid g2" style={{ gap: 10 }}>
                  {[
                    { key: "blue-syn", title: "藍方隊內歷史協同", color: "var(--blue)", dotClass: "bp-dot-b", rows: blueSynergy },
                    { key: "red-syn", title: "紅方隊內歷史協同", color: "var(--red)", dotClass: "bp-dot-r", rows: redSynergy },
                  ].map(sec => (
                    <div
                      key={sec.key}
                      style={{
                        padding: "10px 11px",
                        borderRadius: 8,
                        background: "var(--bg-soft)",
                        border: "1px solid var(--bd)",
                        minWidth: 0,
                      }}
                    >
                      <div className="small" style={{ fontWeight: 700, color: sec.color, display: "flex", alignItems: "center", gap: 6, marginBottom: 7 }}>
                        <Users size={13} strokeWidth={1.75} />
                        {sec.title}
                      </div>
                      {sec.rows.length === 0 ? (
                        <div className="small mute2">暫無 ≥ 2 場同隊歷史樣本</div>
                      ) : (
                        <div className="stack" style={{ gap: 6 }}>
                          {sec.rows.map((s: any, i: number) => (
                            <div key={`${s.a}-${s.b}-${i}`} className="row-between small" style={{ gap: 6 }}>
                              <span className="row" style={{ gap: 4, minWidth: 0 }}>
                                <span className="hero-inline">
                                  <HeroIcon name={s.a} size={17} />
                                  <span>{s.a}</span>
                                </span>
                                <span className="mute2">+</span>
                                <span className="hero-inline">
                                  <HeroIcon name={s.b} size={17} />
                                  <span>{s.b}</span>
                                </span>
                              </span>
                              <span className="nowrap" style={{ fontVariantNumeric: "tabular-nums" }}>
                                <b style={{ color: (s.rate ?? 0.5) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(s.rate)}</b>
                                <span className="mute2">
                                  {" "}({s.n}場
                                  {typeof s.ci_low === "number" && typeof s.ci_high === "number"
                                    ? ` · ${fmtPct(s.ci_low)}~${fmtPct(s.ci_high)}`
                                    : ""}
                                  )
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
