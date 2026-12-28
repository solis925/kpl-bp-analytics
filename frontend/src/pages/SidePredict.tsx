import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Gamepad2, ArrowRight } from "lucide-react";
import { get, post, fmtPct } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { downloadCsv } from "../favorites";
import { HeroIcon } from "../HeroIcon";

export default function SidePredict() {
  const [meta, setMeta] = useState<any>(null);
  const [table, setTable] = useState<any>(null);
  const [loserTeam, setLoserTeam] = useState("KPL");
  const [winnerTeam, setWinnerTeam] = useState("KPL");
  const [prevSide, setPrevSide] = useState<"red" | "blue">("red");
  const [loserScore, setLoserScore] = useState(0);
  const [winnerScore, setWinnerScore] = useState(1);
  const [loserUsed, setLoserUsed] = useState<string[]>([]);
  const [winnerUsed, setWinnerUsed] = useState<string[]>([]);
  const [addTo, setAddTo] = useState<"loser" | "winner">("loser");
  const [q, setQ] = useState("");
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    get("/api/meta").then(setMeta).catch(() => {});
    get("/api/predict/loser-side/teams").then(setTable).catch(e => setErr(e.message));
  }, []);

  const runPredict = async (
    lt = loserTeam, wt = winnerTeam, ps = prevSide,
    lu = loserUsed, wu = winnerUsed, ls = loserScore, ws = winnerScore,
  ) => {
    setBusy(true); setErr("");
    try {
      const r = await post("/api/predict/loser-side", {
        loser_team: lt, winner_team: wt, prev_side: ps,
        loser_used: lu, winner_used: wu,
        loser_score: ls, winner_score: ws,
      });
      setRes(r);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    runPredict();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loserTeam, winnerTeam, prevSide, loserScore, winnerScore, loserUsed.length, winnerUsed.length]);

  const heroes = meta?.heroes || [];
  const filteredHeroes = useMemo(() => {
    const used = new Set(addTo === "loser" ? loserUsed : winnerUsed);
    return heroes.filter((h: any) => !used.has(h.hero_name) && (!q || h.hero_name.includes(q) || (h.lane || "").includes(q)));
  }, [heroes, addTo, loserUsed, winnerUsed, q]);

  const addHero = (name: string) => {
    if (addTo === "loser") setLoserUsed(x => (x.includes(name) ? x : [...x, name]));
    else setWinnerUsed(x => (x.includes(name) ? x : [...x, name]));
  };

  const rows = table?.rows || [];

  const chartOption = useMemo(() => ({
    tooltip: { ...tooltipStyle, trigger: "axis", axisPointer: { type: "shadow" } },
    legend: { textStyle: { color: "#93a1b5" }, top: 0, itemHeight: 8, itemWidth: 12 },
    grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
    xAxis: { type: "value", min: 0, max: 100, axisLabel: { color: "#93a1b5", formatter: "{value}%" }, ...darkAxis },
    yAxis: { type: "category", data: rows.map((r: any) => r.team).reverse(), ...darkAxis },
    series: [
      {
        name: "輸紅後選藍%", type: "bar", barGap: "10%", barWidth: "38%",
        data: rows.map((r: any) => r.after_red_blue_prob).reverse(),
        itemStyle: { color: "#3b82f6", borderRadius: [0, 3, 3, 0] },
      },
      {
        name: "輸藍後選藍%", type: "bar", barWidth: "38%",
        data: rows.map((r: any) => r.after_blue_blue_prob).reverse(),
        itemStyle: { color: "#e5a93c", borderRadius: [0, 3, 3, 0] },
      },
    ],
  }), [rows]);

  const exportCsv = () => {
    downloadCsv(
      "kpl_loser_side_tendencies.csv",
      ["戰隊", "敗方樣本數", "隊史選藍次數", "隊史選藍%", "輸紅紀錄", "輸藍紀錄", "輸紅後選藍預測%", "輸藍後選藍預測%"],
      rows.map((r: any) => [
        r.team, r.samples, r.blue_count, `${r.raw_blue_pct}%`,
        r.after_red_record, r.after_blue_record, `${r.after_red_blue_prob}%`, `${r.after_blue_blue_prob}%`,
      ]),
    );
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>敗方選邊預測</h1>
          <div className="muted small">
            結合 KPL 賽季選邊歷史與全局 BP 剩餘英雄池局勢，評估敗方下一局優先選藍或選紅的傾向
          </div>
        </div>
        <Link to="/battle" className="btn btn-sm btn-primary"><Gamepad2 size={14} strokeWidth={2} /> BO5/BO7 實戰體驗 <ArrowRight size={13} /></Link>
      </div>

      {err && <div className="error-box">{err}</div>}

      <div className="grid g2">
        <div className="card">
          <h2>互動選邊預測器</h2>
          <div className="stack">
            <div className="grid g2">
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>敗方戰隊（擁有選邊權）</div>
                <select className="w100" value={loserTeam} onChange={e => setLoserTeam(e.target.value)}>
                  <option value="KPL">KPL 聯盟平均（不指定戰隊）</option>
                  {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>勝方戰隊（僅作對手池參考）</div>
                <select className="w100" value={winnerTeam} onChange={e => setWinnerTeam(e.target.value)}>
                  <option value="KPL">不指定對手</option>
                  {(meta?.teams || []).map((t: string) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div>
              <div className="small mute2" style={{ marginBottom: 4 }}>敗方上一局所執邊</div>
              <div className="row">
                <button className={`btn btn-sm ${prevSide === "red" ? "btn-primary" : ""}`}
                        onClick={() => setPrevSide("red")}>🔴 上局輸在紅方</button>
                <button className={`btn btn-sm ${prevSide === "blue" ? "btn-primary" : ""}`}
                        onClick={() => setPrevSide("blue")}>🔵 上局輸在藍方</button>
              </div>
            </div>

            <div className="grid g2">
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>敗方當前大場勝場</div>
                <select className="w100" value={loserScore} onChange={e => setLoserScore(+e.target.value)}>
                  {[0, 1, 2, 3].map(n => <option key={n} value={n}>{n} 勝</option>)}
                </select>
              </div>
              <div>
                <div className="small mute2" style={{ marginBottom: 4 }}>勝方當前大場勝場</div>
                <select className="w100" value={winnerScore} onChange={e => setWinnerScore(+e.target.value)}>
                  {[1, 2, 3].map(n => <option key={n} value={n}>{n} 勝</option>)}
                </select>
              </div>
            </div>
            <div className="row" style={{ gap: 5 }}>
              <span className="small mute2">常用比分：</span>
              {([[0, 1], [1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2]] as [number, number][]).map(([l, w]) => (
                <span key={`${l}-${w}`}
                      className={`chip sm ${loserScore === l && winnerScore === w ? "sel" : ""}`}
                      onClick={() => { setLoserScore(l); setWinnerScore(w); }}>
                  {l}:{w}
                </span>
              ))}
            </div>

            <div className="divider" />
            <div className="small mute2">可選：模擬全局 BP 雙方本系列已用英雄（計算剩餘 T0 英雄池差）</div>
            <div>
              <div className="small mute2">敗方已用（{loserUsed.length}）：</div>
              <div className="row" style={{ gap: 5, minHeight: 26, marginTop: 4 }}>
                {loserUsed.map(h => (
                  <span key={h} className="chip pick-b sm" style={{ gap: 5 }} onClick={() => setLoserUsed(loserUsed.filter(x => x !== h))}>
                    <HeroIcon name={h} size={18} />{h} ✕
                  </span>
                ))}
                {!loserUsed.length && <span className="small mute2">無（例如第 1 局結束前）</span>}
              </div>
            </div>
            <div>
              <div className="small mute2">勝方已用（{winnerUsed.length}）：</div>
              <div className="row" style={{ gap: 5, minHeight: 26, marginTop: 4 }}>
                {winnerUsed.map(h => (
                  <span key={h} className="chip pick-r sm" style={{ gap: 5 }} onClick={() => setWinnerUsed(winnerUsed.filter(x => x !== h))}>
                    <HeroIcon name={h} size={18} />{h} ✕
                  </span>
                ))}
                {!winnerUsed.length && <span className="small mute2">無</span>}
              </div>
            </div>
            <div className="row">
              <select value={addTo} onChange={e => setAddTo(e.target.value as "loser" | "winner")}>
                <option value="loser">點英雄 → 加到敗方已用</option>
                <option value="winner">點英雄 → 加到勝方已用</option>
              </select>
              <input placeholder="搜尋英雄加入…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 140 }} />
              <button className="btn btn-sm" onClick={() => { setLoserUsed([]); setWinnerUsed([]); }}>清空已用池</button>
            </div>
            <div className="row" style={{ gap: 5, maxHeight: 135, overflowY: "auto" }}>
              {filteredHeroes.slice(0, 60).map((h: any) => (
                <span key={h.hero_id} className="chip sm" style={{ gap: 5 }} onClick={() => addHero(h.hero_name)}>
                  <HeroIcon id={h.hero_id} name={h.hero_name} size={18} />{h.hero_name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <h2>預測結果</h2>
          {busy && !res && <div className="loading"><span className="spinner" /></div>}
          {res && (
            <div className="stack">
              <div className="stat">
                <div className="stat-label">{res.loser_team}（上局{res.prev_side === "red" ? "輸紅" : "輸藍"}）下一局選邊</div>
                <div className="stat-value" style={{ fontSize: 28, color: res.pick === "blue" ? "var(--blue)" : "var(--red)" }}>
                  {res.pick === "blue" ? "🔵 預測選藍方" : "🔴 預測選紅方"}
                </div>
                <div className="row-between small" style={{ marginTop: 8 }}>
                  <b style={{ color: "var(--blue)" }}>藍方 {res.blue_prob.toFixed(1)}%</b>
                  <b style={{ color: "var(--red)" }}>紅方 {res.red_prob.toFixed(1)}%</b>
                </div>
                <div className="winrate-bar" style={{ marginTop: 4, height: 10 }}>
                  <div className="b" style={{ width: `${res.blue_prob}%` }} />
                  <div className="r" style={{ flex: 1 }} />
                </div>
              </div>

              <div className="small" style={{ padding: "10px 12px", background: "var(--bg-soft)", borderRadius: 10, borderLeft: "3px solid var(--accent)" }}>
                <b>推理依據：</b>{res.reason}
              </div>

              <h3>實戰局勢參考</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>觀察項目</th><th className="num">數值</th><th>說明</th></tr></thead>
                  <tbody>
                    <tr>
                      <td>{res.factors.tm_n > 0 ? "隊史敗方選藍率" : "聯盟敗方選藍基準"}</td>
                      <td className="num mono">
                        {res.factors.tm_raw_pct}%{res.factors.tm_n > 0 ? ` (${res.factors.tm_blue_cnt}/${res.factors.tm_n})` : ""}
                      </td>
                      <td className="small mute2">
                        {res.factors.tm_n > 0
                          ? `輸紅 ${res.factors.tm_after_r} · 輸藍 ${res.factors.tm_after_b}`
                          : "未指定戰隊，採 KPL 全聯盟歷史基準"}
                      </td>
                    </tr>
                    <tr>
                      <td>剩餘強勢池餘量對比</td>
                      <td className="num mono">{res.factors.rem_t0_diff > 0 ? `+${res.factors.rem_t0_diff}` : res.factors.rem_t0_diff}</td>
                      <td className="small mute2">敗方餘 {res.factors.rem_t0_loser}/15 · 勝方餘 {res.factors.rem_t0_winner}/15</td>
                    </tr>
                    <tr>
                      <td>當前系列賽比分</td>
                      <td className="num mono">{res.factors.loser_score ?? 0} : {res.factors.winner_score ?? 0}</td>
                      <td className="small mute2">敗方對勝方大場落後差 {(res.factors.score_diff ?? 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <>
          <div className="card">
            <h2>KPL 18 支戰隊敗方選邊傾向對比</h2>
            <div className="muted small" style={{ marginBottom: 8 }}>
              對比各隊在「輸紅後」與「輸藍後」的下一局選藍機率（50% 以上傾向選藍方）
            </div>
            <Chart option={chartOption} height={Math.max(420, rows.length * 28)} />
          </div>

          <div className="card card-tight">
            <div className="row-between" style={{ padding: "4px 4px 10px" }}>
              <h2 style={{ marginBottom: 0 }}>戰隊敗方選邊統計總表</h2>
              <button className="btn btn-sm" onClick={exportCsv}>⬇ CSV</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="num">#</th><th>戰隊</th><th className="num">敗方樣本</th>
                    <th className="num">隊史選藍%</th><th className="num">輸紅→選藍</th>
                    <th className="num">輸藍→選藍</th><th className="num">模型預測(輸紅後)</th>
                    <th className="num">模型預測(輸藍後)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: any, i: number) => (
                    <tr key={r.team}>
                      <td className="num mute2">{i + 1}</td>
                      <td><Link to={`/teams/${encodeURIComponent(r.team)}`}><b>{r.team}</b></Link></td>
                      <td className="num">{r.samples}</td>
                      <td className="num mono">{r.raw_blue_pct}%</td>
                      <td className="num small mute2">{r.after_red_record}</td>
                      <td className="num small mute2">{r.after_blue_record}</td>
                      <td className="num">
                        <span className={`pill ${r.after_red_pick === "blue" ? "pill-blue" : "pill-red"}`}>
                          {r.after_red_pick === "blue" ? "藍" : "紅"} {r.after_red_blue_prob}%
                        </span>
                      </td>
                      <td className="num">
                        <span className={`pill ${r.after_blue_pick === "blue" ? "pill-blue" : "pill-red"}`}>
                          {r.after_blue_pick === "blue" ? "藍" : "紅"} {r.after_blue_blue_prob}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
