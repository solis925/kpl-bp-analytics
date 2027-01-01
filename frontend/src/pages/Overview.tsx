import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Shield, Star } from "lucide-react";
import { useAuth } from "../AuthContext";
import { get, getCached, prefetch, fmtPct, fmtInt } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { getFavHeroes, getFavTeams, onFavChange } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { SeasonMultiSelect } from "../components/SeasonMultiSelect";

export default function Overview() {
  const { user } = useAuth();
  const [season, setSeason] = useState<string>("");
  const [data, setData] = useState<any>(() => getCached("/api/overview"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [favTeams, setFavTeams] = useState<string[]>(getFavTeams);
  const [favHeroes, setFavHeroes] = useState<string[]>(getFavHeroes);
  const [echartsReady, setEchartsReady] = useState<boolean>(
    () => typeof window !== "undefined" && Boolean((window as any).echarts),
  );

  useEffect(() => {
    if (echartsReady) return;
    const onReady = () => setEchartsReady(true);
    window.addEventListener("kpl-echarts-ready", onReady, { once: true });
    if ((window as any).echarts) setEchartsReady(true);
    return () => window.removeEventListener("kpl-echarts-ready", onReady);
  }, [echartsReady]);

  useEffect(() => onFavChange(() => {
    setFavTeams(getFavTeams());
    setFavHeroes(getFavHeroes());
  }), []);

  useEffect(() => {
    const ac = new AbortController();
    const url = `/api/overview${season ? `?season=${encodeURIComponent(season)}` : ""}`;
    const cached = getCached(url);
    if (cached) setData(cached);
    setErr("");
    setBusy(!cached);
    get(url, { signal: ac.signal })
      .then((d) => {
        if (ac.signal.aborted) return;
        setData(d);
        const ric = (window as any).requestIdleCallback;
        if (typeof ric === "function") ric(() => prefetch("/api/meta"), { timeout: 1500 });
        else setTimeout(() => prefetch("/api/meta"), 600);
      })
      .catch((e) => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [season, retryKey]);

  if (err) {
    return (
      <div className="error-box row-between" style={{ gap: 12 }}>
        <span>{err}</span>
        <button className="btn btn-sm" onClick={() => setRetryKey(k => k + 1)}>重試</button>
      </div>
    );
  }
  if (!data) return <div className="loading"><span className="spinner" /></div>;

  const bluePct = (data.blue_winrate || 0) * 100;
  const redPct = data.games ? ((data.red_wins ?? (data.games - (data.blue_wins || 0))) / data.games) * 100 : 0;
  const maxTopPick = Math.max(1, ...(data.top_picked || []).map((h: any) => h.picks || 0));
  const spotlight = (data.top_picked || []).slice(0, 5);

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
            borderRadius: [4, 4, 0, 0],
            color: (h.winrate?.rate ?? 0) > 0.5 ? "#3b82f6" : "#64748b",
          },
        })), barWidth: "56%", label: { show: true, position: "top", color: "#a6b2c2", fontSize: 11 },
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
        borderRadius: [4, 4, 0, 0],
        color: "#f04e64",
      },
      label: { show: true, position: "top", color: "#a6b2c2", fontSize: 11 },
    }],
  };

  return (
    <div aria-busy={busy} style={{ opacity: busy ? 0.72 : 1, transition: "opacity .16s ease" }}>
      <div className="row-between overview-header" style={{ marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ marginBottom: 2 }}>KPL 賽季數據總覽</h1>
          <div className="muted small">
            {data.first_date} ~ {data.last_date} · {data.matches} 個 BO 系列 · {data.teams} 支戰隊
          </div>
        </div>
        <div className="row overview-actions">
          <SeasonMultiSelect seasons={data.seasons} value={season} onChange={setSeason} className="overview-season-select" />
          {user && (
            <Link
              to="/records"
              className="btn btn-sm"
              style={{ whiteSpace: "nowrap", flexShrink: 0 }}
            >
              <BookOpen size={14} strokeWidth={1.75} /> {user.nickname} 的記錄
            </Link>
          )}
        </div>
      </div>

      {(favTeams.length > 0 || favHeroes.length > 0) && (
        <div className="card card-tight" style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 8 }}>
            <b className="small" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Star size={14} strokeWidth={1.75} color="var(--accent)" /> 我的收藏</b>
            {favTeams.map(t => (
              <Link key={`ft-${t}`} to={`/teams/${encodeURIComponent(t)}`} className="chip pick-b sm"><Shield size={12} strokeWidth={1.75} style={{ marginRight: 4 }} /> {t}</Link>
            ))}
            {favHeroes.map(h => (
              <Link key={`fh-${h}`} to={`/heroes/${encodeURIComponent(h)}`} className="chip sel sm" style={{ gap: 5 }}>
                <HeroIcon name={h} size={18} /> {h}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid g4 kpi-grid" style={{ marginBottom: 16 }}>
        <div className="stat stat-featured">
          <div className="stat-label">總局數</div>
          <div className="stat-value">{fmtInt(data.games)}</div>
          <div className="stat-sub">{data.matches} 個 BO 系列 · {data.teams} 支戰隊</div>
        </div>
        <div className="stat stat-blue">
          <div className="stat-label">藍方勝率</div>
          <div className="stat-value" style={{ color: "var(--blue)" }}>
            {fmtPct(data.blue_winrate)}
          </div>
          <div className="stat-sub">
            {fmtInt(data.blue_wins)} 勝 · CI {fmtPct(data.blue_ci[0])}–{fmtPct(data.blue_ci[1])}
          </div>
        </div>
        <div className="stat stat-red">
          <div className="stat-label">紅方勝率</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>
            {data.games ? `${redPct.toFixed(1)}%` : "—"}
          </div>
          <div className="winrate-bar" style={{ marginTop: 8, height: 5 }}>
            <div className="b" style={{ width: `${bluePct}%` }} />
            <div className="r" style={{ flex: 1 }} />
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Pick / Ban 總量</div>
          <div className="stat-value">{fmtInt(data.picks)}</div>
          <div className="stat-sub">Ban {fmtInt(data.bans)} 次</div>
        </div>
      </div>

      {spotlight.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2 style={{ marginBottom: 0 }}>版本焦點英雄</h2>
            <Link to="/heroes" className="small" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              查看完整英雄榜 <ArrowRight size={13} strokeWidth={1.75} />
            </Link>
          </div>
          <div className="spotlight-grid">
            {spotlight.map((h: any, i: number) => {
              const wr = h.winrate?.rate ?? 0;
              return (
                <Link
                  key={h.hero_id ?? h.hero}
                  to={`/heroes/${encodeURIComponent(h.hero)}`}
                  className={`spotlight-card${i === 0 ? " rank-1" : ""}`}
                >
                  <div className="row-between" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <div className="row" style={{ gap: 9, flexWrap: "nowrap", minWidth: 0 }}>
                      <HeroIcon id={h.hero_id} name={h.hero} size={38} />
                      <div style={{ minWidth: 0 }}>
                        <div className="spotlight-rank">#{i + 1}</div>
                        <div className="spotlight-name">{h.hero}</div>
                      </div>
                    </div>
                  </div>
                  <div className="spotlight-meta">
                    <span className="mute2">出場 {fmtInt(h.picks)}</span>
                    <b style={{ color: wr >= 0.5 ? "var(--green)" : "var(--red)" }}>
                      {fmtPct(h.winrate?.rate)}
                    </b>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${(h.picks / maxTopPick) * 100}%`, background: i === 0 ? "var(--accent)" : wr >= 0.5 ? "var(--blue)" : "var(--tx-mute)" }} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid g2">
        <div className="card">
          <h2>最常出場英雄 Top 10</h2>
          <div className="muted small" style={{ marginBottom: 8 }}>
            藍色 = 勝率 &gt; 50%，石板灰 = 低於 50%
          </div>
          <Chart key={echartsReady ? "hero-ec-1" : "hero-ec-0"} option={heroOption} height={300} />
        </div>
        <div className="card">
          <h2>最常被 Ban 英雄 Top 10</h2>
          <div className="muted small" style={{ marginBottom: 8 }}>Ban 率分母 = 該範圍內有 Ban 數據的 {data.ban_games ?? data.games} 局</div>
          <Chart key={echartsReady ? "ban-ec-1" : "ban-ec-0"} option={banOption} height={300} />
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
