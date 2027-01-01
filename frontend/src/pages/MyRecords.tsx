import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Download, RefreshCw, Scale, Search, Swords, Trash2 } from "lucide-react";
import { get, patch, del, fmtPct } from "../api";
import { useAuth } from "../AuthContext";
import { downloadCsv } from "../favorites";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";
import "../components/creativeFeatures.css";

export default function MyRecords() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sideFilter, setSideFilter] = useState<"" | "B" | "R">("");
  const [resFilter, setResFilter] = useState<"" | "win" | "lose" | "unknown">("");
  const [heroKw, setHeroKw] = useState("");
  const loadAbortRef = useRef<AbortController | null>(null);

  const load = async () => {
    loadAbortRef.current?.abort();
    const ac = new AbortController();
    loadAbortRef.current = ac;
    setBusy(true);
    setErr("");
    try {
      const [r, s] = await Promise.all([
        get("/api/records?limit=200", { signal: ac.signal }),
        get("/api/records/stats/summary", { signal: ac.signal }),
      ]);
      if (!ac.signal.aborted) { setData(r); setSummary(s); }
    } catch (e: any) {
      if (!ac.signal.aborted && e?.name !== "AbortError") setErr(e.message || "載入失敗");
    } finally {
      if (!ac.signal.aborted) setBusy(false);
    }
  };

  useEffect(() => {
    load();
    return () => { loadAbortRef.current?.abort(); };
  }, []);

  const setResult = async (id: number, result: string) => {
    setErr("");
    try {
      await patch(`/api/records/${id}`, { result });
      await load();
    } catch (e: any) {
      setErr(e?.message || "更新失敗");
    }
  };
  const remove = async (id: number) => {
    if (!confirm("確定刪除此記錄？")) return;
    setErr("");
    try {
      await del(`/api/records/${id}`);
      await load();
    } catch (e: any) {
      setErr(e?.message || "刪除失敗");
    }
  };

  const fp = summary?.fingerprint;
  const rows: any[] = data?.rows || [];

  const analytics = useMemo(() => {
    let bw = 0, bn = 0, rw = 0, rn = 0;
    const decided: ("win" | "lose")[] = [];
    rows.forEach((r: any) => {
      if (r.result === "win" || r.result === "lose") {
        decided.push(r.result);
        if (r.my_side === "B") { bn += 1; if (r.result === "win") bw += 1; }
        else if (r.my_side === "R") { rn += 1; if (r.result === "win") rw += 1; }
      }
    });
    let streakType: "win" | "lose" | null = null;
    let streakLen = 0;
    for (const r of decided) {
      if (!streakType) { streakType = r; streakLen = 1; }
      else if (r === streakType) streakLen += 1;
      else break;
    }
    return {
      blueWr: bn ? bw / bn : null, bw, bn,
      redWr: rn ? rw / rn : null, rw, rn,
      recent10: decided.slice(0, 10),
      streakType, streakLen,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const s = heroKw.trim();
    const kws = s ? Array.from(new Set([s, toSimplified(s), toTraditional(s)])) : [];
    return rows.filter((r: any) => {
      if (sideFilter && r.my_side !== sideFilter) return false;
      if (resFilter && (r.result || "unknown") !== resFilter) return false;
      if (kws.length) {
        const pool = [...(r.my_picks || []), ...(r.opp_picks || []), ...(r.my_bans || [])];
        if (!pool.some(h => kws.some(k => h.includes(k)))) return false;
      }
      return true;
    });
  }, [rows, sideFilter, resFilter, heroKw]);

  const exportRecordsCsv = () => {
    downloadCsv(
      "my_kpl_bp_records.csv",
      ["編號", "時間", "模式", "我方方位", "我方陣容", "對手陣容", "我方Ban", "結果"],
      filteredRows.map((r: any) => [
        r.id, r.created_at, r.mode, r.my_side || "",
        (r.my_picks || []).join(" / "), (r.opp_picks || []).join(" / "),
        (r.my_bans || []).join(" / "), r.result || "unknown",
      ]),
    );
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}>我的 BP 記錄</h1>
          <div className="muted small">
            {user?.nickname} · 共 {summary?.total ?? 0} 局
            {summary?.winrate != null && ` · 勝率 ${fmtPct(summary.winrate)}`}
          </div>
        </div>
        <div className="row">
          <Link className="btn btn-sm btn-primary" to="/battle">
            <Swords size={14} strokeWidth={1.75} /> 去打一局
          </Link>
          {filteredRows.length > 0 && (
            <button className="btn btn-sm" onClick={exportRecordsCsv}>
              <Download size={13} strokeWidth={1.75} /> 匯出 CSV
            </button>
          )}
          <button className="btn btn-sm" onClick={load} disabled={busy}>
            <RefreshCw size={13} strokeWidth={1.75} /> 重新載入
          </button>
        </div>
      </div>

      {err && <div className="error-box">{err}</div>}

      {summary && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="stat stat-featured">
            <div className="stat-label">總局數</div>
            <div className="stat-value">{summary.total}</div>
            <div className="stat-sub">勝 {summary.wins} / 負 {summary.losses}</div>
          </div>
          <div className="stat">
            <div className="stat-label">總勝率</div>
            <div className="stat-value" style={{ color: (summary.winrate ?? 0) >= 0.5 ? "var(--green)" : "var(--red)" }}>
              {fmtPct(summary.winrate)}
            </div>
            <div className="stat-sub">已定勝負 {summary.wins + summary.losses} 局</div>
          </div>
          <div className="stat">
            <div className="stat-label">藍方 / 紅方勝率</div>
            <div className="stat-value" style={{ fontSize: 22, color: "var(--blue)" }}>
              {fmtPct(analytics.blueWr)}
              <span className="small mute2" style={{ fontWeight: 500, marginLeft: 6 }}>/ {fmtPct(analytics.redWr)}</span>
            </div>
            <div className="stat-sub">藍 n={analytics.bn} · 紅 n={analytics.rn}</div>
          </div>
          <div className="stat">
            <div className="stat-label">近期走勢（近 {analytics.recent10.length} 場）</div>
            <div className="row" style={{ gap: 4, marginTop: 10 }}>
              {analytics.recent10.length ? analytics.recent10.map((r, i) => (
                <span key={i} className={`pill ${r === "win" ? "pill-green" : "pill-mute"}`} style={{ padding: "1px 6px" }}>
                  {r === "win" ? "勝" : "負"}
                </span>
              )) : <span className="small mute2">尚無已定勝負記錄</span>}
            </div>
            {analytics.streakType && analytics.streakLen >= 2 && (
              <div className="stat-sub">當前 {analytics.streakLen} 連{analytics.streakType === "win" ? "勝" : "敗"}</div>
            )}
          </div>
        </div>
      )}

      {((summary?.total ?? 0) > 0 && ((summary?.total ?? 0) < 5 || (fp && fp.pick_dist?.length > 0))) && (
        <div className="card">
          <h2>我的常用英雄</h2>
          {(summary?.total ?? 0) < 5 ? (
            <div className="row" style={{ gap: 6 }}>
              {(() => {
                const counts: Record<string, number> = {};
                (data?.rows || []).forEach((r: any) => (r.my_picks || []).forEach((h: string) => { counts[h] = (counts[h] || 0) + 1; }));
                return Object.entries(counts)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 15)
                  .map(([hero, cnt]) => (
                    <span key={hero} className="chip pick-b" style={{ gap: 5, whiteSpace: "nowrap" }}>
                      <HeroIcon name={hero} size={18} />{hero} · {cnt} 局
                    </span>
                  ));
              })()}
            </div>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              {fp.pick_dist.slice(0, 15).map((p: any) => (
                <span key={p.hero} className="chip pick-b" style={{ gap: 5, whiteSpace: "nowrap" }}>
                  <HeroIcon name={p.hero} size={18} />{p.hero} {fmtPct(p.prob)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card card-tight">
        {rows.length > 0 && (
          <div className="row-between" style={{ padding: "2px 2px 12px", gap: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              {([["", "全部方位"], ["B", "藍方"], ["R", "紅方"]] as const).map(([v, l]) => (
                <span key={v || "all-side"} className={`chip sm ${sideFilter === v ? "sel" : ""}`} onClick={() => setSideFilter(v)}>{l}</span>
              ))}
              {([["", "全部結果"], ["win", "勝"], ["lose", "負"], ["unknown", "未定"]] as const).map(([v, l]) => (
                <span key={v || "all-res"} className={`chip sm ${resFilter === v ? "sel" : ""}`} onClick={() => setResFilter(v)}>{l}</span>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <div style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
                <Search size={12} strokeWidth={1.75} style={{ position: "absolute", left: 8, color: "var(--tx-mute)", pointerEvents: "none" }} />
                <input placeholder="搜尋英雄（繁/簡）…" value={heroKw} onChange={e => setHeroKw(e.target.value)}
                       style={{ width: 152, paddingLeft: 26, fontSize: 12.5 }} />
              </div>
              <span className="small mute2">顯示 {filteredRows.length}/{rows.length} 局</span>
            </div>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th className="num">#</th><th>時間</th><th>模式</th><th>方位</th>
                <th>我方 Pick</th><th>對手 Pick</th><th>我方 Ban</th>
                <th>結果</th><th>操作</th></tr>
            </thead>
            <tbody>
              {filteredRows.map((r: any) => {
                const bluePicks = r.my_side === "R" ? (r.opp_picks || []) : (r.my_picks || []);
                const redPicks = r.my_side === "R" ? (r.my_picks || []) : (r.opp_picks || []);
                const canDiagnose = bluePicks.length > 0 && redPicks.length > 0;
                const diagUrl = `/lineup-predict?blue=${encodeURIComponent(bluePicks.join(","))}&red=${encodeURIComponent(redPicks.join(","))}`;
                return (
                <tr key={r.id}>
                  <td className="num mute2">{r.id}</td>
                  <td className="mono small" style={{ whiteSpace: "nowrap" }}>{r.created_at}</td>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>{r.mode}</td>
                  <td><span className={`pill ${r.my_side === "B" ? "pill-blue" : "pill-red"}`}>{r.my_side || "—"}</span></td>
                  <td className="small" style={{ minWidth: 165 }}>
                    <div className="row" style={{ gap: 4 }}>
                      {(r.my_picks || []).map((h: string) => (
                        <span key={h} className="chip pick-b sm" style={{ gap: 4, whiteSpace: "nowrap" }}><HeroIcon name={h} size={16} />{h}</span>
                      ))}
                      {!(r.my_picks || []).length && "—"}
                    </div>
                  </td>
                  <td className="small mute2" style={{ minWidth: 165 }}>
                    <div className="row" style={{ gap: 4 }}>
                      {(r.opp_picks || []).map((h: string) => (
                        <span key={h} className="chip pick-r sm" style={{ gap: 4, whiteSpace: "nowrap" }}><HeroIcon name={h} size={16} />{h}</span>
                      ))}
                      {!(r.opp_picks || []).length && "—"}
                    </div>
                  </td>
                  <td className="small mute2" style={{ minWidth: 150 }}>
                    <div className="row" style={{ gap: 4 }}>
                      {(r.my_bans || []).map((h: string) => (
                        <span key={h} className="chip ban sm" style={{ gap: 4, whiteSpace: "nowrap" }}><HeroIcon name={h} size={16} ban />{h}</span>
                      ))}
                      {!(r.my_bans || []).length && "—"}
                    </div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <select value={r.result || "unknown"} onChange={e => setResult(r.id, e.target.value)}
                            style={{ padding: "2px 6px", fontSize: 12 }}>
                      <option value="win">勝</option>
                      <option value="lose">負</option>
                      <option value="unknown">未定</option>
                    </select>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                      {canDiagnose && (
                        <Link to={diagUrl} className="btn btn-sm" title="送入陣容勝率預測看對位與微調建議">
                          <Scale size={12} strokeWidth={1.75} /> 復盤
                        </Link>
                      )}
                      <button className="btn btn-sm btn-danger" onClick={() => remove(r.id)} aria-label={`刪除記錄 #${r.id}`}>
                        <Trash2 size={13} strokeWidth={1.75} /> 刪除
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length > 0 && filteredRows.length === 0 && (
          <div className="empty">沒有符合篩選條件的記錄。</div>
        )}
        {(!data || data.rows.length === 0) && (
          <div className="empty">
            還沒有記錄。去 <Link to="/battle">AI 對戰（人 vs AI）</Link> 選完一局後，系統會自動記入這裡。
          </div>
        )}
      </div>
    </div>
  );
}
