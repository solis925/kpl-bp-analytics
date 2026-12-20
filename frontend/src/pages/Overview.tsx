import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { get, fmtPct, fmtInt, fmtDuration, fmtNum } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { getFavHeroes, getFavTeams, onFavChange } from "../favorites";
import { HeroIcon } from "../HeroIcon";

export default function Overview() {
  const { user } = useAuth();
  const [season, setSeason] = useState<string>("");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [favTeams, setFavTeams] = useState<string[]>(getFavTeams);
  const [favHeroes, setFavHeroes] = useState<string[]>(getFavHeroes);

  useEffect(() => onFavChange(() => {
    setFavTeams(getFavTeams());
    setFavHeroes(getFavHeroes());
  }), []);

  useEffect(() => {
    setData(null);
    get(`/api/overview${season ? `?season=${season}` : ""}`).then(setData).catch(e => setErr(e.message));
  }, [season]);

  if (err) return <div className="error-box">{err}</div>;
  if (!data) return <div className="loading"><span className="spinner" /></div>;

  const bluePct = (data.blue_winrate || 0) * 100;

  const heroOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 10, right: 16, top: 32, bottom: 12, containLabel: true },
    xAxis: {
      type: "category",
      data: data.top_picked.map((h: any) => h.hero),
      ...darkAxis,
      axisLabel: { ...darkAxis.axisLabel, interval: 0, rotate: 24 },
    },
    yAxis: { type: "value", name: "出場", ...darkAxis },
    series: [
      {
        type: "bar", data: data.top_picked.map((h: any) => ({
          value: h.picks,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: h.winrate?.rate > 0.5
              ? { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "#38bdf8" }, { offset: 1, color: "#2563eb" }] }
              : { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "#818cf8" }, { offset: 1, color: "#4f46e5" }] },
          },
        })), barWidth: "56%", label: { show: true, position: "top", color: "#9fb0c7", fontSize: 10.5 },
        tooltip: {
          formatter: (p: any) => {
            const h = data.top_picked[p.dataIndex];
            return `${h.hero}<br/>出場 ${h.picks} 局<br/>勝率 ${fmtPct(h.winrate.rate)} (n=${h.picks})`;
          },
        },
      },
    ],
  };

  const banOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 10, right: 16, top: 32, bottom: 12, containLabel: true },
    xAxis: {
      type: "category",
      data: data.top_banned.map((h: any) => h.hero),
      ...darkAxis,
      axisLabel: { ...darkAxis.axisLabel, interval: 0, rotate: 24 },
    },
    yAxis: { type: "value", name: "Ban", ...darkAxis },
    series: [{
      type: "bar",
      data: data.top_banned.map((h: any) => h.bans),
      barWidth: "56%",
      itemStyle: {
        borderRadius: [6, 6, 0, 0],
        color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "#ff6b8b" }, { offset: 1, color: "#e11d48" }] },
      },
      label: { show: true, position: "top", color: "#9fb0c7", fontSize: 10.5 },
    }],
  };

  return (
    <div>
      <div className="row-between overview-header" style={{ marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ marginBottom: 2 }}>KPL 2026 賽季數據總覽</h1>
          <div className="muted small">
            {data.first_date} ~ {data.last_date} · {data.matches} 個 BO 系列 · {data.teams} 支戰隊
          </div>
        </div>
        <div className="row overview-actions">
          <select className="overview-season-select" value={season} onChange={e => setSeason(e.target.value)}>
            <option value="">全部賽季</option>
            {data.seasons.map((s: any) => (
              <option key={s.season_id} value={s.season_id}>
                {s.season_name || s.season_id}（{s.games} 局 · {s.start_date}~{s.end_date}）
              </option>
            ))}
          </select>
          <Link
            to={user ? "/records" : "/login"}
            className={`btn btn-sm ${user ? "" : "btn-primary"}`}
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
          >
            {user ? `📒 ${user.nickname} 的記錄` : "🔑 登入 / 註冊"}
          </Link>
        </div>
      </div>

      {(favTeams.length > 0 || favHeroes.length > 0) && (
        <div className="card card-tight" style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 8 }}>
            <b className="small">⭐ 我的收藏：</b>
            {favTeams.map(t => (
              <Link key={`ft-${t}`} to={`/teams/${encodeURIComponent(t)}`} className="chip pick-b sm">🛡 {t}</Link>
            ))}
            {favHeroes.map(h => (
              <Link key={`fh-${h}`} to={`/heroes/${encodeURIComponent(h)}`} className="chip sel sm" style={{ gap: 5 }}>
                <HeroIcon name={h} size={18} /> {h}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid g3 kpi-grid" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="stat-label">總局數</div>
          <div className="stat-value">{fmtInt(data.games)}</div>
          <div className="stat-sub">{data.matches} 個 BO 系列</div>
        </div>
        <div className="stat">
          <div className="stat-label">藍方勝率</div>
          <div className="stat-value" style={{ color: bluePct > 50 ? "var(--blue)" : "var(--red)" }}>
            {fmtPct(data.blue_winrate)}
          </div>
          <div className="stat-sub">
            95% CI {fmtPct(data.blue_ci[0])} ~ {fmtPct(data.blue_ci[1])}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">英雄 / Pick 總數</div>
          <div className="stat-value">{fmtInt(data.picks)}</div>
          <div className="stat-sub">Ban {fmtInt(data.bans)} 次</div>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>最常出場英雄 Top 10</h2>
          <div className="muted small" style={{ marginBottom: 8 }}>
            亮藍 = 勝率 &gt; 50%，紫藍 = 低於 50%
          </div>
          <Chart option={heroOption} height={300} />
        </div>
        <div className="card">
          <h2>最常被 Ban 英雄 Top 10</h2>
          <div className="muted small" style={{ marginBottom: 8 }}>Ban 率分母 = 該範圍內有 Ban 數據的 {data.ban_games ?? data.games} 局</div>
          <Chart option={banOption} height={300} />
        </div>
      </div>

      <div className="card">
        <h2>近期對局（單局明細）</h2>
        <div className="table-wrap">
          <table className="recent-table">
            <thead>
              <tr>
                <th>日期</th><th className="hide-sm">賽季</th><th>階段</th><th>局次</th><th>藍方</th>
                <th>紅方</th><th>勝方</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_games.map((g: any) => (
                <tr key={g.id}>
                  <td className="mono small nowrap">{g.date}</td>
                  <td className="small mute2 hide-sm nowrap">{g.season_name || g.season_id}</td>
                  <td className="small mute2 nowrap">{g.stage || "—"}</td>
                  <td className="small mute2 nowrap">第 {(g.idx ?? 0) + 1} 局</td>
                  <td className="nowrap"><span className="pill pill-blue">{g.blue_team}</span></td>
                  <td className="nowrap"><span className="pill pill-red">{g.red_team}</span></td>
                  <td className="nowrap">
                    <Link to={`/matches/${g.id}`}>{g.winner_team}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
