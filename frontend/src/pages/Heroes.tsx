import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { get, getCached, fmtPct } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import MinGamesInput from "../components/MinGamesInput";
import { SeasonMultiSelect } from "../components/SeasonMultiSelect";
import { KPL_LANES, laneMetaOf, normalizeLaneKey } from "../components/TeamBadge";

const SORTS = [
  { k: "pick", label: "出場" }, { k: "ban", label: "Ban" },
  { k: "presence", label: "出場+Ban" }, { k: "winrate", label: "勝率（收縮）" },
  { k: "winrate_raw", label: "勝率（原始）" }, { k: "name", label: "名稱" },
];

export default function Heroes() {
  const initialStats = getCached<any>("/api/heroes?sort=pick");
  const [rows, setRows] = useState<any[]>(() => initialStats?.rows || []);
  const [meta, setMeta] = useState<any>(() => getCached("/api/meta"));
  const [season, setSeason] = useState("");
  const [sort, setSort] = useState("pick");
  const [lane, setLane] = useState("");
  const [q, setQ] = useState("");
  const [minPicks, setMinPicks] = useState(0);
  const [stats, setStats] = useState<any>(() => initialStats);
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
    p.set("sort", sort);
    if (minPicks) p.set("min_picks", String(minPicks));
    const url = `/api/heroes?${p}`;
    const cached = getCached<any>(url);
    if (cached) {
      setRows(cached.rows);
      setStats(cached);
    }
    setErr("");
    setBusy(!cached);
    get(url, { signal: ac.signal })
      .then((d) => { if (!ac.signal.aborted) { setRows(d.rows); setStats(d); } })
      .catch(e => { if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗"); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [season, sort, minPicks]);

  const shown = useMemo(() => {
    const kw = q.trim();
    return rows.filter(r => {
      if (lane && normalizeLaneKey(r.lane) !== lane) return false;
      if (!kw) return true;
      const kws = [kw, toSimplified(kw), toTraditional(kw)];
      return kws.some(k => r.hero.includes(k) || (r.lane || "").includes(k));
    });
  }, [rows, q, lane]);

  const maxPick = Math.max(1, ...shown.map(r => r.pick));

  const exportCsv = () => {
    const header = ["英雄", "分路", "出場", "出場率", "Ban", "Ban率", "出場+Ban", "勝率", "CI下界", "CI上界", "收縮勝率", "藍方勝率", "紅方勝率"];
    const lines = [header.join(",")].concat(shown.map(r => [
      r.hero, r.lane || "", r.pick, (r.pick_rate * 100).toFixed(2) + "%",
      r.ban, (r.ban_rate * 100).toFixed(2) + "%", (r.presence_rate * 100).toFixed(2) + "%",
      r.winrate.rate != null ? (r.winrate.rate * 100).toFixed(2) + "%" : "",
      r.winrate.ci_low != null ? (r.winrate.ci_low * 100).toFixed(2) + "%" : "",
      r.winrate.ci_high != null ? (r.winrate.ci_high * 100).toFixed(2) + "%" : "",
      (r.shrunk * 100).toFixed(2) + "%",
      r.blue?.winrate?.rate != null ? (r.blue.winrate.rate * 100).toFixed(2) + "%" : "",
      r.red?.winrate?.rate != null ? (r.red.winrate.rate * 100).toFixed(2) + "%" : "",
    ].join(",")));
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kpl_heroes${season ? "_" + season.replace(/,/g, "-") : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>英雄榜</h1>
          <div className="muted small">
            {stats ? `${stats.games} 局樣本 · Ban 率分母 ${stats.ban_games} 局 · ${shown.length} 隻英雄` : "載入中"}
          </div>
        </div>
        <div className="row">
          <input placeholder="搜尋英雄 / 分路" value={q} onChange={e => setQ(e.target.value)} style={{ width: 170 }} />
          <SeasonMultiSelect seasons={meta?.seasons || []} value={season} onChange={setSeason} />
          <select value={sort} onChange={e => setSort(e.target.value)}>
            {SORTS.map(s => <option key={s.k} value={s.k}>排序：{s.label}</option>)}
          </select>
          <MinGamesInput value={minPicks} onChange={setMinPicks} presets={[0, 10, 30, 50]} min={0} />
          <button className="btn btn-sm" onClick={exportCsv} disabled={!shown.length}>
            <Download size={13} strokeWidth={1.75} /> CSV
          </button>
        </div>
      </div>

      <div className="row" style={{ gap: 6, marginBottom: 12 }}>
        <button type="button" className={`chip${lane === "" ? " sel" : ""}`} onClick={() => setLane("")}>
          全部分路
        </button>
        {KPL_LANES.map(l => (
          <button type="button" key={l.key} className={`chip${lane === l.key ? " sel" : ""}`} onClick={() => setLane(l.key)}>
            {l.label}
          </button>
        ))}
      </div>

      {err && <div className="error-box">{err}</div>}

      <div className="card card-tight" aria-busy={busy} style={{ opacity: busy ? 0.65 : 1, transition: "opacity .16s ease" }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="num">#</th><th>英雄</th><th>分路</th>
                <th className="num">出場</th><th className="num">出場率</th>
                <th className="num">Ban</th><th className="num">Ban 率</th>
                <th className="num">出場+Ban</th>
                <th className="num">勝率</th><th className="num">95% CI</th>
                <th className="num">收縮勝率</th>
                <th>可信度</th><th className="num">藍方勝率</th><th className="num">紅方勝率</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.hero_id}>
                  <td className="num mute2">{i + 1}</td>
                  <td>
                    <Link to={`/heroes/${encodeURIComponent(r.hero)}`} className="hero-inline">
                      <HeroIcon id={r.hero_id} name={r.hero} size={28} />
                      <b>{r.hero}</b>
                    </Link>
                  </td>
                  <td className="small mute2" style={{ whiteSpace: "nowrap" }}>{laneMetaOf(r.lane)?.label || r.lane || "—"}</td>
                  <td className="num mono">
                    <div className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                      <span>{r.pick}</span>
                      <div className="bar" style={{ width: 42 }}>
                        <i style={{ width: `${(r.pick / maxPick) * 100}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className="num small">{fmtPct(r.pick_rate)}</td>
                  <td className="num">{r.ban}</td>
                  <td className="num small">{fmtPct(r.ban_rate)}</td>
                  <td className="num small">{fmtPct(r.presence_rate)}</td>
                  <td className="num mono" style={{ color: (r.winrate.rate ?? 0) > 0.5 ? "var(--green)" : "var(--red)" }}>
                    {fmtPct(r.winrate.rate)}
                  </td>
                  <td className="num small mute2">
                    {fmtPct(r.winrate.ci_low)}–{fmtPct(r.winrate.ci_high)}
                  </td>
                  <td className="num mono">{fmtPct(r.shrunk)}</td>
                  <td>
                    <span className={`pill ${r.winrate.confidence === "high" ? "pill-green"
                      : r.winrate.confidence === "medium" ? "pill-accent"
                      : r.winrate.confidence === "low" ? "pill-amber" : "pill-mute"}`}>
                      {r.winrate.confidence === "high" ? "高" : r.winrate.confidence === "medium" ? "中"
                        : r.winrate.confidence === "low" ? "低" : "極低"}
                    </span>
                  </td>
                  <td className="num small">{fmtPct(r.blue.winrate.rate)}</td>
                  <td className="num small">{fmtPct(r.red.winrate.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && <div className="empty">沒有符合條件的英雄</div>}
      </div>

      <div className="card small muted">
        <b>可信度說明</b>：n&lt;10 極低（灰）／&lt;30 低（黃）／&lt;100 中（藍）／≥100 高（綠）。
        收縮勝率 = 貝葉斯收縮（prior 0.5，等效樣本 20），n 小時自動拉向 50%，避免小樣本假象。
      </div>
    </div>
  );
}
