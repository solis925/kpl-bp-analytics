import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, BarChart3, Sparkles, Star, Swords, Users } from "lucide-react";
import { get, fmtPct, fmtNum, confCN, confClass } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { getFavTeams, toggleFavTeam } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { LaneIcon, TeamBadge, laneMetaOf } from "../components/TeamBadge";
import { useRosters } from "../components/RosterPicker";

export default function TeamDetail() {
  const { name } = useParams();
  const [d, setD] = useState<any>(null);
  const [h2hTeam, setH2hTeam] = useState("");
  const [h2h, setH2h] = useState<any>(null);
  const [h2hLoading, setH2hLoading] = useState(false);
  const [h2hErr, setH2hErr] = useState("");
  const [h2hView, setH2hView] = useState<"games" | "series">("games");
  const [teams, setTeams] = useState<any[]>([]);
  const [fav, setFav] = useState(false);
  const [err, setErr] = useState("");
  const { rosters } = useRosters();
  const h2hReqRef = useRef(0);

  useEffect(() => {
    const ac = new AbortController();
    h2hReqRef.current += 1;
    setD(null); setH2h(null); setH2hTeam(""); setH2hErr(""); setH2hLoading(false); setH2hView("games"); setErr("");
    setFav(getFavTeams().includes(name || ""));
    get(`/api/teams/${encodeURIComponent(name!)}`, { signal: ac.signal })
      .then((res) => { if (!ac.signal.aborted) setD(res); })
      .catch((e) => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    get("/api/teams", { signal: ac.signal })
      .then((r) => { if (!ac.signal.aborted) setTeams(r.rows || []); })
      .catch(() => {});
    return () => ac.abort();
  }, [name]);

  const loadH2h = async (other: string) => {
    const reqId = ++h2hReqRef.current;
    if (!other) {
      setH2hTeam(""); setH2h(null); setH2hErr(""); setH2hLoading(false);
      return;
    }
    setH2hTeam(other);
    setH2hLoading(true);
    setH2hErr("");
    try {
      const res = await get(`/api/h2h?a=${encodeURIComponent(name!)}&b=${encodeURIComponent(other)}`);
      if (reqId === h2hReqRef.current) setH2h(res);
    } catch (e: any) {
      if (reqId === h2hReqRef.current) {
        setH2h(null);
        setH2hErr(e?.message || "交手紀錄載入失敗");
      }
    } finally {
      if (reqId === h2hReqRef.current) setH2hLoading(false);
    }
  };

  const recentOpponents = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const g of d?.recent_games || []) {
      const opp = g.blue_team === name ? g.red_team : g.blue_team;
      if (opp && opp !== name && !seen.has(opp)) {
        seen.add(opp);
        out.push(opp);
        if (out.length >= 6) break;
      }
    }
    return out;
  }, [d?.recent_games, name]);

  const h2hSplit = useMemo(() => {
    if (!h2h) return null;
    const rows: any[] = h2h.recent_games || [];
    let blueN = 0, blueW = 0, redN = 0, redW = 0;
    for (const g of rows) {
      if (g.blue_team === h2h.team_a) {
        blueN += 1;
        if (g.winner_team === h2h.team_a) blueW += 1;
      } else if (g.red_team === h2h.team_a) {
        redN += 1;
        if (g.winner_team === h2h.team_a) redW += 1;
      }
    }
    return {
      blueN, blueW, blueRate: blueN ? blueW / blueN : null,
      redN, redW, redRate: redN ? redW / redN : null,
      sampleN: rows.length,
      isFullSample: rows.length >= (h2h.games || 0),
    };
  }, [h2h]);

  if (err) return <div className="error-box">{err}</div>;
  if (!d) return <div className="loading"><span className="spinner" /></div>;

  const elo = d.elo_history || [];
  const eloOption = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 8, right: 16, top: 20, bottom: 8, containLabel: true },
    xAxis: { type: "category", data: elo.map((e: any) => e.date), ...darkAxis,
             axisLabel: { color: "#8694a8", fontSize: 10, interval: Math.max(0, Math.floor(elo.length / 8)) } },
    yAxis: { type: "value", scale: true, ...darkAxis },
    series: [{
      type: "line", data: elo.map((e: any) => e.elo), smooth: true, showSymbol: false,
      lineStyle: { color: "#e5a93c", width: 2 },
      areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [{ offset: 0, color: "rgba(229,169,60,.25)" }, { offset: 1, color: "rgba(229,169,60,0)" }] } },
    }],
  };

  const heroOption = {
    tooltip: { ...tooltipStyle, trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { left: 8, right: 30, top: 10, bottom: 8, containLabel: true },
    xAxis: { type: "value", ...darkAxis },
    yAxis: { type: "category", data: (d.heroes_used || []).slice(0, 15).map((h: any) => h.hero).reverse(), ...darkAxis },
    series: [{
      type: "bar", data: (d.heroes_used || []).slice(0, 15).map((h: any) => h.n).reverse(),
      barWidth: "60%", itemStyle: { color: "#3b82f6", borderRadius: [0, 3, 3, 0] },
      label: { show: true, position: "right", color: "#a6b2c2", fontSize: 11 },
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
    legend: { textStyle: { color: "#a6b2c2" }, bottom: 0, itemHeight: 8, itemWidth: 12 },
    radar: {
      indicator: LANES.map(l => ({ name: l.label, max: 100 })),
      axisName: { color: "#a6b2c2", fontSize: 11 },
      splitLine: { lineStyle: { color: "rgba(226,232,240,.14)" } },
      splitArea: { areaStyle: { color: ["transparent"] } },
      axisLine: { lineStyle: { color: "rgba(226,232,240,.14)" } },
    },
    series: [{
      type: "radar",
      data: [
        {
          value: LANES.map(l => Math.round((laneMap[l.key]?.winrate ?? 0) * 100)),
          name: "分路勝率 (%)",
          areaStyle: { color: "rgba(229,169,60,.2)" },
          lineStyle: { color: "#e5a93c", width: 2 },
          itemStyle: { color: "#e5a93c" },
        },
        {
          value: LANES.map(l => Math.round(((laneMap[l.key]?.heroes ?? 0) / maxHeroPool) * 100)),
          name: "英雄池深度 (歸一化)",
          areaStyle: { color: "rgba(34,181,115,.16)" },
          lineStyle: { color: "#22b573", width: 2, type: "dashed" },
          itemStyle: { color: "#22b573" },
        },
      ],
    }],
  };

  const teamRoster = (d?.team && rosters?.teams?.[d.team]?.roster) || [];
  const teamRosterAvgElo = teamRoster.length
    ? teamRoster.reduce((acc, p) => acc + (p.elo || 1500), 0) / teamRoster.length
    : null;

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 14, flexWrap: "nowrap", minWidth: 0 }}>
          <TeamBadge team={d.team} size={48} />
          <div style={{ minWidth: 0 }}>
            <h1 style={{ marginBottom: 2 }}>{d.team}</h1>
            <div className="muted small">
              {d.games} 局 · {d.wins}勝{d.losses}負 · 勝率 {fmtPct(d.winrate.rate)} ·
              Elo <b style={{ color: "var(--accent)" }}>{fmtNum(d.elo, 1)}</b>（第 {d.elo_rank} 名）
              {d.form && ` · 近 ${d.form.n} 局 ${d.form.wins} 勝`}
            </div>
          </div>
        </div>
        <div className="row">
          <button className={`btn btn-sm ${fav ? "btn-primary" : ""}`}
                  onClick={() => setFav(toggleFavTeam(d.team))}>
            <Star size={14} strokeWidth={1.75} fill={fav ? "currentColor" : "none"} />
            {fav ? "已收藏" : "收藏戰隊"}
          </button>
          <Link to="/side-predict" className="btn btn-sm">
            <ArrowLeftRight size={14} strokeWidth={1.75} /> 敗方選邊
          </Link>
          <Link to="/teams" className="btn btn-sm">
            <ArrowLeft size={14} strokeWidth={1.75} /> 回戰隊榜
          </Link>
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

      {teamRoster.length > 0 && (
        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h2 style={{ marginBottom: 0, display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Users size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
              最新首發陣容與選手 Elo
            </h2>
            {teamRosterAvgElo !== null && (
              <span className="pill pill-accent mono">首發均 Elo {Math.round(teamRosterAvgElo)}</span>
            )}
          </div>
          <div className="grid g5" style={{ gap: 10 }}>
            {teamRoster.map((p, idx) => {
              const lMeta = laneMetaOf(p.lane);
              return (
                <div key={`${p.player}-${idx}`} style={{ padding: "10px 11px", borderRadius: 8, background: "var(--bg-soft)", border: "1px solid var(--bd)", minWidth: 0 }}>
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <span className="small mute2" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <LaneIcon lane={p.lane} size={12} /> {lMeta?.short || p.lane || "首發"}
                    </span>
                    <span className="mono small" style={{ color: "var(--accent)", fontWeight: 700 }}>{Math.round(p.elo)}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.player}</div>
                  <div className="small mute2" style={{ marginBottom: 6 }}>{p.games} 場</div>
                  <div className="row" style={{ gap: 4 }}>
                    {(p.top_heroes || []).slice(0, 2).map(h => (
                      <span key={h.hero} className="pill pill-mute" style={{ fontSize: 10.5, padding: "1px 5px", gap: 3 }}>
                        <HeroIcon name={h.hero} size={12} />
                        {h.hero} {Math.round(h.rate * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2 style={{ marginBottom: 0, display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Swords size={16} strokeWidth={1.75} style={{ color: "var(--accent)" }} />
            任選對手 H2H 實時交手對比
          </h2>
          <div className="row" style={{ gap: 6 }}>
            <Link to="/side-predict" className="btn btn-sm">
              <ArrowLeftRight size={13} strokeWidth={1.75} /> 敗方選邊預測
            </Link>
            <Link to="/advisor" className="btn btn-sm">
              <Sparkles size={13} strokeWidth={1.75} /> AI 參謀賽前報告
            </Link>
            {h2hTeam && (
              <Link className="btn btn-sm btn-primary" to={`/analysis?h2hA=${encodeURIComponent(name!)}&h2hB=${encodeURIComponent(h2hTeam)}`}>
                <BarChart3 size={13} strokeWidth={1.75} /> 賽前對比
              </Link>
            )}
          </div>
        </div>

        <div className="row" style={{ gap: 8, marginBottom: 10 }}>
          <select
            value={h2hTeam}
            onChange={e => loadH2h(e.target.value)}
            aria-label="選擇交手對手戰隊"
            style={{ flex: "1 1 200px", minWidth: 0, maxWidth: 280 }}
          >
            <option value="">選擇聯盟任意對手戰隊…</option>
            {teams.filter(t => t.team !== name).map(t => (
              <option key={t.team} value={t.team}>{t.team}</option>
            ))}
          </select>
          {recentOpponents.length > 0 && (
            <div className="row" style={{ gap: 5, minWidth: 0 }}>
              <span className="small mute2">近期對手：</span>
              {recentOpponents.map(opp => (
                <button
                  key={opp}
                  type="button"
                  className={`chip sm ${h2hTeam === opp ? "sel" : ""}`}
                  onClick={() => loadH2h(opp)}
                >
                  {opp}
                </button>
              ))}
            </div>
          )}
        </div>

        {h2hErr && <div className="error-box" style={{ marginBottom: 10 }}>{h2hErr}</div>}
        {h2hLoading && <div className="loading" style={{ padding: 24 }}><span className="spinner" /></div>}
        {!h2hLoading && !h2h && !h2hErr && (
          <div className="empty" style={{ padding: "18px 12px" }}>
            選擇任意對手戰隊，即時檢視歷史交手勝率（含 Wilson 95% CI）、執藍／執紅分邊戰績與近期對局紀錄
          </div>
        )}
        {!h2hLoading && h2h && h2h.games === 0 && (
          <div className="empty" style={{ padding: "18px 12px" }}>
            <b>{h2h.team_a}</b> 與 <b>{h2h.team_b}</b> 尚無正式歷史交手紀錄；可使用上方「敗方選邊預測」或「AI 參謀賽前報告」進行賽前推演
          </div>
        )}
        {!h2hLoading && h2h && h2h.games > 0 && (
          <div className="stack" style={{ gap: 12 }}>
            <div style={{ padding: "12px 14px", background: "var(--bg-soft)", borderRadius: 8, border: "1px solid var(--bd)" }}>
              <div className="row-between" style={{ gap: 8, marginBottom: 8 }}>
                <div className="row" style={{ gap: 8, minWidth: 0 }}>
                  <TeamBadge team={h2h.team_a} side="B" size={26} />
                  <b>{h2h.team_a}</b>
                  <span className="mono" style={{ fontSize: 16, fontWeight: 750, color: h2h.a_wins >= h2h.b_wins ? "var(--green)" : "var(--tx)" }}>
                    {h2h.a_wins}
                  </span>
                  <span className="mute2">:</span>
                  <span className="mono" style={{ fontSize: 16, fontWeight: 750, color: h2h.b_wins > h2h.a_wins ? "var(--red)" : "var(--tx)" }}>
                    {h2h.b_wins}
                  </span>
                  <Link to={`/teams/${encodeURIComponent(h2h.team_b)}`} className="row" style={{ gap: 6, color: "inherit" }}>
                    <b>{h2h.team_b}</b>
                    <TeamBadge team={h2h.team_b} side="R" size={26} />
                  </Link>
                </div>
                <span className="small mute2 mono">共交手 {h2h.games} 局 · {(h2h.matches || []).length} 場系列賽</span>
              </div>
              <div className="winrate-bar">
                <div className="b" style={{ width: `${((h2h.a_rate?.rate ?? 0.5) * 100).toFixed(1)}%` }} />
                <div className="r" style={{ flex: 1 }} />
              </div>
            </div>
            <div className="grid g3">
              <div className="stat stat-featured">
                <div className="stat-label">
                  總交手勝率
                  {h2h.a_rate?.confidence && (
                    <span className={`pill ${confClass(h2h.a_rate.confidence)}`} style={{ marginLeft: "auto", fontSize: 10.5 }}>
                      可信度：{confCN[h2h.a_rate.confidence] || h2h.a_rate.confidence}
                    </span>
                  )}
                </div>
                <div className="stat-value" style={{ fontSize: 22 }}>{fmtPct(h2h.a_rate?.rate)}</div>
                <div className="stat-sub">
                  Wilson 95% CI {fmtPct(h2h.a_rate?.ci_low)}–{fmtPct(h2h.a_rate?.ci_high)}
                </div>
              </div>
              <div className="stat stat-blue">
                <div className="stat-label">執藍交手戰績</div>
                <div className="stat-value" style={{ fontSize: 22, color: "var(--blue)" }}>
                  {h2hSplit && h2hSplit.blueN > 0 ? fmtPct(h2hSplit.blueRate) : "—"}
                </div>
                <div className="stat-sub">
                  {h2hSplit && h2hSplit.blueN > 0
                    ? `${h2hSplit.blueW}勝${h2hSplit.blueN - h2hSplit.blueW}負（${h2hSplit.blueN} 局 · ${h2hSplit.isFullSample ? "全量" : `近 ${h2hSplit.sampleN} 局`}）`
                    : "樣本中尚無執藍紀錄"}
                </div>
              </div>
              <div className="stat stat-red">
                <div className="stat-label">執紅交手戰績</div>
                <div className="stat-value" style={{ fontSize: 22, color: "var(--red)" }}>
                  {h2hSplit && h2hSplit.redN > 0 ? fmtPct(h2hSplit.redRate) : "—"}
                </div>
                <div className="stat-sub">
                  {h2hSplit && h2hSplit.redN > 0
                    ? `${h2hSplit.redW}勝${h2hSplit.redN - h2hSplit.redW}負（${h2hSplit.redN} 局 · ${h2hSplit.isFullSample ? "全量" : `近 ${h2hSplit.sampleN} 局`}）`
                    : "樣本中尚無執紅紀錄"}
                </div>
              </div>
            </div>

            <div>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className={`chip sm ${h2hView === "games" ? "sel" : ""}`} onClick={() => setH2hView("games")}>
                    近期交手對局（{(h2h.recent_games || []).length}）
                  </button>
                  <button type="button" className={`chip sm ${h2hView === "series" ? "sel" : ""}`} onClick={() => setH2hView("series")}>
                    系列賽匯總（{(h2h.matches || []).length}）
                  </button>
                </div>
                <span className="small mute2">點擊對局「詳情」可進入 BP 回放與模擬推演</span>
              </div>
              {h2hView === "games" ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>日期</th><th>階段 / 局次</th><th>藍方</th><th>紅方</th><th>勝方</th><th></th></tr>
                    </thead>
                    <tbody>
                      {(h2h.recent_games || []).map((g: any) => (
                        <tr key={g.id}>
                          <td className="mono small">{g.date}</td>
                          <td className="small mute2">{g.stage ? `${g.stage} · ` : ""}第 {(g.idx ?? 0) + 1} 局</td>
                          <td><span className="pill pill-blue">{g.blue_team}</span></td>
                          <td><span className="pill pill-red">{g.red_team}</span></td>
                          <td>
                            <span className={`pill ${g.winner_team === name ? "pill-green" : "pill-mute"}`}>{g.winner_team}</span>
                          </td>
                          <td><Link to={`/matches/${encodeURIComponent(g.id)}`} className="small">詳情</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>日期</th><th>對局</th><th className="num">局數</th><th className="num">{h2h.team_a}</th><th className="num">{h2h.team_b}</th></tr>
                    </thead>
                    <tbody>
                      {(h2h.matches || []).map((m: any) => (
                        <tr key={m.match_id}>
                          <td className="mono small">{m.date}</td>
                          <td className="small mono">{m.match_id}</td>
                          <td className="num">{m.games}</td>
                          <td className="num">{m.a_wins}</td>
                          <td className="num">{m.b_wins}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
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
