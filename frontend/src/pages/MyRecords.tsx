import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get, post, patch, del, fmtPct } from "../api";
import { useAuth } from "../AuthContext";
import { HeroIcon } from "../HeroIcon";

export default function MyRecords() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    try {
      const [r, s] = await Promise.all([get("/api/records?limit=200"), get("/api/records/stats/summary")]);
      setData(r); setSummary(s);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  useEffect(() => { load(); }, []);

  const setResult = async (id: number, result: string) => {
    await patch(`/api/records/${id}`, { result });
    load();
  };
  const remove = async (id: number) => {
    if (!confirm("確定刪除此記錄？")) return;
    await del(`/api/records/${id}`);
    load();
  };

  const fp = summary?.fingerprint;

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
          <Link className="btn btn-sm" to="/battle">去打一局 →</Link>
          <button className="btn btn-sm" onClick={load} disabled={busy}>重新載入</button>
        </div>
      </div>

      {err && <div className="error-box">{err}</div>}

      {summary && (
        <div className="grid g2" style={{ marginBottom: 16 }}>
          <div className="stat">
            <div className="stat-label">總局數</div>
            <div className="stat-value">{summary.total}</div>
            <div className="stat-sub">勝 {summary.wins} / 負 {summary.losses}</div>
          </div>
          <div className="stat">
            <div className="stat-label">勝率</div>
            <div className="stat-value" style={{ color: "var(--green)" }}>{fmtPct(summary.winrate)}</div>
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
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th className="num">#</th><th>時間</th><th>模式</th><th>方位</th>
                <th>我方 Pick</th><th>對手 Pick</th><th>我方 Ban</th>
                <th>結果</th><th>操作</th></tr>
            </thead>
            <tbody>
              {(data?.rows || []).map((r: any) => (
                <tr key={r.id}>
                  <td className="num mute2">{r.id}</td>
                  <td className="mono small" style={{ whiteSpace: "nowrap" }}>{r.created_at}</td>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>{r.mode}{r.difficulty ? ` · ${r.difficulty}` : ""}</td>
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
                    <button className="btn btn-sm btn-danger" onClick={() => remove(r.id)}>刪除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(!data || data.rows.length === 0) && (
          <div className="empty">
            還沒有記錄。去 <Link to="/battle">AI 對戰（人 vs AI）</Link> 選完一局後，系統會自動記入這裡。
          </div>
        )}
      </div>
    </div>
  );
}
