import React, { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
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

  useEffect(() => {
    setG(null);
    get(`/api/games/${encodeURIComponent(id!)}`).then(setG).catch(e => setErr(e.message));
  }, [id]);

  useEffect(() => {
    get("/api/meta").then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (step >= 20) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(s => s + 1), 700);
    return () => clearTimeout(t);
  }, [playing, step]);

  const events = g?.events || [];
  const visible = g?.has_order ? events.filter((e: any) => (e.hand ?? 0) <= step) : events;
  const pred = g?.kpl_prediction;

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
        <div>
          <h1 style={{ marginBottom: 2 }}>
            <span className="pill pill-blue">{g.blue_team}</span>
            <span className="mute2" style={{ margin: "0 10px" }}>vs</span>
            <span className="pill pill-red">{g.red_team}</span>
          </h1>
          <div className="muted small">
            {g.date} · {g.stage || "—"} · {g.season_name || g.season_id} · 第 {g.idx + 1} 局 ·
            勝方 <b style={{ color: g.winner_side === "B" ? "var(--blue)" : "var(--red)" }}>{g.winner_team}</b>
            {g.is_mirror && <span className="pill pill-amber" style={{ marginLeft: 8 }}>鏡像對局</span>}
            {!g.has_order && <span className="pill pill-mute" style={{ marginLeft: 8 }}>無 BP 時序</span>}
          </div>
        </div>
        <div className="row">
          <Link to={`/advisor?review=${encodeURIComponent(g.id)}`} className="btn btn-sm">🔍 AI 復盤此局</Link>
          {g.has_order && (
            <>
              <Link to={`/draft?replay=${encodeURIComponent(g.id)}`} className="btn btn-sm">🧪 沙盤分支推演</Link>
              <Link to={`/battle?replay=${encodeURIComponent(g.id)}`} className="btn btn-sm">🎮 AI 重演接管</Link>
            </>
          )}
          <Link to="/matches" className="btn btn-sm">← 回賽程</Link>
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
              <div className="row-between" style={{ padding: "8px 10px", background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--bd)" }}>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-sm btn-primary" onClick={() => { setStep(1); setPlaying(true); }}>▶ 播放 BP</button>
                  <button className="btn btn-sm" onClick={() => { setPlaying(false); setStep(20); }}>⏭ 全部顯示</button>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <input type="range" min={1} max={20} value={step} style={{ width: 170 }}
                         onChange={e => { setPlaying(false); setStep(+e.target.value); }} />
                  <span className="mono small">第 {step}/20 手</span>
                </div>
              </div>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
