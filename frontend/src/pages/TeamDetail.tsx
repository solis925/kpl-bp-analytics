import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { get, post, fmtPct, fmtNum } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { getFavTeams, toggleFavTeam } from "../favorites";
import { HeroIcon } from "../HeroIcon";

export default function TeamDetail() {
  const { name } = useParams();
  const [d, setD] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [h2hTeam, setH2hTeam] = useState("");
  const [h2h, setH2h] = useState<any>(null);
  const [teams, setTeams] = useState<any[]>([]);
  const [fav, setFav] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setD(null); setH2h(null); setH2hTeam("");
    setFav(getFavTeams().includes(name || ""));
    get(`/api/teams/${encodeURIComponent(name!)}`).then(setD).catch(e => setErr(e.message));
    get(`/api/predict/team-profile/${encodeURIComponent(name!)}`).then(setProfile).catch(() => setProfile(null));
    get("/api/teams").then(r => setTeams(r.rows)).catch(() => {});
  }, [name]);

  const loadH2h = async (other: string) => {
    if (!other) return;
    setH2hTeam(other);
    setH2h(await get(`/api/h2h?a=${encodeURIComponent(name!)}&b=${encodeURIComponent(other)}`));
  };

  if (err) return <div className="error-box">{err}</div>;
  if (!d) return <div className="loading"><span className="spinner" /></div>;

  const elo = d.elo_history || [];
  const eloOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 8, right: 16, top: 20, bottom: 8, containLabel: true },
    xAxis: { type: "category", data: elo.map((e: any) => e.date), ...darkAxis,
             axisLabel: { color: "#93a1b5", fontSize: 10, interval: Math.max(0, Math.floor(elo.length / 8)) } },
    yAxis: { type: "value", scale: true, ...darkAxis },
    series: [{
      type: "line", data: elo.map((e: any) => e.elo), smooth: true, showSymbol: false,
      lineStyle: { color: "#4f9dff", width: 2 },
      areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [{ offset: 0, color: "rgba(79,157,255,.35)" }, { offset: 1, color: "rgba(79,157,255,0)" }] } },
    }],
  };

  const heroOption = {
    tooltip: { ...tooltipStyle, trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { left: 8, right: 30, top: 10, bottom: 8, containLabel: true },
    xAxis: { type: "value", ...darkAxis },
    yAxis: { type: "category", data: (d.heroes_used || []).slice(0, 15).map((h: any) => h.hero).reverse(), ...darkAxis },
    series: [{
      type: "bar", data: (d.heroes_used || []).slice(0, 15).map((h: any) => h.n).reverse(),
      barWidth: "60%", itemStyle: { color: "#7c5cff" },
      label: { show: true, position: "right", color: "#93a1b5", fontSize: 11 },
    }],
  };

  const LANES = [
    { key: "对抗路", label: "對抗路" },
    { key: "打野", label: "打野" },
    { key: "中路", label: "中路" },
    { key: "发育路", label: "發育路" },
    { key: "游走", label: "遊走" },
  ];
  const laneMap: Record<string, any> = {};
  (d.style?.lane_heroes || []).forEach((x: any) => { laneMap[x.lane] = x; });
  const hasLaneRadar = Object.keys(laneMap).length > 0;
  const maxHeroPool = Math.max(10, ...LANES.map(l => laneMap[l.key]?.heroes || 0));
  const laneOption = {
    tooltip: {
      ...tooltipStyle,
      formatter: () => LANES.map(l => {
        const it = laneMap[l.key];
        const wr = it?.winrate != null ? `${(it.winrate * 100).toFixed(1)}%` : "—";
        return `${l.label}：勝率 ${wr} · 使用 ${it?.heroes || 0} 位英雄`;
      }).join("<br/>"),
    },
    legend: { textStyle: { color: "#93a1b5" }, bottom: 0, itemHeight: 8, itemWidth: 12 },
    radar: {
      indicator: LANES.map(l => ({ name: l.label, max: 100 })),
      axisName: { color: "#93a1b5", fontSize: 11 },
      splitLine: { lineStyle: { color: "rgba(42,51,66,.8)" } },
      splitArea: { areaStyle: { color: ["transparent"] } },
      axisLine: { lineStyle: { color: "rgba(42,51,66,.8)" } },
    },
    series: [{
      type: "radar",
      data: [
        {
          value: LANES.map(l => Math.round((laneMap[l.key]?.winrate ?? 0) * 100)),
          name: "分路勝率 (%)",
          areaStyle: { color: "rgba(79,157,255,.28)" },
          lineStyle: { color: "#4f9dff", width: 2 },
          itemStyle: { color: "#4f9dff" },
        },
        {
          value: LANES.map(l => Math.round(((laneMap[l.key]?.heroes ?? 0) / maxHeroPool) * 100)),
          name: "英雄池深度 (歸一化)",
          areaStyle: { color: "rgba(46,204,143,.16)" },
          lineStyle: { color: "#2ecc8f", width: 2, type: "dashed" },
          itemStyle: { color: "#2ecc8f" },
        },
      ],
    }],
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>{d.team}</h1>
          <div className="muted small">
            {d.games} 局 · {d.wins}勝{d.losses}負 · 勝率 {fmtPct(d.winrate.rate)} ·
            Elo <b style={{ color: "var(--accent)" }}>{fmtNum(d.elo, 1)}</b>（第 {d.elo_rank} 名）
            {d.form && ` · 近 ${d.form.n} 局 ${d.form.wins} 勝`}
          </div>
        </div>
        <div className="row">
          <button className={`btn btn-sm ${fav ? "btn-primary" : ""}`}
                  onClick={() => setFav(toggleFavTeam(d.team))}>
            {fav ? "⭐ 已收藏" : "☆ 收藏戰隊"}
          </button>
          <Link to="/side-predict" className="btn btn-sm">🔄 敗方選邊</Link>
          <Link to="/teams" className="btn btn-sm">← 回戰隊榜</Link>
        </div>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="stat-label">總勝率</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{fmtPct(d.winrate.rate)}</div>
          <div className="stat-sub">95% CI {fmtPct(d.winrate.ci_low)}–{fmtPct(d.winrate.ci_high)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">英雄池多樣性</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{fmtPct(d.pick_diversity)}</div>
          <div className="stat-sub">歸一化熵，1 = 完全平均</div>
        </div>
        <div className="stat">
          <div className="stat-label">藍 / 紅方勝率</div>
          <div className="stat-value" style={{ fontSize: 22 }}>{fmtPct(d.blue.winrate.rate)}</div>
          <div className="stat-sub">紅方 {fmtPct(d.red.winrate.rate)}</div>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Elo 走勢</h2>
          <Chart option={eloOption} height={260} />
        </div>
        <div className="card">
          <h2>常用英雄 Top 15</h2>
          <Chart option={heroOption} height={300} />
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>分路風格雷達</h2>
          {hasLaneRadar ? <Chart option={laneOption} height={280} /> : <div className="empty">暫無分路資料</div>}
        </div>
        <div className="card">
          <h2>BP 習慣</h2>
          <h3 style={{ marginTop: 8 }}>常 Ban（我方主動 ban）</h3>
          <div className="row" style={{ gap: 6, marginBottom: 12 }}>
            {(d.bans_by || []).slice(0, 12).map((b: any) => (
              <span key={b.hero} className="chip ban" style={{ gap: 5 }}>
                <HeroIcon id={b.hero_id} name={b.hero} size={20} ban />{b.hero} ×{b.n}
              </span>
            ))}
          </div>
          <h3>被 Ban（對手針對）</h3>
          <div className="row" style={{ gap: 6, marginBottom: 12 }}>
            {(d.banned_against || []).slice(0, 12).map((b: any) => (
              <span key={b.hero} className="chip" style={{ gap: 5 }}>
                <HeroIcon id={b.hero_id} name={b.hero} size={20} />{b.hero} ×{b.n}
              </span>
            ))}
          </div>
          <h3>首 Ban 偏好</h3>
          <div className="row" style={{ gap: 6 }}>
            {(d.first_bans || []).map((b: any) => (
              <span key={b.hero} className="chip ban" style={{ gap: 5 }}>
                <HeroIcon id={b.hero_id} name={b.hero} size={20} ban />{b.hero} ×{b.n}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h2>交手紀錄 H2H</h2>
        <div className="row" style={{ marginBottom: 12 }}>
          <select value={h2hTeam} onChange={e => loadH2h(e.target.value)} style={{ minWidth: 180 }}>
            <option value="">選擇對手戰隊…</option>
            {teams.filter(t => t.team !== name).map(t => (
              <option key={t.team} value={t.team}>{t.team}</option>
            ))}
          </select>
          {h2hTeam && <Link className="btn btn-sm" to={`/analysis?h2hA=${encodeURIComponent(name!)}&h2hB=${encodeURIComponent(h2hTeam)}`}>賽前對比</Link>}
        </div>
        {h2h && (
          <>
            <div className="row" style={{ gap: 20, marginBottom: 12 }}>
              <div><span className="mute2">共交手</span> <b>{h2h.games}</b> 局</div>
              <div><span className="pill pill-blue">{h2h.team_a}</span> {h2h.a_wins} 勝</div>
              <div><span className="pill pill-red">{h2h.team_b}</span> {h2h.b_wins} 勝</div>
              <div className="small mute2">勝率 {fmtPct(h2h.a_rate.rate)}</div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>日期</th><th>對局</th><th className="num">局數</th><th className="num">{h2h.team_a}</th><th className="num">{h2h.team_b}</th></tr></thead>
                <tbody>
                  {h2h.matches.map((m: any) => (
                    <tr key={m.match_id}>
                      <td className="mono small">{m.date}</td>
                      <td className="small">{m.match_id}</td>
                      <td className="num">{m.games}</td>
                      <td className="num">{m.a_wins}</td>
                      <td className="num">{m.b_wins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2>近期對局</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>日期</th><th>局次</th><th>藍方</th><th>紅方</th><th>勝方</th><th></th></tr></thead>
            <tbody>
              {(d.recent_games || []).map((g: any) => (
                <tr key={g.id}>
                  <td className="mono small">{g.date}</td>
                  <td className="small mute2">第 {(g.idx ?? 0) + 1} 局</td>
                  <td><span className="pill pill-blue">{g.blue_team}</span></td>
                  <td><span className="pill pill-red">{g.red_team}</span></td>
                  <td><span className={`pill ${g.winner_team === name ? "pill-green" : "pill-mute"}`}>{g.winner_team}</span></td>
                  <td><Link to={`/matches/${g.id}`} className="small">詳情</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
