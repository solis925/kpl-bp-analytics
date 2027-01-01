import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Crosshair, Globe, Star } from "lucide-react";
import { get, fmtPct, fmtNum, confCN, confClass, tierClass } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { getFavHeroes, toggleFavHero } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { HeroSplash } from "../components/HeroSplash";
import HeroBpPlaybook from "../components/HeroBpPlaybook";
import { laneMetaOf } from "../components/TeamBadge";

export default function HeroDetail() {
  const { name } = useParams();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [fav, setFav] = useState(false);
  const [tab, setTab] = useState<"overview" | "synergy" | "counter" | "games">("overview");
  const [matchupMode, setMatchupMode] = useState<"all" | "same_lane">("same_lane");
  const [matchupData, setMatchupData] = useState<any>(null);

  useEffect(() => {
    const ac = new AbortController();
    setD(null); setMatchupData(null); setErr("");
    setFav(getFavHeroes().includes(name || ""));
    get(`/api/heroes/${encodeURIComponent(name!)}`, { signal: ac.signal })
      .then((res) => { if (!ac.signal.aborted) setD(res); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, [name]);

  useEffect(() => {
    if (tab !== "counter" || !name) return;
    const ac = new AbortController();
    get(`/api/research/matchup?hero=${encodeURIComponent(name)}&mode=${matchupMode}&min_n=3`, { signal: ac.signal })
      .then((res) => { if (!ac.signal.aborted) setMatchupData(res); })
      .catch(() => {});
    return () => ac.abort();
  }, [tab, name, matchupMode]);

  if (err) return <div className="error-box">{err}</div>;
  if (!d) return <div className="loading"><span className="spinner" /></div>;

  const trend = d.trend || [];
  const trendOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 8, right: 16, top: 30, bottom: 8, containLabel: true },
    legend: { textStyle: { color: "#a6b2c2" }, top: 0, itemHeight: 8, itemWidth: 12 },
    xAxis: { type: "category", data: trend.map((t: any) => t.bucket), ...darkAxis },
    yAxis: [
      { type: "value", name: "場次", ...darkAxis },
      { type: "value", name: "勝率", min: 0, max: 1, axisLabel: { color: "#8694a8", formatter: (v: number) => `${(v * 100).toFixed(0)}%` }, splitLine: { show: false } },
    ],
    series: [
      { name: "出場", type: "bar", data: trend.map((t: any) => t.pick), itemStyle: { color: "#e5a93c", borderRadius: [3, 3, 0, 0] }, barWidth: "48%" },
      {
        name: "勝率", type: "line", yAxisIndex: 1, smooth: true, symbolSize: 6,
        data: trend.map((t: any) => t.winrate.rate), lineStyle: { color: "#22b573", width: 2 },
        itemStyle: { color: "#22b573" },
      },
    ],
  };

  const bpAll = [...(d.bp_positions || [])];
  const handData: Record<number, { pick: number; ban: number }> = {};
  bpAll.forEach((x: any) => {
    handData[x.hand] = handData[x.hand] || { pick: 0, ban: 0 };
    if (x.kind === "pick") handData[x.hand].pick += x.c;
    else handData[x.hand].ban += x.c;
  });
  const hands = Array.from({ length: 20 }, (_, i) => i + 1);
  const bpOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 8, right: 16, top: 30, bottom: 8, containLabel: true },
    legend: { textStyle: { color: "#a6b2c2" }, top: 0, itemHeight: 8, itemWidth: 12 },
    xAxis: { type: "category", data: hands.map(h => `#${h}`), ...darkAxis },
    yAxis: { type: "value", ...darkAxis },
    series: [
      { name: "被 Ban", type: "bar", stack: "a", data: hands.map(h => handData[h]?.ban || 0), itemStyle: { color: "#f04e64" } },
      { name: "被選", type: "bar", stack: "a", data: hands.map(h => handData[h]?.pick || 0), itemStyle: { color: "#3b82f6" } },
    ],
  };

  const wr = d.winrate || {};
  const model = d.model;
  const tier = d.model_tier;
  const laneInfo = laneMetaOf(d.lane);

  return (
    <div>
      <section className="hero-detail-banner">
        <div className="hero-detail-banner-bg" aria-hidden="true">
          <HeroSplash id={d.hero_id} name={d.hero_name} variant="banner" />
        </div>
        <div className="hero-detail-banner-scrim" aria-hidden="true" />
        <div className="hero-detail-banner-body">
          <div className="row-between" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 14, flexWrap: "nowrap", minWidth: 0 }}>
              <HeroIcon id={d.hero_id} name={d.hero_name} size={62} />
              <div style={{ minWidth: 0 }}>
                <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                  <h1 style={{ marginBottom: 0 }}>{d.hero_name}</h1>
                  {tier && (
                    <span className={tierClass(tier.tier)} style={{ padding: "2px 8px", borderRadius: 6, fontSize: 12.5 }}>
                      {tier.tier} · 第 {tier.rank} 名
                    </span>
                  )}
                </div>
                <div className="muted small">
                  {laneInfo?.label || d.lane || "分路未定"} · 出場 {d.pick} 局 · 被 Ban {d.ban} 局 · 首 Ban {d.first_ban} 次 · 首搶 {d.first_pick} 次
                </div>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className={`btn btn-sm ${fav ? "btn-primary" : ""}`}
                      onClick={() => setFav(toggleFavHero(d.hero_name))}>
                <Star size={14} strokeWidth={1.75} fill={fav ? "currentColor" : "none"} />
                {fav ? "已收藏" : "收藏英雄"}
              </button>
              <Link to="/heroes" className="btn btn-sm">
                <ArrowLeft size={14} strokeWidth={1.75} /> 回英雄榜
              </Link>
            </div>
          </div>

          <div className="hero-detail-metrics">
            <div className="hero-detail-metric">
              <div className="hero-detail-metric-label">實戰勝率</div>
              <div className="hero-detail-metric-val" style={{ color: (wr.rate ?? 0) > 0.5 ? "var(--green)" : "var(--red)" }}>
                {fmtPct(wr.rate)}
              </div>
              <div className="hero-detail-metric-sub">95% CI {fmtPct(wr.ci_low)}–{fmtPct(wr.ci_high)}</div>
            </div>
            <div className="hero-detail-metric">
              <div className="hero-detail-metric-label">收縮勝率</div>
              <div className="hero-detail-metric-val">{fmtPct(wr.shrunk)}</div>
              <div className="hero-detail-metric-sub">
                <span className={`pill ${confClass(wr.confidence)}`}>{confCN[wr.confidence] || wr.confidence}</span>
              </div>
            </div>
            <div className="hero-detail-metric">
              <div className="hero-detail-metric-label">出場率 / Ban 率</div>
              <div className="hero-detail-metric-val">{fmtPct(d.pick_rate)}</div>
              <div className="hero-detail-metric-sub">Ban 率 {fmtPct(d.ban_rate)}</div>
            </div>
            <div className="hero-detail-metric">
              <div className="hero-detail-metric-label">藍 / 紅方勝率</div>
              <div className="hero-detail-metric-val" style={{ color: "var(--blue)" }}>
                {fmtPct(d.blue?.winrate?.rate)}
              </div>
              <div className="hero-detail-metric-sub">紅方 {fmtPct(d.red?.winrate?.rate)}（n={d.red?.pick}）</div>
            </div>
            <div className="hero-detail-metric">
              <div className="hero-detail-metric-label">模型梯隊強度</div>
              <div className="hero-detail-metric-val" style={{ color: "var(--accent)" }}>
                {model ? fmtNum(model.strength, 1) : "—"}
              </div>
              <div className="hero-detail-metric-sub">{tier?.tier || "—"} · 50 = 聯盟平均</div>
            </div>
          </div>
        </div>
      </section>

      <HeroBpPlaybook hero={d} />

      <div className="tabs tabs-scroll">
        <div className={`tab ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>趨勢與 BP 位置</div>
        <div className={`tab ${tab === "synergy" ? "active" : ""}`} onClick={() => setTab("synergy")}>協同搭檔</div>
        <div className={`tab ${tab === "counter" ? "active" : ""}`} onClick={() => setTab("counter")}>對位克制（同路 / 全局）</div>
        <div className={`tab ${tab === "games" ? "active" : ""}`} onClick={() => setTab("games")}>近期對局</div>
      </div>

      {tab === "overview" && (
        <div className="grid g2">
          <div className="card">
            <h2>月度出場與勝率趨勢</h2>
            {trend.length ? <Chart option={trendOption} height={280} /> : <div className="empty">無資料</div>}
          </div>
          <div className="card">
            <h2>BP 第 N 手分佈</h2>
            <div className="muted small" style={{ marginBottom: 6 }}>
              僅統計具完整 20 手真實 BP 時序的對局
            </div>
            <Chart option={bpOption} height={280} />
          </div>
        </div>
      )}

      {tab === "synergy" && (
        <div className="card">
          <h2>最佳協同搭檔（同隊同局）</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>搭檔</th><th className="num">同隊場次</th><th className="num">共同勝場</th>
                  <th className="num">勝率</th><th className="num">95% CI</th><th>可信度</th></tr>
              </thead>
              <tbody>
                {(d.synergy || []).map((s: any) => {
                  const partner = s.hero_a === d.hero_id ? s.hero_b_name : s.hero_a_name;
                  const partnerId = s.hero_a === d.hero_id ? s.hero_b : s.hero_a;
                  return (
                    <tr key={`${s.hero_a}-${s.hero_b}`}>
                      <td>
                        <Link to={`/heroes/${encodeURIComponent(partner)}`} className="hero-inline">
                          <HeroIcon id={partnerId} name={partner} size={24} />
                          <span>{partner}</span>
                        </Link>
                      </td>
                      <td className="num">{s.n}</td>
                      <td className="num">{s.k}</td>
                      <td className="num mono" style={{ color: (s.rate ?? 0) > 0.5 ? "var(--green)" : "var(--red)" }}>
                        {fmtPct(s.rate)}
                      </td>
                      <td className="num small mute2">{fmtPct(s.ci_low)}–{fmtPct(s.ci_high)}</td>
                      <td><span className={`pill ${confClass(s.confidence)}`}>{confCN[s.confidence]}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "counter" && (
        <div>
          <div className="card card-tight" style={{ marginBottom: 14 }}>
            <div className="row-between">
              <div className="row">
                <button className={`btn btn-sm ${matchupMode === "same_lane" ? "btn-primary" : ""}`}
                        onClick={() => setMatchupMode("same_lane")}>
                  <Crosshair size={13} strokeWidth={1.75} /> 限同位置對位
                </button>
                <button className={`btn btn-sm ${matchupMode === "all" ? "btn-primary" : ""}`}
                        onClick={() => setMatchupMode("all")}>
                  <Globe size={13} strokeWidth={1.75} /> 不限位置克制（全局）
                </button>
              </div>
              <Link to={`/research?tab=matchup&hero=${encodeURIComponent(d.hero_name)}`} className="small">
                去深度研究做跨路 / 多英雄查詢 →
              </Link>
            </div>
          </div>
          <div className="grid g2">
            <div className="card">
              <h2 style={{ color: "var(--green)" }}>最打得贏的對手（{matchupMode === "same_lane" ? "同路對位" : "不限位置"}）</h2>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>對手</th><th className="num">場次</th><th className="num">勝率</th><th>可信度</th></tr></thead>
                  <tbody>
                    {(matchupData?.best || (d.counters || {}).best || []).map((c: any) => (
                      <tr key={c.vs_id ?? c.vs}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(c.vs_name)}`} className="hero-inline">
                            <HeroIcon id={c.vs_id ?? c.vs} name={c.vs_name} size={24} />
                            <span>{c.vs_name}</span>
                          </Link>
                        </td>
                        <td className="num">{c.n}</td>
                        <td className="num mono" style={{ color: "var(--green)" }}>{fmtPct(c.rate)}</td>
                        <td><span className={`pill ${confClass(c.confidence)}`}>{confCN[c.confidence]}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <h2 style={{ color: "var(--red)" }}>最難打的對手（{matchupMode === "same_lane" ? "同路對位" : "不限位置"}）</h2>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>對手</th><th className="num">場次</th><th className="num">勝率</th><th>可信度</th></tr></thead>
                  <tbody>
                    {(matchupData?.worst || (d.counters || {}).worst || []).map((c: any) => (
                      <tr key={c.vs_id ?? c.vs}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(c.vs_name)}`} className="hero-inline">
                            <HeroIcon id={c.vs_id ?? c.vs} name={c.vs_name} size={24} />
                            <span>{c.vs_name}</span>
                          </Link>
                        </td>
                        <td className="num">{c.n}</td>
                        <td className="num mono" style={{ color: "var(--red)" }}>{fmtPct(c.rate)}</td>
                        <td><span className={`pill ${confClass(c.confidence)}`}>{confCN[c.confidence]}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "games" && (
        <div className="card">
          <h2>近期使用此英雄的對局</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>日期</th><th>局次</th><th>藍方</th><th>紅方</th><th>我方</th><th className="num">手數</th>
                  <th>分路</th><th>結果</th></tr>
              </thead>
              <tbody>
                {(d.recent_games || []).map((g: any) => {
                  const won = g.winner_side === g.side;
                  return (
                    <tr key={g.id}>
                      <td className="mono small">{g.date}</td>
                      <td className="small mute2">第 {(g.idx ?? 0) + 1} 局</td>
                      <td className="small">{g.blue_team}</td>
                      <td className="small">{g.red_team}</td>
                      <td><span className={`pill ${g.side === "B" ? "pill-blue" : "pill-red"}`}>
                        {g.side === "B" ? g.blue_team : g.red_team}（{g.side}）
                      </span></td>
                      <td className="num">{g.hand ?? "—"}</td>
                      <td className="small">{g.lane || "—"}</td>
                      <td>
                        <span className={`pill ${won ? "pill-green" : "pill-mute"}`}>{won ? "勝" : "負"}</span>
                        <Link to={`/matches/${g.id}`} className="small" style={{ marginLeft: 8 }}>詳情</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "overview" && (d.teams || []).length > 0 && (
        <div className="card">
          <h2>使用此英雄的戰隊</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>戰隊</th><th className="num">使用場次</th><th className="num">勝場</th><th className="num">勝率</th></tr></thead>
              <tbody>
                {d.teams.map((t: any) => (
                  <tr key={t.team}>
                    <td><Link to={`/teams/${encodeURIComponent(t.team)}`}>{t.team}</Link></td>
                    <td className="num">{t.n}</td>
                    <td className="num">{t.w}</td>
                    <td className="num mono" style={{ color: (t.winrate.rate ?? 0) > 0.5 ? "var(--green)" : "var(--red)" }}>
                      {fmtPct(t.winrate.rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
