import React, { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft, ChevronLeft, ChevronRight, FlaskConical, Gamepad2,
  Pause, Play, Scale, Search, SkipForward,
} from "lucide-react";
import { get, fmtPct, fmtNum } from "../api";
import KplDraftBoard from "../components/KplDraftBoard";

const STD_SEQ = [
  { hand: 1, side: "B", action: "ban" }, { hand: 2, side: "R", action: "ban" },
  { hand: 3, side: "B", action: "ban" }, { hand: 4, side: "R", action: "ban" },
  { hand: 5, side: "B", action: "pick" }, { hand: 6, side: "R", action: "pick" },
  { hand: 7, side: "R", action: "pick" }, { hand: 8, side: "B", action: "pick" },
  { hand: 9, side: "B", action: "pick" }, { hand: 10, side: "R", action: "pick" },
  { hand: 11, side: "R", action: "ban" }, { hand: 12, side: "B", action: "ban" },
  { hand: 13, side: "R", action: "ban" }, { hand: 14, side: "B", action: "ban" },
  { hand: 15, side: "R", action: "ban" }, { hand: 16, side: "B", action: "ban" },
  { hand: 17, side: "R", action: "pick" }, { hand: 18, side: "B", action: "pick" },
  { hand: 19, side: "B", action: "pick" }, { hand: 20, side: "R", action: "pick" },
];

export default function GameDetail() {
  const { id } = useParams();
  const [g, setG] = useState<any>(null);
  const [meta, setMeta] = useState<any>(null);
  const [err, setErr] = useState("");
  const [step, setStep] = useState(20);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);

  useEffect(() => {
    if (!id) return;
    const ac = new AbortController();
    setG(null);
    setErr("");
    setStep(20);
    setPlaying(false);
    setSpeed(1);
    get(`/api/games/${encodeURIComponent(id)}`, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setG(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, [id]);

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setMeta(d); }).catch(() => {});
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (step >= 20) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(s => s + 1), speed === 2 ? 350 : 700);
    return () => clearTimeout(t);
  }, [playing, step, speed]);

  useEffect(() => {
    if (!g?.has_order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPlaying(false);
        setStep(s => Math.max(1, s - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPlaying(false);
        setStep(s => Math.min(20, s + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [g?.has_order]);

  const events = g?.events || [];
  const visible = g?.has_order ? events.filter((e: any) => (e.hand ?? 0) <= step) : events;
  const pred = g?.kpl_prediction;

  const lineupPredictTo = useMemo(() => {
    const picks = g?.picks || [];
    const bluePicks = picks.filter((p: any) => p.side === "B").map((p: any) => p.hero).filter(Boolean).slice(0, 5);
    const redPicks = picks.filter((p: any) => p.side === "R").map((p: any) => p.hero).filter(Boolean).slice(0, 5);
    if (!bluePicks.length || !redPicks.length) return "";
    return `/lineup-predict?blue=${encodeURIComponent(bluePicks.join(","))}&red=${encodeURIComponent(redPicks.join(","))}`;
  }, [g?.picks]);

  const replayState = useMemo(() => {
    if (!g) return null;
    return {
      battle_id: `replay-${g.id}`,
      blue_team: g.blue_team,
      red_team: g.red_team,
      events: visible,
      finished: !g.has_order || step >= 20,
      current_step: g.has_order && step < 20 ? STD_SEQ[step] : null,
      sequence: g.has_order ? STD_SEQ : [],
      live_winrate: step >= 20 ? pred : null,
      is_peak_duel: false,
    };
  }, [g, visible, step, pred]);

  if (err) return <div className="error-box">{err}</div>;
  if (!g) return <div className="loading"><span className="spinner" /></div>;

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ marginBottom: 2 }}>
            <Link to={`/teams/${encodeURIComponent(g.blue_team)}`} className="pill pill-blue" style={{ textDecoration: "none" }}>
              {g.blue_team}
            </Link>
            <span className="mute2" style={{ margin: "0 10px" }}>vs</span>
            <Link to={`/teams/${encodeURIComponent(g.red_team)}`} className="pill pill-red" style={{ textDecoration: "none" }}>
              {g.red_team}
            </Link>
          </h1>
          <div className="muted small">
            {g.date} · {g.stage || "—"} · {g.season_name || g.season_id} · 第 {g.idx + 1} 局 ·
            勝方 <b style={{ color: g.winner_side === "B" ? "var(--blue)" : "var(--red)" }}>{g.winner_team}</b>
            {g.is_mirror && <span className="pill pill-amber" style={{ marginLeft: 8 }}>鏡像對局</span>}
            {!g.has_order && <span className="pill pill-mute" style={{ marginLeft: 8 }}>無 BP 時序</span>}
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {lineupPredictTo && (
            <Link to={lineupPredictTo} className="btn btn-sm btn-primary">
              <Scale size={13} strokeWidth={1.75} /> 送入陣容勝率預測
            </Link>
          )}
          <Link
            to={g.has_order ? `/draft?replay=${encodeURIComponent(g.id)}` : "/draft"}
            className="btn btn-sm"
          >
            <FlaskConical size={13} strokeWidth={1.75} /> {g.has_order ? "進入 BP 沙盤推演" : "BP 沙盤推演"}
          </Link>
          <Link
            to={g.has_order ? `/battle?replay=${encodeURIComponent(g.id)}` : "/battle"}
            className="btn btn-sm"
          >
            <Gamepad2 size={13} strokeWidth={1.75} /> {g.has_order ? "AI 重演對戰" : "對戰此隊伍"}
          </Link>
          <Link to={`/advisor?review=${encodeURIComponent(g.id)}`} className="btn btn-sm">
            <Search size={13} strokeWidth={1.75} /> AI 復盤此局
          </Link>
          <Link to="/matches" className="btn btn-sm">
            <ArrowLeft size={13} strokeWidth={1.75} /> 回賽程
          </Link>
        </div>
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="stat-label">賽前 Elo</div>
          <div className="stat-value" style={{ fontSize: 20 }}>
            {g.elo ? <>{fmtNum(g.elo.blue_pre, 0)} : {fmtNum(g.elo.red_pre, 0)}</> : "—"}
          </div>
          <div className="stat-sub">模型預期藍方 {g.elo ? fmtPct(g.elo.expected_blue) : "—"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">真實 KPL 模型預測</div>
          <div className="stat-value" style={{ fontSize: 20 }}>
            {pred ? fmtPct(pred.blue_winrate) : "—"}
          </div>
          <div className="stat-sub">
            {pred ? `藍方勝率 · ${pred.mode === "team" ? "含戰隊" : "純 BP"}` : "—"}
          </div>
        </div>
      </div>

      {replayState && (
        <KplDraftBoard
          state={replayState}
          heroesMeta={meta?.heroes || []}
          mode="replay"
          replaySlot={
            g.has_order ? (
              <div className="bp-replay-bar">
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      if (playing) setPlaying(false);
                      else { if (step >= 20) setStep(1); setPlaying(true); }
                    }}
                  >
                    {playing ? <><Pause size={13} strokeWidth={1.75} /> 暫停</> : <><Play size={13} strokeWidth={1.75} /> {step >= 20 ? "重播 BP" : "播放 BP"}</>}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={step <= 1}
                    onClick={() => { setPlaying(false); setStep(s => Math.max(1, s - 1)); }}
                    aria-label="上一手"
                    title="上一手 (←)"
                  >
                    <ChevronLeft size={13} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={step >= 20}
                    onClick={() => { setPlaying(false); setStep(s => Math.min(20, s + 1)); }}
                    aria-label="下一手"
                    title="下一手 (→)"
                  >
                    <ChevronRight size={13} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${speed === 2 ? "btn-primary" : ""}`}
                    aria-pressed={speed === 2}
                    aria-label={`回放倍速 ${speed}×，點擊切換`}
                    title="切換播放倍速（1× / 2×）"
                    onClick={() => setSpeed(s => (s === 1 ? 2 : 1))}
                    style={{ fontVariantNumeric: "tabular-nums", minWidth: 42 }}
                  >
                    {speed}×
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => { setPlaying(false); setStep(20); }}>
                    <SkipForward size={13} strokeWidth={1.75} /> 全部
                  </button>
                </div>
                <div className="row" style={{ gap: 8, flex: "1 1 200px", justifyContent: "flex-end", minWidth: 0 }}>
                  <input
                    type="range"
                    className="bp-replay-range"
                    min={1}
                    max={20}
                    value={step}
                    aria-label="BP 手數拉桿"
                    onChange={e => { setPlaying(false); setStep(+e.target.value); }}
                  />
                  <span className="mono small" style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    第 <b>{step}</b>/20 手
                  </span>
                  <span className="small mute2 hide-sm" style={{ whiteSpace: "nowrap" }}>←/→ 切換</span>
                </div>
              </div>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
