import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "../api";

export default function Matches() {
  const [data, setData] = useState<any>(null);
  const [meta, setMeta] = useState<any>(null);
  const [season, setSeason] = useState("");
  const [stage, setStage] = useState("");
  const [team, setTeam] = useState("");
  const [hero, setHero] = useState("");
  const [offset, setOffset] = useState(0);
  const [err, setErr] = useState("");
  const LIMIT = 30;

  useEffect(() => { get("/api/meta").then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    setData(null);
    const p = new URLSearchParams();
    if (season) p.set("season", season);
    if (stage) p.set("stage", stage);
    if (team) p.set("team", team);
    if (hero) p.set("hero", hero);
    p.set("limit", String(LIMIT));
    p.set("offset", String(offset));
    get(`/api/matches?${p}`).then(setData).catch(e => setErr(e.message));
  }, [season, stage, team, hero, offset]);

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>賽程與對局</h1>
          <div className="muted small">
            {data ? `共 ${data.total} 個 BO 系列` : "載入中"}
          </div>
        </div>
        <div className="row">
          <select value={season} onChange={e => { setSeason(e.target.value); setOffset(0); }}>
            <option value="">全部賽季</option>
            {meta?.seasons?.map((s: any) => <option key={s.season_id} value={s.season_id}>{s.season_name || s.season_id}</option>)}
          </select>
          <select value={stage} onChange={e => { setStage(e.target.value); setOffset(0); }}>
            <option value="">全部階段</option>
            {meta?.stages?.map((s: any) => <option key={s.stage} value={s.stage}>{s.stage}</option>)}
          </select>
          <select value={team} onChange={e => { setTeam(e.target.value); setOffset(0); }}>
            <option value="">全部戰隊</option>
            {meta?.teams?.map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={hero} onChange={e => { setHero(e.target.value); setOffset(0); }}>
            <option value="">出場英雄（不限）</option>
            {meta?.heroes?.map((h: any) => <option key={h.hero_id} value={h.hero_name}>{h.hero_name}</option>)}
          </select>
        </div>
      </div>

      {err && <div className="error-box">{err}</div>}
      {!data && <div className="loading"><span className="spinner" /></div>}

      {data && (
        <>
          <div className="stack">
            {data.matches.map((m: any) => (
              <div className="card card-tight" key={m.match_id}>
                <div className="row-between">
                  <div className="row" style={{ gap: 14 }}>
                    <span className="mono small mute2">{m.date}</span>
                    <span className="small mute2">{m.stage || "—"}</span>
                    <span className="pill pill-mute small">{m.season_name || m.season_id}</span>
                  </div>
                  <span className="small mute2">共 {m.games} 局</span>
                </div>
                <div className="row" style={{ gap: 14, marginTop: 8 }}>
                  <div style={{ flex: "1 1 200px", textAlign: "right" }}>
                    <Link to={`/teams/${encodeURIComponent(m.team1)}`}
                          style={{ fontWeight: m.winner === m.team1 ? 700 : 400,
                                   color: m.winner === m.team1 ? "var(--green)" : "inherit" }}>
                      {m.team1}
                    </Link>
                  </div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 700, minWidth: 70, textAlign: "center" }}>
                    <span style={{ color: "var(--blue)" }}>{m.team1_wins}</span>
                    <span className="mute2"> : </span>
                    <span style={{ color: "var(--red)" }}>{m.team2_wins}</span>
                  </div>
                  <div style={{ flex: "1 1 200px" }}>
                    <Link to={`/teams/${encodeURIComponent(m.team2)}`}
                          style={{ fontWeight: m.winner === m.team2 ? 700 : 400,
                                   color: m.winner === m.team2 ? "var(--green)" : "inherit" }}>
                      {m.team2}
                    </Link>
                  </div>
                </div>
                <div className="row" style={{ gap: 6, marginTop: 10 }}>
                  {m.battle_ids.map((bid: string, i: number) => (
                    <Link key={bid} to={`/matches/${bid}`} className="chip sm">第 {i + 1} 局</Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {data.matches.length === 0 && <div className="empty">沒有符合條件的對局</div>}
          <div className="row" style={{ justifyContent: "center", marginTop: 8 }}>
            <button className="btn btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>上一頁</button>
            <span className="small mute2">
              {offset + 1} – {Math.min(offset + LIMIT, data.total)} / {data.total}
            </span>
            <button className="btn btn-sm" disabled={offset + LIMIT >= data.total}
                    onClick={() => setOffset(offset + LIMIT)}>下一頁</button>
          </div>
        </>
      )}
    </div>
  );
}
