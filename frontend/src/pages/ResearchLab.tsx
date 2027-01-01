import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, Flame, FlaskConical, GitBranch, Layers, Search, Swords, TrendingUp, X } from "lucide-react";
import { get, post, fmtPct, confCN, confClass } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { downloadCsv } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import MinGamesInput from "../components/MinGamesInput";
import { SeasonMultiSelect } from "../components/SeasonMultiSelect";

type Tab = "query" | "matchup" | "gameorder" | "bpresponse";
const LANES = ["", "对抗路", "打野", "中路", "发育路", "游走"];

export default function ResearchLab() {
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const t = sp.get("tab") as Tab | null;
    return t && ["query", "matchup", "gameorder", "bpresponse"].includes(t) ? t : "query";
  });
  const [meta, setMeta] = useState<any>(null);

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setMeta(d); }).catch(() => {});
    return () => ac.abort();
  }, []);

  return (
    <div>
      <h1 style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
        <FlaskConical size={22} strokeWidth={1.75} color="var(--accent)" />
        <span>深度研究實驗室</span>
      </h1>
      <div className="muted small" style={{ marginBottom: 14 }}>
        全庫賽果 / 陣容 / 20 手 BP 時序多維度切片：自由組合查詢、限位置同路對位 vs 全局克制、全局 BP 局次演化與 BP 反應鏈
      </div>

      <div className="tabs tabs-scroll">
        {([
          ["query", "自由陣容/組合查詢", Search],
          ["matchup", "限/不限位置對位", Swords],
          ["gameorder", "全局BP局次演化", TrendingUp],
          ["bpresponse", "BP 條件反應鏈", GitBranch],
        ] as [Tab, string, React.ComponentType<any>][]).map(([k, label, Icon]) => (
          <div
            key={k}
            className={`tab ${tab === k ? "active" : ""}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={() => setTab(k)}
          >
            <Icon size={14} strokeWidth={1.75} /> {label}
          </div>
        ))}
      </div>

      {tab === "query" && <QueryLab meta={meta} />}
      {tab === "matchup" && <MatchupLab meta={meta} initHero={sp.get("hero") || "敖隐"} />}
      {tab === "gameorder" && <GameOrderLab meta={meta} />}
      {tab === "bpresponse" && <BpResponseLab meta={meta} />}
    </div>
  );
}

/* ================================ 1. 萬能自由查詢工作台 ================================ */
function QueryLab({ meta }: { meta: any }) {
  const [myHeroes, setMyHeroes] = useState<{ hero: string; lane: string }[]>([{ hero: "盾山", lane: "" }, { hero: "艾琳", lane: "" }]);
  const [oppHeroes, setOppHeroes] = useState<{ hero: string; lane: string }[]>([]);
  const [banned, setBanned] = useState<string[]>([]);
  const [addTarget, setAddTarget] = useState<"my" | "opp" | "ban">("my");
  const [addLane, setAddLane] = useState("");
  const [q, setQ] = useState("");
  const [side, setSide] = useState("");
  const [season, setSeason] = useState("");
  const [stage, setStage] = useState("");
  const [team, setTeam] = useState("");
  const [gMin, setGMin] = useState("");
  const [gMax, setGMax] = useState("");
  const [sameLaneOnly, setSameLaneOnly] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reqGenRef = useRef(0);
  const reqAbortRef = useRef<AbortController | null>(null);

  const run = async () => {
    reqAbortRef.current?.abort();
    const ac = new AbortController();
    reqAbortRef.current = ac;
    const myGen = ++reqGenRef.current;
    setBusy(true); setErr("");
    try {
      const r = await post("/api/research/query", {
        my_heroes: myHeroes,
        opp_heroes: oppHeroes,
        banned_heroes: banned,
        side: side || null,
        season: season || null,
        stage: stage || null,
        team: team || null,
        game_idx_min: gMin ? +gMin : null,
        game_idx_max: gMax ? +gMax : null,
        same_lane_only: sameLaneOnly,
        limit: 50,
      }, { signal: ac.signal });
      if (myGen === reqGenRef.current && !ac.signal.aborted) setRes(r);
    } catch (e: any) {
      if (myGen === reqGenRef.current && !ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "查詢失敗");
    } finally {
      if (myGen === reqGenRef.current) setBusy(false);
    }
  };

  useEffect(() => {
    run();
    return () => { reqAbortRef.current?.abort(); };
    /* eslint-disable-next-line */
  }, []);

  const heroes = meta?.heroes || [];
  const filtered = useMemo(() => {
    const kw = q.trim();
    if (!kw) return heroes;
    const kws = Array.from(new Set([kw, toSimplified(kw), toTraditional(kw)]));
    return heroes.filter((h: any) => kws.some(k => h.hero_name.includes(k) || (h.lane || "").includes(k)));
  }, [heroes, q]);

  const addHero = (name: string) => {
    if (addTarget === "my") {
      if (myHeroes.length < 5 && !myHeroes.some(x => x.hero === name)) setMyHeroes([...myHeroes, { hero: name, lane: addLane }]);
    } else if (addTarget === "opp") {
      if (oppHeroes.length < 5 && !oppHeroes.some(x => x.hero === name)) setOppHeroes([...oppHeroes, { hero: name, lane: addLane }]);
    } else {
      if (banned.length < 10 && !banned.includes(name)) setBanned([...banned, name]);
    }
  };

  return (
    <div>
      <div className="card">
        <div className="grid g3" style={{ marginBottom: 12 }}>
          <div>
            <div className="small mute2" style={{ marginBottom: 4 }}>我方必須包含（1–5 人，可選分路）</div>
            <div className="row" style={{ gap: 5, minHeight: 28 }}>
              {myHeroes.map(x => (
                <span key={x.hero} className="chip pick-b" style={{ gap: 5 }} onClick={() => setMyHeroes(myHeroes.filter(y => y.hero !== x.hero))}>
                  <HeroIcon name={x.hero} size={18} />{x.hero}{x.lane ? `(${x.lane})` : ""}
                  <X size={12} strokeWidth={2} />
                </span>
              ))}
              {!myHeroes.length && <span className="small mute2">未選</span>}
            </div>
          </div>
          <div>
            <div className="small mute2" style={{ marginBottom: 4 }}>對手必須包含（0–5 人，可選分路）</div>
            <div className="row" style={{ gap: 5, minHeight: 28 }}>
              {oppHeroes.map(x => (
                <span key={x.hero} className="chip pick-r" style={{ gap: 5 }} onClick={() => setOppHeroes(oppHeroes.filter(y => y.hero !== x.hero))}>
                  <HeroIcon name={x.hero} size={18} />{x.hero}{x.lane ? `(${x.lane})` : ""}
                  <X size={12} strokeWidth={2} />
                </span>
              ))}
              {!oppHeroes.length && <span className="small mute2">不限對手陣容</span>}
            </div>
          </div>
          <div>
            <div className="small mute2" style={{ marginBottom: 4 }}>本局必須被 Ban（可選）</div>
            <div className="row" style={{ gap: 5, minHeight: 28 }}>
              {banned.map(h => (
                <span key={h} className="chip ban sm" style={{ gap: 5 }} onClick={() => setBanned(banned.filter(x => x !== h))}>
                  <HeroIcon name={h} size={18} ban />{h}
                  <X size={12} strokeWidth={2} />
                </span>
              ))}
              {!banned.length && <span className="small mute2">不限</span>}
            </div>
          </div>
        </div>

        <div className="row" style={{ marginBottom: 10 }}>
          <select value={addTarget} onChange={e => setAddTarget(e.target.value as any)}>
            <option value="my">點英雄 → 加到我方</option>
            <option value="opp">點英雄 → 加到對手</option>
            <option value="ban">點英雄 → 加到必 Ban</option>
          </select>
          {addTarget !== "ban" && (
            <select value={addLane} onChange={e => setAddLane(e.target.value)}>
              {LANES.map(l => <option key={l || "any"} value={l}>{l ? `鎖定分路：${l}` : "不限分路"}</option>)}
            </select>
          )}
          <input placeholder="搜尋英雄 / 分路…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 150 }} />
          <label className="row small" style={{ gap: 5, cursor: "pointer" }}>
            <input type="checkbox" checked={sameLaneOnly} onChange={e => setSameLaneOnly(e.target.checked)} />
            限首位我方與對手同位置對位
          </label>
        </div>

        <div className="row" style={{ gap: 5, maxHeight: 130, overflowY: "auto", marginBottom: 12 }}>
          {filtered.map((h: any) => (
            <span key={h.hero_id} className="chip sm" style={{ gap: 5 }} title={h.lane || ""} onClick={() => addHero(h.hero_name)}>
              <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
            </span>
          ))}
        </div>

        <div className="row">
          <select value={side} onChange={e => setSide(e.target.value)}>
            <option value="">藍紅雙邊</option>
            <option value="B">只看我方在藍方</option>
            <option value="R">只看我方在紅方</option>
          </select>
          <SeasonMultiSelect seasons={meta?.seasons || []} value={season} onChange={setSeason} />
          <select value={stage} onChange={e => setStage(e.target.value)}>
            <option value="">全部階段</option>
            {(meta?.stages || []).map((s: any) => <option key={s.stage} value={s.stage}>{s.stage}</option>)}
          </select>
          <select value={team} onChange={e => setTeam(e.target.value)}>
            <option value="">全部戰隊</option>
            {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={gMin} onChange={e => setGMin(e.target.value)}>
            <option value="">局次起（不限）</option>
            {[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>從第 {n} 局起</option>)}
          </select>
          <select value={gMax} onChange={e => setGMax(e.target.value)}>
            <option value="">局次止（不限）</option>
            {[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>至第 {n} 局止</option>)}
          </select>
          <button className="btn btn-primary" disabled={busy} onClick={run}>
            <Search size={14} strokeWidth={1.75} /> {busy ? "查詢中…" : "執行查詢"}
          </button>
          <button className="btn btn-sm" onClick={() => { setMyHeroes([]); setOppHeroes([]); setBanned([]); setSeason(""); setTeam(""); setSide(""); setStage(""); setGMin(""); setGMax(""); setSameLaneOnly(false); }}>重置</button>
        </div>
        {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      </div>

      {res && (
        <>
          <div className="grid g3" style={{ marginBottom: 16 }}>
            <div className="stat">
              <div className="stat-label">命中樣本數</div>
              <div className="stat-value">{res.summary.games}</div>
              <div className="stat-sub">{res.summary.wins} 勝 {res.summary.losses} 負</div>
            </div>
            <div className="stat">
              <div className="stat-label">勝率（95% CI）</div>
              <div className="stat-value" style={{ color: (res.summary.winrate.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>
                {fmtPct(res.summary.winrate.rate)}
              </div>
              <div className="stat-sub">
                {fmtPct(res.summary.winrate.ci_low)}–{fmtPct(res.summary.winrate.ci_high)} · 收縮 {fmtPct(res.summary.winrate.shrunk)}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">藍 / 紅方勝率</div>
              <div className="stat-value" style={{ fontSize: 20 }}>
                <span style={{ color: "var(--blue)" }}>{fmtPct(res.summary.blue.winrate.rate)}</span>
                <span className="mute2"> / </span>
                <span style={{ color: "var(--red)" }}>{fmtPct(res.summary.red.winrate.rate)}</span>
              </div>
              <div className="stat-sub">藍 n={res.summary.blue.n} · 紅 n={res.summary.red.n}</div>
            </div>
          </div>

          <div className="grid g3" style={{ marginBottom: 16 }}>
            <div className="card mb0">
              <h3>最佳補位隊友（條件下）</h3>
              <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>隊友</th><th className="num">場</th><th className="num">勝率</th><th className="num">收縮</th></tr></thead>
                  <tbody>
                    {(res.best_teammates || []).map((r: any) => (
                      <tr key={r.hero_id}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                            <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                          </Link>
                        </td>
                        <td className="num">{r.n}</td>
                        <td className="num mono" style={{ color: (r.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.rate)}</td>
                        <td className="num small mute2">{fmtPct(r.shrunk)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card mb0">
              <h3 style={{ color: "var(--green)" }}>條件下最易打對手</h3>
              <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>對手</th><th className="num">場</th><th className="num">我方勝率</th></tr></thead>
                  <tbody>
                    {(res.opponents_best || []).map((r: any) => (
                      <tr key={r.hero_id}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                            <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                          </Link>
                        </td>
                        <td className="num">{r.n}</td>
                        <td className="num mono" style={{ color: "var(--green)" }}>{fmtPct(r.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card mb0">
              <h3 style={{ color: "var(--red)" }}>條件下最難打對手（剋星）</h3>
              <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>對手</th><th className="num">場</th><th className="num">我方勝率</th></tr></thead>
                  <tbody>
                    {(res.opponents_worst || []).map((r: any) => (
                      <tr key={r.hero_id}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                            <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                          </Link>
                        </td>
                        <td className="num">{r.n}</td>
                        <td className="num mono" style={{ color: "var(--red)" }}>{fmtPct(r.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>命中實戰對局（顯示前 {res.games.length} 筆）</h2>
            <div className="table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
              <table>
                <thead><tr><th>日期</th><th>局</th><th>我方</th><th>對手</th><th>我方陣容</th><th>對手陣容</th><th>結果</th><th></th></tr></thead>
                <tbody>
                  {(res.games || []).map((g: any, i: number) => (
                    <tr key={`${g.id}-${g.my_side}-${i}`}>
                      <td className="mono small">{g.date}</td>
                      <td className="small mute2">G{g.game_no}</td>
                      <td><span className={`pill ${g.my_side === "B" ? "pill-blue" : "pill-red"}`}>{g.my_team}</span></td>
                      <td className="small">{g.opp_team}</td>
                      <td className="small">
                        <div className="row" style={{ gap: 4 }}>
                          {g.my_picks.map((x: any) => (
                            <span key={x.hero} className="chip pick-b sm" style={{ gap: 4 }}>
                              <HeroIcon name={x.hero} size={16} />{x.hero}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="small mute2">
                        <div className="row" style={{ gap: 4 }}>
                          {g.opp_picks.map((x: any) => (
                            <span key={x.hero} className="chip pick-r sm" style={{ gap: 4 }}>
                              <HeroIcon name={x.hero} size={16} />{x.hero}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td><span className={`pill ${g.won ? "pill-green" : "pill-mute"}`}>{g.won ? "勝" : "負"}</span></td>
                      <td><Link to={`/matches/${g.id}`} className="small">回放</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!res.games.length && <div className="empty">沒有符合全部條件的實戰對局，請放寬篩選條件</div>}
          </div>
        </>
      )}
    </div>
  );
}

/* ================================ 2. 限/不限位置對位研究 ================================ */
function MatchupLab({ meta, initHero }: { meta: any; initHero: string }) {
  const [hero, setHero] = useState(initHero);
  const [mode, setMode] = useState<"same_lane" | "all" | "cross_lane">("same_lane");
  const [myLane, setMyLane] = useState("");
  const [oppLane, setOppLane] = useState("发育路");
  const [minN, setMinN] = useState(3);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!hero) return;
    const ac = new AbortController();
    const p = new URLSearchParams({ hero, mode, min_n: String(minN) });
    if (myLane) p.set("my_lane", myLane);
    if (mode === "cross_lane" && oppLane) p.set("opp_lane", oppLane);
    setErr("");
    get(`/api/research/matchup?${p}`, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setRes(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, [hero, mode, myLane, oppLane, minN]);

  const heroes = meta?.heroes || [];

  const renderTable = (rows: any[], colorVar: string) => (
    <div className="table-wrap" style={{ maxHeight: 460, overflowY: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>對手</th><th>分路</th><th className="num">場</th><th className="num">勝率</th>
            <th className="num">95% CI</th><th>可信度</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r: any) => (
            <tr key={r.vs_id}>
              <td>
                <Link to={`/heroes/${encodeURIComponent(r.vs_name)}`} className="hero-inline">
                  <HeroIcon id={r.vs_id} name={r.vs_name} size={24} /><b>{r.vs_name}</b>
                </Link>
              </td>
              <td className="small mute2">{r.vs_lane || "—"}</td>
              <td className="num">{r.n}</td>
              <td className="num mono" style={{ color: colorVar }}>{fmtPct(r.rate)}</td>
              <td className="num small mute2">{fmtPct(r.ci_low)}–{fmtPct(r.ci_high)}</td>
              <td><span className={`pill ${confClass(r.confidence)}`}>{confCN[r.confidence]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div className="card">
        <div className="row">
          <select value={hero} onChange={e => { setHero(e.target.value); setMyLane(""); }}>
            {heroes.map((h: any) => <option key={h.hero_id} value={h.hero_name}>{h.hero_name}（{h.lane || "—"}）</option>)}
          </select>
          <select value={mode} onChange={e => setMode(e.target.value as any)}>
            <option value="same_lane">限同位置對位（同路對線，如射vs射/野vs野）</option>
            <option value="all">不限位置克制（全局對面出現即統計）</option>
            <option value="cross_lane">指定對手分路跨路克制</option>
          </select>
          {res?.my_lanes_played?.length > 1 && (
            <select value={myLane} onChange={e => setMyLane(e.target.value)}>
              <option value="">我方全部打過的分路</option>
              {res.my_lanes_played.map((x: any) => <option key={x.lane} value={x.lane}>只看我打 {x.lane} ({x.n}場)</option>)}
            </select>
          )}
          {mode === "cross_lane" && (
            <select value={oppLane} onChange={e => setOppLane(e.target.value)}>
              {LANES.filter(Boolean).map(l => <option key={l} value={l}>只看對面 {l}</option>)}
            </select>
          )}
          <MinGamesInput value={minN} onChange={setMinN} presets={[2, 3, 5, 10]} min={1} />
          {res && (
            <button className="btn btn-sm" onClick={() => downloadCsv(
              `kpl_matchup_${res.hero}_${mode}.csv`,
              ["英雄", "對手", "對手分路", "場次", "勝率", "收縮勝率"],
              (res.all_rows || []).map((r: any) => [res.hero, r.vs_name, r.vs_lane || "", r.n, fmtPct(r.rate), fmtPct(r.shrunk)]),
            )}>
              <Download size={13} strokeWidth={1.75} /> CSV
            </button>
          )}
        </div>
        {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      </div>

      {res && (
        <div className="grid g2">
          <div className="card">
            <h2 style={{ color: "var(--green)" }}>{res.hero} 最佔優對位（{mode === "same_lane" ? "同路" : mode === "cross_lane" ? `對${oppLane}` : "全局"}）</h2>
            {res.best.length ? renderTable(res.best, "var(--green)") : <div className="empty">樣本不足，請調低最低場次</div>}
          </div>
          <div className="card">
            <h2 style={{ color: "var(--red)" }}>{res.hero} 最難打對位（剋星）</h2>
            {res.worst.length ? renderTable(res.worst, "var(--red)") : <div className="empty">樣本不足</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ================================ 3. 全局 BP 局次演化 ================================ */
function GameOrderLab({ meta }: { meta: any }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    setErr("");
    get("/api/research/game-order", { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setData(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, []);
  if (err) return <div className="error-box">{err}</div>;
  if (!data) return <div className="loading"><span className="spinner" /></div>;

  const roundOpt = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    legend: { textStyle: { color: "#a6b2c2" }, top: 0 },
    grid: { left: 10, right: 16, top: 32, bottom: 8, containLabel: true },
    xAxis: { type: "category", data: data.by_game_no.map((x: any) => `第 ${x.game_no} 局 (n=${x.games})`), ...darkAxis },
    yAxis: [
      { type: "value", name: "藍方勝率", min: 0.3, max: 0.8, ...darkAxis, axisLabel: { color: "#8694a8", formatter: (v: number) => `${Math.round(v * 100)}%` } },
    ],
    series: [
      { name: "藍方勝率", type: "bar", data: data.by_game_no.map((x: any) => x.blue_winrate.rate), itemStyle: { color: "#3b82f6", borderRadius: [4, 4, 0, 0] }, barWidth: "45%" },
    ],
  };

  return (
    <div>
      <div className="card">
        <h2>BO 系列各局次（G1 → G7）藍方勝率演化</h2>
        <Chart option={roundOpt} height={270} />
      </div>
      <div className="grid g2">
        <div className="card">
          <h2 style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Layers size={16} strokeWidth={1.75} color="var(--accent)" /> 深局底牌英雄（G4–G7 佔比最高）
          </h2>
          <div className="muted small" style={{ marginBottom: 8 }}>常被戰隊留作 BO5/BO7 後半段決勝局的秘密武器</div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>英雄</th><th className="num">深局場</th><th className="num">深局佔比</th><th className="num">深局勝率</th></tr></thead>
              <tbody>
                {data.deep_specialists.map((r: any) => (
                  <tr key={r.hero_id}>
                    <td>
                      <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                        <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                      </Link>
                    </td>
                    <td className="num">{r.deep_n}/{r.total}</td>
                    <td className="num mono">{fmtPct(r.deep_share)}</td>
                    <td className="num mono" style={{ color: (r.deep_winrate.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.deep_winrate.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h2 style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Flame size={16} strokeWidth={1.75} color="var(--red)" /> 首發核心英雄（G1–G2 搶奪最兇）
          </h2>
          <div className="muted small" style={{ marginBottom: 8 }}>系列賽開局前兩局最常優先消耗的版本核心</div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>英雄</th><th className="num">前兩局</th><th className="num">佔比</th><th className="num">前兩局勝率</th></tr></thead>
              <tbody>
                {data.early_staples.map((r: any) => (
                  <tr key={r.hero_id}>
                    <td>
                      <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                        <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                      </Link>
                    </td>
                    <td className="num">{r.early_n}/{r.total}</td>
                    <td className="num mono">{fmtPct(r.early_share)}</td>
                    <td className="num mono" style={{ color: (r.early_winrate.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.early_winrate.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================ 5. BP 條件反應鏈 ================================ */
function BpResponseLab({ meta }: { meta: any }) {
  const [hero, setHero] = useState("敖隐");
  const [trigger, setTrigger] = useState<"pick" | "ban">("pick");
  const [resp, setResp] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!hero) return;
    const ac = new AbortController();
    setErr("");
    get(`/api/research/bp-response?hero=${encodeURIComponent(hero)}&trigger=${trigger}`, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setResp(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, [hero, trigger]);

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ marginBottom: 2, display: "flex", alignItems: "center", gap: 6 }}>
              <GitBranch size={16} strokeWidth={1.75} color="var(--accent)" /> BP 條件反應鏈（對手出招 → 我方最常回應）
            </h2>
            <div className="muted small">基於有 BP 時序的對局，查對手 Pick 或 Ban 指定英雄後，我方後續最常回應什麼</div>
          </div>
          <div className="row">
            <select value={hero} onChange={e => setHero(e.target.value)}>
              {(meta?.heroes || []).map((h: any) => <option key={h.hero_id} value={h.hero_name}>{h.hero_name}</option>)}
            </select>
            <select value={trigger} onChange={e => setTrigger(e.target.value as any)}>
              <option value="pick">當對手 Pick 了它</option>
              <option value="ban">當對手 Ban 了它</option>
            </select>
          </div>
        </div>
        {err && <div className="error-box" style={{ marginTop: 8 }}>{err}</div>}
        {resp && (
          <div className="grid g2">
            <div>
              <h3 style={{ color: "var(--blue)" }}>我方後續最常回應 Pick（觸發 {resp.triggered_games} 局）</h3>
              <div className="table-wrap" style={{ maxHeight: 360, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>回應英雄</th><th className="num">次數</th><th className="num">回應率</th><th className="num">我方勝率</th></tr></thead>
                  <tbody>
                    {resp.response_picks.map((r: any) => (
                      <tr key={r.hero_id}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                            <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                          </Link>
                        </td>
                        <td className="num">{r.n}</td>
                        <td className="num small">{fmtPct(r.freq)}</td>
                        <td className="num mono" style={{ color: (r.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h3 style={{ color: "var(--red)" }}>我方後續最常回應 Ban</h3>
              <div className="table-wrap" style={{ maxHeight: 360, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>回應 Ban</th><th className="num">次數</th><th className="num">回應率</th><th className="num">我方勝率</th></tr></thead>
                  <tbody>
                    {resp.response_bans.map((r: any) => (
                      <tr key={r.hero_id}>
                        <td>
                          <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                            <HeroIcon id={r.hero_id} name={r.hero} size={22} /><span>{r.hero}</span>
                          </Link>
                        </td>
                        <td className="num">{r.n}</td>
                        <td className="num small">{fmtPct(r.freq)}</td>
                        <td className="num mono" style={{ color: (r.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
