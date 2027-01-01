import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, FileText, Scale, Search } from "lucide-react";
import { get, post, fmtPct, fmtNum, confCN, confClass } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { HeroIcon } from "../HeroIcon";
import MinGamesInput from "../components/MinGamesInput";
import RosterPicker, { EMPTY_ROSTER, getTeamDefaultRoster, toApiPlayers, useRosters, useTeamRosterState } from "../components/RosterPicker";
import { KPL_LANES, LaneIcon, normalizeLaneKey } from "../components/TeamBadge";
import { toSimplified, toTraditional } from "../locale";
import "../components/creativeFeatures.css";

type Tab = "synergy" | "counter" | "tiers" | "bporder" | "h2h";

export default function Analysis() {
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    if (sp.get("h2hA") || sp.get("h2hB")) return "h2h";
    const t = sp.get("tab") as Tab | null;
    if (t && ["synergy", "counter", "tiers", "bporder", "h2h"].includes(t)) return t;
    return "synergy";
  });
  if (sp.get("tab") === "lineup") {
    const nextSp = new URLSearchParams(sp);
    nextSp.delete("tab");
    const qs = nextSp.toString();
    return <Navigate to={qs ? `/lineup-predict?${qs}` : "/lineup-predict"} replace />;
  }
  return (
    <div>
      <h1 style={{ marginBottom: 4 }}>進階分析</h1>
      <div className="muted small" style={{ marginBottom: 14 }}>
        協同網絡、克制矩陣、梯隊強度、BP 流向、賽前對比
      </div>
      <div className="tabs tabs-scroll">
        {([["synergy", "協同組合"], ["counter", "克制矩陣"],
           ["tiers", "版本梯隊"], ["bporder", "BP 流向"], ["h2h", "賽前對比"]] as [Tab, string][]).map(([k, l]) => (
          <div key={k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</div>
        ))}
      </div>
      {tab === "synergy" && <Synergy />}
      {tab === "counter" && <Counter />}
      {tab === "tiers" && <Tiers />}
      {tab === "bporder" && <BpOrder />}
      {tab === "h2h" && <H2H a={sp.get("h2hA") || ""} b={sp.get("h2hB") || ""} />}
    </div>
  );
}

/* ---------------- 協同 ---------------- */
function Synergy() {
  const [rows, setRows] = useState<any[]>([]);
  const [mode, setMode] = useState<"pair" | "triple">("pair");
  const [minN, setMinN] = useState(5);
  const [q, setQ] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    const url = mode === "pair" ? `/api/synergy?min_n=${minN}&limit=100` : `/api/triples?min_n=${minN}&limit=100`;
    get(url, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setRows(d.rows || []); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setRows([]); });
    return () => ac.abort();
  }, [mode, minN]);

  const shown = useMemo(() => {
    const s = q.trim();
    if (!s) return rows;
    const kws = Array.from(new Set([s, toSimplified(s), toTraditional(s)]));
    return rows.filter(r => {
      const names = mode === "pair" ? [r.hero_a_name, r.hero_b_name] : (r.heroes || []);
      return names.some((n: string) => n && kws.some(k => n.includes(k)));
    });
  }, [rows, mode, q]);

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <h2 style={{ marginBottom: 0 }}>{mode === "pair" ? "雙人協同榜" : "三人組合榜"}（{shown.length}）</h2>
        <div className="row">
          <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
            <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
            <input placeholder="篩選英雄（繁/簡）…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 152, paddingLeft: 26, fontSize: 12.5 }} />
          </div>
          <select value={mode} onChange={e => setMode(e.target.value as any)}>
            <option value="pair">雙人組合</option>
            <option value="triple">三人組合</option>
          </select>
          <MinGamesInput value={minN} onChange={setMinN} presets={[3, 5, 10, 20]} min={1} />
        </div>
      </div>
      <div className="muted small" style={{ marginBottom: 10 }}>
        已依出場樣本數進行穩健加權排序，避免小樣本偶然全勝高估；點擊「試陣」可直接送入陣容勝率預測
      </div>
      <div className="table-wrap" style={{ maxHeight: 560, overflowY: "auto" }}>
        <table>
          <thead>
            <tr><th className="num">#</th><th>{mode === "pair" ? "組合" : "三人組合"}</th>
              <th className="num">場次</th><th className="num">勝</th><th className="num">勝率</th>
              <th className="num">95% CI</th><th className="num">收縮勝率</th><th>可信度</th><th>操作</th></tr>
          </thead>
          <tbody>
            {shown.map((r, i) => {
              const comboNames = mode === "pair" ? [r.hero_a_name, r.hero_b_name] : (r.heroes || []);
              const tryUrl = `/lineup-predict?blue=${encodeURIComponent(comboNames.filter(Boolean).join(","))}`;
              return (
              <tr key={i}>
                <td className="num mute2">{i + 1}</td>
                <td>
                  {mode === "pair" ? (
                    <span className="row" style={{ gap: 6, flexWrap: "nowrap", whiteSpace: "nowrap" }}>
                      <Link to={`/heroes/${encodeURIComponent(r.hero_a_name)}`} className="hero-inline">
                        <HeroIcon id={r.hero_a} name={r.hero_a_name} size={22} /><span>{r.hero_a_name}</span>
                      </Link>
                      <span className="mute2">+</span>
                      <Link to={`/heroes/${encodeURIComponent(r.hero_b_name)}`} className="hero-inline">
                        <HeroIcon id={r.hero_b} name={r.hero_b_name} size={22} /><span>{r.hero_b_name}</span>
                      </Link>
                    </span>
                  ) : (
                    <span className="row" style={{ gap: 6, flexWrap: "nowrap", whiteSpace: "nowrap" }}>
                      {(r.heroes || []).map((hn: string, hi: number) => (
                        <React.Fragment key={hn}>
                          {hi > 0 && <span className="mute2">+</span>}
                          <Link to={`/heroes/${encodeURIComponent(hn)}`} className="hero-inline">
                            <HeroIcon name={hn} size={20} /><span>{hn}</span>
                          </Link>
                        </React.Fragment>
                      ))}
                    </span>
                  )}
                </td>
                <td className="num">{r.n}</td>
                <td className="num">{r.k}</td>
                <td className="num mono" style={{ color: (r.rate ?? 0) > 0.5 ? "var(--green)" : "var(--red)" }}>{fmtPct(r.rate)}</td>
                <td className="num small mute2">{fmtPct(r.ci_low)}–{fmtPct(r.ci_high)}</td>
                <td className="num mono">{fmtPct(r.shrunk)}</td>
                <td><span className={`pill ${confClass(r.confidence)}`}>{confCN[r.confidence]}</span></td>
                <td><Link to={tryUrl} className="wr-action-link"><Scale size={11} strokeWidth={1.75} /> 試陣</Link></td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- 克制矩陣 ---------------- */
function Counter() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [top, setTop] = useState(25);
  const [minN, setMinN] = useState(5);
  const [focusHero, setFocusHero] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    setErr("");
    get(`/api/counter?min_n=${minN}`, { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setData(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") { setData(null); setErr(e.message || "載入失敗"); } });
    return () => ac.abort();
  }, [minN]);

  const { matrix, names, nameOf, focusStats } = useMemo(() => {
    if (!data) return { matrix: [], names: [], nameOf: {} as Record<number, string>, focusStats: null as null | { best: any[]; worst: any[] } };
    const cellMap: Record<string, any> = {};
    (data.cells || []).forEach((c: any) => { cellMap[`${c.hero}-${c.vs}`] = c; });
    const degree: Record<number, number> = {};
    (data.cells || []).forEach((c: any) => {
      degree[c.hero] = (degree[c.hero] || 0) + 1;
      degree[c.vs] = (degree[c.vs] || 0) + 1;
    });
    const ids = Object.entries(degree).sort((a, b) => b[1] - a[1]).slice(0, top).map(([id]) => +id);
    const nm: Record<number, string> = {};
    (data.heroes || []).forEach((h: any) => { nm[h.id] = h.name; });
    const m = ids.map((y, yi) => ids.map((x, xi) => {
      const c = cellMap[`${y}-${x}`];
      return c ? [xi, yi, c.rate, c.n] : [xi, yi, "-", 0];
    })).flat();
    let fs: null | { best: any[]; worst: any[] } = null;
    if (focusHero) {
      const target = (data.heroes || []).find((h: any) => h.name === focusHero);
      if (target) {
        const list = (data.cells || []).filter((c: any) => c.hero === target.id && c.rate != null);
        fs = {
          best: list.slice().sort((a: any, b: any) => b.rate - a.rate || b.n - a.n).slice(0, 5),
          worst: list.slice().sort((a: any, b: any) => a.rate - b.rate || b.n - a.n).slice(0, 5),
        };
      }
    }
    return { matrix: m, names: ids.map(id => nm[id] || String(id)), nameOf: nm, focusStats: fs };
  }, [data, top, focusHero]);

  if (err) return <div className="error-box">{err}</div>;
  if (!data) return <div className="loading"><span className="spinner" /></div>;

  const option = {
    tooltip: {
      ...tooltipStyle,
      formatter: (p: any) => {
        const [xi, yi, v, n] = p.data;
        return `${names[yi]} 對陣 ${names[xi]}<br/>勝率 ${v === null || v === "-" ? "無資料" : (v * 100).toFixed(1) + "%"}（n=${n}）`;
      },
    },
    grid: { left: 90, right: 20, top: 20, bottom: 80 },
    xAxis: { type: "category", data: names, ...darkAxis, axisLabel: { color: "#8694a8", fontSize: 10, rotate: 60 } },
    yAxis: { type: "category", data: names, ...darkAxis, axisLabel: { color: "#8694a8", fontSize: 10 } },
    visualMap: {
      dimension: 2,
      min: 0.3, max: 0.7, calculable: true, orient: "horizontal", left: "center", bottom: 0,
      textStyle: { color: "#a6b2c2", fontSize: 11 },
      text: ["藍方/上方高勝率 (70%)", "被克制 (30%)"],
      inRange: { color: ["#f04e64", "#1a212c", "#3b82f6"] },
    },
    series: [{
      type: "heatmap", data: matrix,
      progressive: 2000,
      emphasis: { itemStyle: { borderColor: "#fff", borderWidth: 1 } },
    }],
  };

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <h2 style={{ marginBottom: 0 }}>英雄克制熱力圖</h2>
        <div className="row">
          <select value={focusHero} onChange={e => setFocusHero(e.target.value)} style={{ minWidth: 140 }}>
            <option value="">鎖定焦點英雄查詢…</option>
            {(data.heroes || []).map((h: any) => <option key={h.id} value={h.name}>{h.name}</option>)}
          </select>
          <MinGamesInput value={minN} onChange={setMinN} presets={[3, 5, 10, 20]} min={1} />
          <span className="small mute2">顯示</span>
          <select value={top} onChange={e => setTop(+e.target.value)}>
            <option value={15}>Top 15</option>
            <option value={25}>Top 25</option>
            <option value={40}>Top 40</option>
          </select>
        </div>
      </div>
      {focusHero && focusStats && (
        <div className="wr-bp-sides" style={{ marginBottom: 12 }}>
          <div className="wr-tactic-col">
            <div className="wr-tactic-title"><span style={{ color: "var(--green)" }}>{focusHero} 最佔優對手（n≥{minN}）</span></div>
            {focusStats.best.map((c: any) => {
              const vsName = nameOf[c.vs] || String(c.vs);
              return (
                <div key={c.vs} className="wr-tactic-row">
                  <Link to={`/heroes/${encodeURIComponent(vsName)}`} className="hero-inline small">
                    <HeroIcon id={c.vs} name={vsName} size={20} /><span>{vsName}</span>
                  </Link>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="mono small" style={{ color: "var(--green)" }}>{fmtPct(c.rate)}</span>
                    <span className="small mute2">n={c.n}</span>
                    <Link to={`/lineup-predict?blue=${encodeURIComponent(focusHero)}&red=${encodeURIComponent(vsName)}`} className="wr-action-link">試陣</Link>
                  </div>
                </div>
              );
            })}
            {!focusStats.best.length && <span className="small mute2">無滿足 n≥{minN} 的對手記錄</span>}
          </div>
          <div className="wr-tactic-col">
            <div className="wr-tactic-title"><span style={{ color: "var(--red)" }}>{focusHero} 最難打對手（n≥{minN}）</span></div>
            {focusStats.worst.map((c: any) => {
              const vsName = nameOf[c.vs] || String(c.vs);
              return (
                <div key={c.vs} className="wr-tactic-row">
                  <Link to={`/heroes/${encodeURIComponent(vsName)}`} className="hero-inline small">
                    <HeroIcon id={c.vs} name={vsName} size={20} /><span>{vsName}</span>
                  </Link>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="mono small" style={{ color: "var(--red)" }}>{fmtPct(c.rate)}</span>
                    <span className="small mute2">n={c.n}</span>
                    <Link to={`/lineup-predict?blue=${encodeURIComponent(vsName)}&red=${encodeURIComponent(focusHero)}`} className="wr-action-link">反制</Link>
                  </div>
                </div>
              );
            })}
            {!focusStats.worst.length && <span className="small mute2">無滿足 n≥{minN} 的對手記錄</span>}
          </div>
        </div>
      )}
      <div className="muted small" style={{ marginBottom: 8 }}>
        縱軸英雄在場時，對上橫軸英雄的勝率（藍 &gt; 50% 佔優，紅 &lt; 50% 劣勢）。只用同場次數 ≥{minN} 的組合。
      </div>
      <Chart option={option} height={Math.max(420, top * 22)} />
    </div>
  );
}

/* ---------------- 梯隊 ---------------- */
function Tiers() {
  const [rows, setRows] = useState<any[]>([]);
  const [tier, setTier] = useState("");
  const [lane, setLane] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => { get("/api/predict/hero-strength").then(d => setRows(d.rows)).catch(() => {}); }, []);

  const shown = useMemo(() => {
    const s = q.trim();
    const kws = s ? Array.from(new Set([s, toSimplified(s), toTraditional(s)])) : [];
    return rows.filter(r => {
      if (tier && r.tier !== tier) return false;
      if (lane) {
        const lanes: string[] = (r.lanes && r.lanes.length ? r.lanes : r.roles) || [];
        if (!lanes.some(l => normalizeLaneKey(l) === lane)) return false;
      }
      if (kws.length && !kws.some(k => (r.name || "").includes(k))) return false;
      return true;
    });
  }, [rows, tier, lane, q]);

  const chartRows = shown.slice(0, 60);
  const option = {
    tooltip: { ...tooltipStyle, trigger: "axis" },
    grid: { left: 8, right: 16, top: 20, bottom: 60, containLabel: true },
    xAxis: { type: "category", data: chartRows.map(r => r.name), ...darkAxis,
             axisLabel: { color: "#8694a8", fontSize: 10, rotate: 60 } },
    yAxis: { type: "value", name: "強度", ...darkAxis },
    series: [{
      type: "bar", data: chartRows.map(r => r.strength), barWidth: "62%",
      itemStyle: {
        borderRadius: [3, 3, 0, 0],
        color: (p: any) => {
          const v = p.value;
          return v >= 63 ? "#f04e64" : v >= 57 ? "#e5a93c" : v >= 51 ? "#3b82f6" : v >= 45 ? "#22b573" : "#8694a8";
        },
      },
    }],
  };

  return (
    <div>
      <div className="card">
        <h2>版本梯隊強度（{lane ? `${lane} · ` : ""}Top {chartRows.length}）</h2>
        <div className="muted small" style={{ marginBottom: 8 }}>
          結合近期賽場表現與 BP 優先度綜合評估的英雄強度指標，50 = 聯盟平均
        </div>
        <Chart option={option} height={340} />
      </div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10, gap: 8 }}>
          <h2 style={{ marginBottom: 0 }}>完整梯隊表（{shown.length}）</h2>
          <div className="row" style={{ gap: 6 }}>
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
              <input placeholder="搜尋英雄…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 132, paddingLeft: 26, fontSize: 12.5 }} />
            </div>
            {["", "T0", "T1", "T2", "T3", "T4"].map(t => (
              <span key={t || "all"} className={`chip ${tier === t ? "sel" : ""}`} onClick={() => setTier(t)}>
                {t || "全部"}
              </span>
            ))}
          </div>
        </div>
        <div className="row" style={{ gap: 5, marginBottom: 10 }}>
          <span className={`chip sm ${lane === "" ? "sel" : ""}`} onClick={() => setLane("")}>全部分路</span>
          {KPL_LANES.map(l => (
            <span key={l.key} className={`chip sm ${lane === l.key ? "sel" : ""}`}
                  style={{ gap: 4 }} onClick={() => setLane(lane === l.key ? "" : l.key)}>
              <LaneIcon lane={l.key} size={13} />{l.short}
            </span>
          ))}
        </div>
        <div className="table-wrap" style={{ maxHeight: 560, overflowY: "auto" }}>
          <table>
            <thead><tr><th className="num">#</th><th>英雄</th><th>梯隊</th><th className="num">強度</th>
              <th className="num">出場</th><th className="num">Ban</th><th className="num">出場+Ban</th>
              <th className="num">勝率</th><th>分路</th></tr></thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.name}>
                  <td className="num mute2">{r.rank}</td>
                  <td>
                    <Link to={`/heroes/${encodeURIComponent(r.name)}`} className="hero-inline">
                      <HeroIcon name={r.name} size={26} />
                      <b>{r.name}</b>
                    </Link>
                  </td>
                  <td><span className={tier && false ? "" : `tier tier-${r.tier}`}>{r.tier}</span></td>
                  <td className="num mono">{fmtNum(r.strength, 1)}</td>
                  <td className="num small">{r.pick ?? fmtNum(r.n, 1)}</td>
                  <td className="num small">{r.ban ?? fmtNum(r.ban_n, 1)}</td>
                  <td className="num small">{fmtPct(r.presence)}</td>
                  <td className="num small">{fmtPct(r.winrate_raw ?? r.winrate)}</td>
                  <td className="small mute2" style={{ whiteSpace: "nowrap" }}>{((r.lanes && r.lanes.length ? r.lanes : r.roles) || []).join(" / ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ---------------- BP 流向 ---------------- */
function BpOrder() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [phase, setPhase] = useState<"all" | "b1" | "p1" | "b2" | "p2">("all");
  useEffect(() => {
    const ac = new AbortController();
    get("/api/bp/order", { signal: ac.signal })
      .then(d => { if (!ac.signal.aborted) setData(d); })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); });
    return () => ac.abort();
  }, []);
  if (err) return <div className="error-box">{err}</div>;
  if (!data) return <div className="loading"><span className="spinner" /></div>;

  const shownSteps = (data.steps || []).filter((s: any) => {
    if (phase === "b1") return s.hand >= 1 && s.hand <= 4;
    if (phase === "p1") return s.hand >= 5 && s.hand <= 10;
    if (phase === "b2") return s.hand >= 11 && s.hand <= 16;
    if (phase === "p2") return s.hand >= 17 && s.hand <= 20;
    return true;
  });

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h2 style={{ marginBottom: 0 }}>標準 KPL 20 步 BP 序列</h2>
          <div className="row">
            {([["all", "全部 20 手"], ["b1", "一輪 Ban (1-4)"], ["p1", "一輪 Pick (5-10)"],
               ["b2", "二輪 Ban (11-16)"], ["p2", "二輪 Pick (17-20)"]] as const).map(([k, l]) => (
              <span key={k} className={`chip sm ${phase === k ? "sel" : ""}`} onClick={() => setPhase(k)}>{l}</span>
            ))}
          </div>
        </div>
        <div className="muted small" style={{ marginBottom: 10 }}>
          標準 20 手 BP 時序（依全庫完整時序對局反推）：4 藍紅 Ban → 6 Pick → 6 Ban → 4 Pick
        </div>
        <div className="bp-line">
          {data.steps.map((s: any) => (
            <span key={s.hand} className={`bp-step ${s.kind === "ban" ? "done-ban" : s.side === "B" ? "done-b" : "done-r"}`}>
              {s.hand}
            </span>
          ))}
        </div>
      </div>
      <div className="grid g2">
        {shownSteps.map((s: any) => (
          <div className="card card-tight" key={s.hand}>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <b>第 {s.hand} 手 · {s.kind === "ban" ? "Ban" : "Pick"} · {s.side === "B" ? "藍方" : "紅方"}</b>
            </div>
            <div className="row" style={{ gap: 5 }}>
              {(s.rows || []).slice(0, 8).map((r: any) => (
                <Link key={r.hero} to={`/heroes/${encodeURIComponent(r.hero)}`}
                      className={`chip sm ${s.kind === "ban" ? "ban" : s.side === "B" ? "pick-b" : "pick-r"}`}
                      style={{ gap: 5 }}>
                  <HeroIcon id={r.hero_id} name={r.hero} size={18} ban={s.kind === "ban"} />
                  {r.hero} ×{r.n}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 賽前對比 ---------------- */
function H2H({ a, b }: { a: string; b: string }) {
  const [teams, setTeams] = useState<any[]>([]);
  const { rosters } = useRosters();
  const {
    blueTeam: ta, setBlueTeam: setTa, setBlueTeamRaw: setTaRaw,
    redTeam: tb, setRedTeam: setTb, setRedTeamRaw: setTbRaw,
    rosterEnabled, setRosterEnabled, setRosterEnabledRaw, manualOffRef,
    bluePlayers, setBluePlayers,
    redPlayers, setRedPlayers,
    swapTeamRosters,
  } = useTeamRosterState(rosters, a, b);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reqGenRef = useRef(0);
  const reqAbortRef = useRef<AbortController | null>(null);
  const lastAutoSigRef = useRef("");

  useEffect(() => {
    const ac = new AbortController();
    get("/api/teams", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setTeams(d.rows); }).catch(() => {});
    return () => {
      ac.abort();
      reqAbortRef.current?.abort();
    };
  }, []);

  const run = async (
    x: string, y: string,
    bp = bluePlayers, rp = redPlayers, useRoster = rosterEnabled,
  ) => {
    if (!x || !y) return;
    reqAbortRef.current?.abort();
    const ac = new AbortController();
    reqAbortRef.current = ac;
    const myGen = ++reqGenRef.current;
    setBusy(true); setErr("");
    const bpPayload = useRoster ? toApiPlayers(bp) : null;
    const rpPayload = useRoster ? toApiPlayers(rp) : null;
    try {
      const r = await post("/api/predict/matchup", {
        team_a: x,
        team_b: y,
        ...(bpPayload ? { blue_players: bpPayload } : {}),
        ...(rpPayload ? { red_players: rpPayload } : {}),
      }, { signal: ac.signal });
      if (myGen === reqGenRef.current && !ac.signal.aborted) setRes(r);
    } catch (e: any) {
      if (myGen === reqGenRef.current && !ac.signal.aborted && e?.name !== "AbortError") setErr(e.message);
    } finally {
      if (reqAbortRef.current === ac) reqAbortRef.current = null;
      if (myGen === reqGenRef.current && !ac.signal.aborted) setBusy(false);
    }
  };

  useEffect(() => {
    if (!a || !b) return;
    const pa = rosters ? getTeamDefaultRoster(rosters, a) : [...EMPTY_ROSTER];
    const pb = rosters ? getTeamDefaultRoster(rosters, b) : [...EMPTY_ROSTER];
    const useR = !manualOffRef.current && (pa.some(Boolean) || pb.some(Boolean));
    const sig = `${a}|${b}|${rosters ? "1" : "0"}|${useR ? "1" : "0"}`;
    if (lastAutoSigRef.current === sig) return;
    lastAutoSigRef.current = sig;
    setTaRaw(a);
    setTbRaw(b);
    setBluePlayers(pa);
    setRedPlayers(pb);
    setRosterEnabledRaw(useR);
    run(a, b, pa, pb, useR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, rosters]);

  return (
    <div>
      <div className="card">
        <div className="row">
          <select value={ta} onChange={e => setTa(e.target.value)} style={{ minWidth: 150 }}>
            <option value="">藍方戰隊…</option>
            {teams.map(t => <option key={t.team} value={t.team}>{t.team}</option>)}
          </select>
          <button className="btn btn-sm" title="互換藍紅戰隊" disabled={!ta && !tb} onClick={() => {
            const na = tb; const nb = ta;
            const nbp = [...redPlayers]; const nrp = [...bluePlayers];
            swapTeamRosters();
            if (res && na && nb) run(na, nb, nbp, nrp, rosterEnabled);
          }}>
            <ArrowLeftRight size={13} strokeWidth={1.75} />
          </button>
          <select value={tb} onChange={e => setTb(e.target.value)} style={{ minWidth: 150 }}>
            <option value="">紅方戰隊…</option>
            {teams.map(t => <option key={t.team} value={t.team}>{t.team}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" disabled={busy || !ta || !tb} onClick={() => run(ta, tb)}>
            {busy ? "計算中…" : "賽前預估"}
          </button>
          {ta && tb && ta !== tb && (
            <>
              <Link to={`/advisor?tab=report&a=${encodeURIComponent(ta)}&b=${encodeURIComponent(tb)}`} className="btn btn-sm">
                <FileText size={13} strokeWidth={1.75} /> 完整賽前報告
              </Link>
              <Link to={`/side-predict?loser=${encodeURIComponent(ta)}&winner=${encodeURIComponent(tb)}`} className="btn btn-sm">
                <ArrowLeftRight size={13} strokeWidth={1.75} /> 敗方選邊預測
              </Link>
            </>
          )}
        </div>
        <RosterPicker
          rosters={rosters}
          blueTeam={ta}
          redTeam={tb}
          bluePlayers={bluePlayers}
          redPlayers={redPlayers}
          onBluePlayersChange={setBluePlayers}
          onRedPlayersChange={setRedPlayers}
          enabled={rosterEnabled}
          onEnabledChange={setRosterEnabled}
          title="首發 5 人選手因素（賽前對比）"
          subtitle="選戰隊自動帶入最新 5 路首發，可隨時替換或清空"
          disabled={busy}
          style={{ marginTop: 10 }}
        />
        {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      </div>

      {res && (
        <>
          <div className="card">
            <h2>{res.team_a || ta} vs {res.team_b || tb}</h2>
            <div className="stat" style={{ marginBottom: 12 }}>
              <div className="stat-label">KPL 對陣綜合勝率預估</div>
              <div className="stat-value" style={{ fontSize: 30, color: "var(--blue)" }}>
                {fmtPct(res.blue_winrate)}
                <span className="muted" style={{ fontSize: 14, marginLeft: 8 }}>藍方</span>
              </div>
              <div className="winrate-bar" style={{ marginTop: 8 }}>
                <div className="b" style={{ width: `${(res.blue_winrate || 0.5) * 100}%` }} />
                <div className="r" style={{ flex: 1 }} />
              </div>
              <div className="stat-sub" style={{ marginTop: 6 }}>
                {res.basis === "proxy_top5" ? "未指定陣容 → 以兩隊常用核心陣容作參考，主要反映戰隊近況與整體差距" : "已按雙方指定陣容評估"}
              </div>
            </div>
            {res.insights?.length > 0 && (
              <div className="stack">
                {res.insights.map((ins: any, i: number) => (
                  <div key={i} className="row-between small" style={{ padding: "8px 12px", background: "var(--bg-soft)", borderRadius: 8 }}>
                    <span><b>{ins.dimension}</b>：{ins.summary}</span>
                    <span className={`pill ${ins.edge.startsWith("blue") ? "pill-blue" : ins.edge.startsWith("red") ? "pill-red" : "pill-mute"}`}>
                      {ins.edge.startsWith("blue") ? "藍佔優" : ins.edge.startsWith("red") ? "紅佔優" : "均勢"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid g2">
            <div className="card">
              <h2>近期戰績（{res.form?.a?.n} 局）</h2>
              <div className="row" style={{ gap: 6 }}>
                {(res.form?.a?.games || []).map((g: any, i: number) => {
                  const won = g.winner_team === ta;
                  return <span key={i} className={`pill ${won ? "pill-green" : "pill-mute"}`} title={`${g.date} ${g.blue_team} vs ${g.red_team}`}>
                    {won ? "勝" : "負"}
                  </span>;
                })}
              </div>
            </div>
            <div className="card">
              <h2>近期戰績（{res.form?.b?.n} 局）</h2>
              <div className="row" style={{ gap: 6 }}>
                {(res.form?.b?.games || []).map((g: any, i: number) => {
                  const won = g.winner_team === tb;
                  return <span key={i} className={`pill ${won ? "pill-green" : "pill-mute"}`}>
                    {won ? "勝" : "負"}
                  </span>;
                })}
              </div>
            </div>
          </div>

          {res.h2h && (
            <div className="card">
              <h2>交手紀錄</h2>
              <div className="row" style={{ gap: 20, marginBottom: 10 }}>
                <div>共 <b>{res.h2h.games}</b> 局</div>
                <div><span className="pill pill-blue">{res.h2h.team_a}</span> {res.h2h.a_wins} 勝</div>
                <div><span className="pill pill-red">{res.h2h.team_b}</span> {res.h2h.b_wins} 勝</div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>日期</th><th>對局</th><th className="num">局數</th><th className="num">{res.h2h.team_a}</th><th className="num">{res.h2h.team_b}</th></tr></thead>
                  <tbody>
                    {(res.h2h.matches || []).slice(0, 10).map((m: any) => (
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
            </div>
          )}
        </>
      )}
    </div>
  );
}
