import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get, fmtPct, fmtNum, fmtInt } from "../api";
import Chart, { darkAxis, tooltipStyle } from "../Chart";
import { downloadCsv } from "../favorites";

export default function Teams() {
  const [rows, setRows] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [season, setSeason] = useState("");
  const [err, setErr] = useState("");
  const [sortKey, setSortKey] = useState<"elo" | "bo" | "winrate" | "games">("elo");

  useEffect(() => { get("/api/meta").then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    const q = season ? `?season=${encodeURIComponent(season)}` : "";
    get(`/api/teams${q}`).then(d => setRows(d.rows)).catch(e => setErr(e.message));
  }, [season]);

  const sorted = [...rows].sort((a, b) =>
    sortKey === "elo" ? b.elo - a.elo :
    sortKey === "bo" ? ((b.bo_winrate?.rate ?? 0) - (a.bo_winrate?.rate ?? 0) || (b.bo_wins ?? 0) - (a.bo_wins ?? 0)) :
    sortKey === "winrate" ? (b.winrate.rate ?? 0) - (a.winrate.rate ?? 0) : b.games - a.games);

  const minElo = sorted.length ? Math.min(...sorted.map(t => t.elo)) : 1350;
  const xMin = Math.floor((minElo - 25) / 20) * 20;

  const eloOption = {
    tooltip: { ...tooltipStyle, trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { left: 10, right: 36, top: 20, bottom: 10, containLabel: true },
    xAxis: { type: "value", min: xMin, ...darkAxis },
    yAxis: { type: "category", data: sorted.map(t => t.team).reverse(), ...darkAxis },
    series: [{
      type: "bar", data: sorted.map(t => t.elo).reverse(), barWidth: "60%",
      itemStyle: {
        borderRadius: [0, 6, 6, 0],
        color: (p: any) => {
          const v = p.value;
          return v >= 1600 ? "#2ecc8f" : v >= 1510 ? "#4f9dff" : v >= 1450 ? "#f5b83d" : "#ff5577";
        },
      },
      label: { show: true, position: "right", color: "#9fb0c7", fontSize: 11, formatter: (p: any) => p.value },
    }],
  };

  if (err) return <div className="error-box">{err}</div>;

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>戰隊榜</h1>
          <div className="muted small">
            Elo V2（嚴格 walk-forward）：90 天時間半衰期衰減（近期更重要）＋藍方 +30 校正＋淘汰賽/總決賽加權＋BO 大場結算
          </div>
        </div>
        <div className="row">
          <select value={season} onChange={e => setSeason(e.target.value)}>
            <option value="">全部賽季</option>
            {meta?.seasons?.map((s: any) => (
              <option key={s.season_id} value={s.season_id}>{s.season_name || s.season_id}</option>
            ))}
          </select>
          <select value={sortKey} onChange={e => setSortKey(e.target.value as any)}>
            <option value="elo">排序：Elo V2 實力</option>
            <option value="bo">排序：BO 大場勝率</option>
            <option value="winrate">排序：小局勝率</option>
            <option value="games">排序：場次</option>
          </select>
          <button className="btn btn-sm" disabled={!sorted.length} onClick={() => downloadCsv(
            "kpl_teams.csv",
            ["名次", "戰隊", "Elo", "BO大場", "大場勝率", "小局場次", "勝", "負", "小局勝率", "藍方勝率", "紅方勝率"],
            sorted.map((t, i) => [
              i + 1, t.team, fmtNum(t.elo, 1), `${t.bo_wins ?? 0}W-${t.bo_losses ?? 0}L`,
              fmtPct(t.bo_winrate?.rate), t.games, t.wins, t.losses,
              fmtPct(t.winrate.rate), fmtPct(t.blue.winrate.rate), fmtPct(t.red.winrate.rate),
            ]),
          )}>⬇ CSV</button>
        </div>
      </div>

      <div className="card">
        <h2>Elo V2 實力排名</h2>
        <Chart option={eloOption} height={Math.max(320, sorted.length * 28)} />
      </div>

      <div className="card card-tight">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="num">名次</th><th>戰隊</th><th className="num">Elo V2</th>
                <th className="num">BO 大場</th><th className="num">大場勝率</th>
                <th className="num">小局</th><th className="num">勝</th><th className="num">負</th>
                <th className="num">小局勝率</th><th className="num">95% CI</th><th>可信度</th>
                <th className="num">藍方</th><th className="num">紅方</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t, i) => (
                <tr key={t.team}>
                  <td className="num mute2">{i + 1}</td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <Link to={`/teams/${encodeURIComponent(t.team)}`}><b>{t.team}</b></Link>
                      {(t.championships || []).map((c: string) => (
                        <span key={c} className="pill pill-amber" title={`${c} 冠軍`}>🏆 {c.replace("2026 KPL ", "")}冠軍</span>
                      ))}
                    </div>
                  </td>
                  <td className="num mono" style={{ color: "var(--accent)", fontWeight: 600 }}>{fmtNum(t.elo, 1)}</td>
                  <td className="num small">{t.bo_wins ?? 0}W-{t.bo_losses ?? 0}L</td>
                  <td className="num mono" style={{ color: (t.bo_winrate?.rate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>
                    {fmtPct(t.bo_winrate?.rate)}
                  </td>
                  <td className="num">{t.games}</td>
                  <td className="num" style={{ color: "var(--green)" }}>{t.wins}</td>
                  <td className="num" style={{ color: "var(--red)" }}>{t.losses}</td>
                  <td className="num mono">{fmtPct(t.winrate.rate)}</td>
                  <td className="num small mute2">{fmtPct(t.winrate.ci_low)}–{fmtPct(t.winrate.ci_high)}</td>
                  <td>
                    <span className={`pill ${t.winrate.confidence === "high" ? "pill-green" : t.winrate.confidence === "medium" ? "pill-accent" : "pill-amber"}`}>
                      {t.winrate.confidence === "high" ? "高" : t.winrate.confidence === "medium" ? "中" : "低"}
                    </span>
                  </td>
                  <td className="num small">{fmtPct(t.blue.winrate.rate)}<span className="mute2"> (n={t.blue.n})</span></td>
                  <td className="num small">{fmtPct(t.red.winrate.rate)}<span className="mute2"> (n={t.red.n})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
