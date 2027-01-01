import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get, getCached } from "../api";
import { TeamBadge } from "../components/TeamBadge";
import { SeasonMultiSelect } from "../components/SeasonMultiSelect";

export default function Matches() {
  const LIMIT = 30;
  const [data, setData] = useState<any>(() => getCached(`/api/matches?limit=${LIMIT}&offset=0`));
  const [meta, setMeta] = useState<any>(() => getCached("/api/meta"));
  const [season, setSeason] = useState("");
  const [stage, setStage] = useState("");
  const [team, setTeam] = useState("");
  const [hero, setHero] = useState("");
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setMeta(d); }).catch(() => {});
    return () => ac.abort();
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    const p = new URLSearchParams();
    if (season) p.set("season", season);
    if (stage) p.set("stage", stage);
    if (team) p.set("team", team);
    if (hero) p.set("hero", hero);
    p.set("limit", String(LIMIT));
    p.set("offset", String(offset));
    const url = `/api/matches?${p}`;
    const cached = getCached(url);
    if (cached) setData(cached);
    setErr("");
    setBusy(!cached);
    get(url, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setData(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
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
          <SeasonMultiSelect seasons={meta?.seasons || []} value={season} onChange={v => { setSeason(v); setOffset(0); }} />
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
        <div aria-busy={busy} style={{ opacity: busy ? 0.65 : 1, transition: "opacity .16s ease" }}>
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
                <div className="row match-score-row" style={{ gap: 14, marginTop: 10, flexWrap: "nowrap" }}>
                  <div className="match-team-side row" style={{ flex: "1 1 200px", justifyContent: "flex-end", gap: 8, flexWrap: "nowrap", minWidth: 0 }}>
                    <Link to={`/teams/${encodeURIComponent(m.team1)}`}
                          style={{ fontWeight: m.winner === m.team1 ? 700 : 500,
                                   color: m.winner === m.team1 ? "var(--tx)" : "var(--tx-dim)",
                                   textAlign: "right" }}>
                      {m.team1}
                    </Link>
                    <TeamBadge team={m.team1} side="B" size={30} />
                  </div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 750, minWidth: 68, textAlign: "center", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ color: m.winner === m.team1 ? "var(--blue)" : "var(--tx-mute)" }}>{m.team1_wins}</span>
                    <span className="mute2"> : </span>
                    <span style={{ color: m.winner === m.team2 ? "var(--red)" : "var(--tx-mute)" }}>{m.team2_wins}</span>
                  </div>
                  <div className="match-team-side row" style={{ flex: "1 1 200px", justifyContent: "flex-start", gap: 8, flexWrap: "nowrap", minWidth: 0 }}>
                    <TeamBadge team={m.team2} side="R" size={30} />
                    <Link to={`/teams/${encodeURIComponent(m.team2)}`}
                          style={{ fontWeight: m.winner === m.team2 ? 700 : 500,
                                   color: m.winner === m.team2 ? "var(--tx)" : "var(--tx-dim)" }}>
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
        </div>
      )}
    </div>
  );
}
