import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageSquare, FileText, Swords, SearchCheck } from "lucide-react";
import { post, get, apiUrl, fmtPct, fmtNum } from "../api";
import { HeroIcon } from "../HeroIcon";
import { toSimplified, toTraditional } from "../locale";

type Msg = { id: number; role: "user" | "bot"; text: string; tool?: string; done?: boolean };

const SCENARIOS = [
  { k: "ask", label: "問數據", Icon: MessageSquare },
  { k: "report", label: "賽前報告", Icon: FileText },
  { k: "bp", label: "BP 建議", Icon: Swords },
  { k: "review", label: "賽後復盤", Icon: SearchCheck },
];

export default function Advisor() {
  const [sp] = useSearchParams();
  const [scenario, setScenario] = useState(() => (sp.get("review") ? "review" : "ask"));
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState<any>(null);
  const [teams, setTeams] = useState<string[]>([]);
  const [ta, setTa] = useState("");
  const [tb, setTb] = useState("");
  const [blueSide, setBlueSide] = useState<"A" | "B">("A");
  const [reportRes, setReportRes] = useState<any>(null);

  const [games, setGames] = useState<any[]>([]);
  const [gameId, setGameId] = useState(sp.get("review") || "");
  const [reviewRes, setReviewRes] = useState<any>(null);

  const [blue, setBlue] = useState("");
  const [red, setRed] = useState("");
  const [side, setSide] = useState("B");
  const [bpRes, setBpRes] = useState<any>(null);

  const msgIdRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    get("/api/meta").then(m => { setMeta(m); setTeams(m.teams || []); }).catch(() => {});
    get("/api/games?limit=150").then(d => setGames(d.games || [])).catch(() => {});
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const runReviewById = async (gid: string) => {
    if (!gid) return;
    setBusy(true); setErr("");
    try {
      const r = await post("/api/advisor/review", { game_id: gid });
      setReviewRes(r);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // 從對局詳情頁帶 ?review=<id> 跳過來時自動執行復盤
  useEffect(() => {
    const rid = sp.get("review");
    if (rid) {
      setScenario("review");
      setGameId(rid);
      runReviewById(rid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const askStream = async (overrideQ?: string) => {
    const q = (overrideQ ?? input).trim();
    if (!q || busy) return;
    setBusy(true); setErr("");
    const userId = msgIdRef.current++;
    const botId = msgIdRef.current++;
    setMsgs(x => [...x, { id: userId, role: "user", text: q, done: true }, { id: botId, role: "bot", text: "", done: false }]);
    setInput("");
    let acc = "";
    let tool = "";
    try {
      const res = await fetch(apiUrl("/api/advisor/chat/stream"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const part of parts) {
          const lines = part.split("\n");
          const ev = lines.find(l => l.startsWith("event: "))?.slice(7).trim();
          const dataLine = lines.find(l => l.startsWith("data: "))?.slice(6);
          if (!dataLine) continue;
          const data = JSON.parse(dataLine);
          if (ev === "tool") tool = data.tool;
          if (ev === "token") {
            acc += data.text;
            setMsgs(x => x.map(m => m.id === botId ? { ...m, text: acc, tool } : m));
          }
          if (ev === "error") {
            acc = "發生錯誤：" + (data.message || "未知錯誤");
            setMsgs(x => x.map(m => m.id === botId ? { ...m, text: acc, done: true } : m));
          }
          if (ev === "done") {
            acc = data.answer || acc;
            setMsgs(x => x.map(m => m.id === botId ? { ...m, text: acc, tool, done: true } : m));
          }
        }
      }
      setMsgs(x => x.map(m => m.id === botId ? { ...m, done: true } : m));
    } catch (e: any) {
      setMsgs(x => x.map(m => m.id === botId ? { ...m, text: "發生錯誤：" + e.message, done: true } : m));
    } finally { setBusy(false); }
  };

  const runReport = async () => {
    if (!ta || !tb) return;
    setBusy(true); setErr("");
    try {
      setReportRes(await post("/api/advisor/report", { team_a: ta, team_b: tb, blue_side: blueSide }));
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const runBp = async () => {
    setBusy(true); setErr("");
    try {
      setBpRes(await post("/api/advisor/bp", {
        blue: blue.split(/[,，\s]+/).filter(Boolean),
        red: red.split(/[,，\s]+/).filter(Boolean),
        side,
      }));
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <h1 style={{ marginBottom: 4 }}>AI 參謀</h1>
      <div className="muted small" style={{ marginBottom: 14 }}>
        基於 KPL 實戰數據與陣容勝率分析系統，所有數字均來自真實統計，支援戰隊簡稱查詢。
      </div>

      <div className="tabs tabs-scroll">
        {SCENARIOS.map(s => {
          const Icon = s.Icon;
          return (
          <div key={s.k} className={`tab ${scenario === s.k ? "active" : ""}`}
               style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
               onClick={() => { setScenario(s.k); setErr(""); }}>
            <Icon size={14} strokeWidth={1.75} /> {s.label}
          </div>
          );
        })}
      </div>

      {err && <div className="error-box">{err}</div>}

      {scenario === "ask" && (
        <div className="card advisor-chat-card" style={{ display: "flex", flexDirection: "column", height: "calc(100dvh - 280px)", minHeight: 380 }}>
          <div style={{ flex: 1, overflowY: "auto", paddingRight: 6 }}>
            {msgs.length === 0 && (
              <div className="empty">
                <div style={{ marginBottom: 12 }}>試試這些問題（點擊即問）：</div>
                <div className="row" style={{ justifyContent: "center", gap: 8 }}>
                  {["敖隐 勝率多少", "盾山 艾琳 勝率", "敖隐 對 百里守约", "WB 近況怎樣",
                    "WB 輸紅後選哪邊", "WB 對 JDG 交手紀錄", "被 Ban 最多英雄", "勝率最高英雄"].map(q => (
                    <span key={q} className="chip" onClick={() => askStream(q)}>{q}</span>
                  ))}
                </div>
              </div>
            )}
            {msgs.map(m => (
              <div key={m.id} style={{ marginBottom: 14, display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
                <div style={{
                  maxWidth: "78%", padding: "10px 14px", borderRadius: 12,
                  background: m.role === "user" ? "color-mix(in srgb, var(--accent) 18%, transparent)" : "var(--bg-soft)",
                  border: "1px solid var(--bd)", whiteSpace: "pre-wrap", fontSize: 13.5,
                }}>
                  {m.tool && <div className="small mute2" style={{ marginBottom: 4 }}>工具：{m.tool}</div>}
                  {m.text || (!m.done ? <span className="spinner" /> : "（無內容）")}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="row advisor-input-row" style={{ marginTop: 12, flexWrap: "nowrap" }}>
            <input style={{ flex: 1, minWidth: 0, fontSize: 13 }} placeholder="問 KPL 數據（如 WB、敖隐）…"
                   value={input} onChange={e => setInput(e.target.value)}
                   onKeyDown={e => e.key === "Enter" && askStream()} disabled={busy} />
            <button className="btn btn-primary" style={{ flexShrink: 0, whiteSpace: "nowrap" }} disabled={busy || !input.trim()} onClick={() => askStream()}>
              {busy ? "思考中…" : "送出"}
            </button>
            <button className="btn btn-sm" style={{ flexShrink: 0, whiteSpace: "nowrap" }} onClick={() => setMsgs([])}>清空</button>
          </div>
        </div>
      )}

      {scenario === "report" && (
        <div className="grid g2">
          <div className="card">
            <h2>賽前分析報告</h2>
            <div className="stack">
              <select value={ta} onChange={e => setTa(e.target.value)}>
                <option value="">選擇戰隊 A…</option>
                {teams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={tb} onChange={e => setTb(e.target.value)}>
                <option value="">選擇戰隊 B…</option>
                {teams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={blueSide} onChange={e => setBlueSide(e.target.value as "A" | "B")}>
                <option value="A">藍方 = 戰隊 A（{ta || "未選"}）</option>
                <option value="B">藍方 = 戰隊 B（{tb || "未選"}）</option>
              </select>
              <button className="btn btn-primary" disabled={busy || !ta || !tb || ta === tb} onClick={runReport}>
                {busy ? "生成中…" : "生成報告"}
              </button>
            </div>
          </div>
          <div className="card">
            <h2>報告輸出</h2>
            {reportRes ? (
              <div className="stack">
                {(reportRes.sections || []).map((s: any, j: number) => (
                  <div key={j}>
                    <h3 style={{ color: "var(--accent)" }}>{s.title}</h3>
                    {s.lines.map((line: string, k: number) => (
                      <div key={k} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--bd)", marginBottom: 5 }}>{line}</div>
                    ))}
                  </div>
                ))}
              </div>
            ) : <div className="empty">選擇兩隊後按「生成報告」</div>}
          </div>
        </div>
      )}

      {scenario === "bp" && (
        <div className="grid g2">
          <div className="card">
            <h2>BP 建議</h2>
            <div className="stack">
              <input placeholder="藍方已選（逗號或空格分隔，例如：敖隐, 盾山）" value={blue} onChange={e => setBlue(e.target.value)} />
              <input placeholder="紅方已選（可留空）" value={red} onChange={e => setRed(e.target.value)} />
              <div className="row" style={{ gap: 6 }}>
                <span className="small mute2">快速填入：</span>
                <span className="chip sm" onClick={() => { setBlue("敖隐, 盾山"); setRed("大司命"); setSide("B"); }}>敖隐+盾山 vs 大司命</span>
                <span className="chip sm" onClick={() => { setBlue("海月"); setRed("苏烈, 苍"); setSide("R"); }}>海月 vs 苏烈+苍</span>
              </div>
              <select value={side} onChange={e => setSide(e.target.value)}>
                <option value="B">我是藍方</option>
                <option value="R">我是紅方</option>
              </select>
              <div className="row">
                <button className="btn btn-primary" disabled={busy} onClick={runBp}>{busy ? "分析中…" : "取得建議"}</button>
                <button className="btn btn-sm" onClick={() => { setBlue(""); setRed(""); setBpRes(null); }}>清空</button>
              </div>
            </div>
          </div>
          <div className="card">
            <h2>建議輸出</h2>
            {bpRes ? (
              <div>
                <div className="stat" style={{ marginBottom: 10 }}>
                  <div className="stat-label">當前陣容 {bpRes.side_cn}勝率</div>
                  <div className="stat-value" style={{ fontSize: 24 }}>
                    {fmtPct(bpRes.current_winrate?.[bpRes.side === "B" ? "blue_winrate" : "red_winrate"])}
                  </div>
                </div>
                <h3>推薦 Pick</h3>
                {(bpRes.pick || []).map((p: any, j: number) => {
                  const myWr = p.my_winrate ?? (bpRes.side === "R" ? 1 - p.projected : p.projected);
                  return (
                    <div key={j} style={{ marginBottom: 8, paddingLeft: 10, borderLeft: "2px solid var(--green)" }}>
                      <span className="hero-inline">
                        <HeroIcon name={p.hero} size={22} /><b>{p.hero}</b>
                      </span>
                      <span className="small mute2" style={{ marginLeft: 8 }}>
                        預估{bpRes.side_cn}勝率 {fmtPct(myWr)} · 增量 {(p.delta ?? 0) > 0 ? "+" : ""}{((p.delta ?? 0) * 100).toFixed(1)}pp
                      </span>
                      <div className="small mute2">{p.reason}</div>
                    </div>
                  );
                })}
                <h3 style={{ marginTop: 12 }}>推薦 Ban</h3>
                {(bpRes.ban || []).map((p: any, j: number) => (
                  <div key={j} style={{ marginBottom: 6, paddingLeft: 10, borderLeft: "2px solid var(--red)" }}>
                    <span className="hero-inline">
                      <HeroIcon name={p.hero} size={22} ban /><b>{p.hero}</b>
                    </span>
                    <div className="small mute2">{p.reason}</div>
                  </div>
                ))}
                {bpRes.conditional_ban?.length > 0 && (
                  <>
                    <h3 style={{ marginTop: 12 }}>條件式二輪 Ban</h3>
                    <div className="row" style={{ gap: 5 }}>
                      {bpRes.conditional_ban.map((c: any, j: number) => (
                        <span key={j} className="chip ban" style={{ gap: 5 }}>
                          <HeroIcon name={c.hero} size={18} ban />{c.hero}
                        </span>
                      ))}
                    </div>
                    <div className="small mute2" style={{ marginTop: 6 }}>{bpRes.conditional_ban_note}</div>
                  </>
                )}
              </div>
            ) : <div className="empty">輸入或留空陣容後按「取得建議」</div>}
          </div>
        </div>
      )}

      {scenario === "review" && (
        <ReviewTab games={games} gameId={gameId} setGameId={setGameId} busy={busy} runReviewById={runReviewById} reviewRes={reviewRes} />
      )}
    </div>
  );
}

function ReviewTab({
  games, gameId, setGameId, busy, runReviewById, reviewRes,
}: {
  games: any[];
  gameId: string;
  setGameId: (v: string) => void;
  busy: boolean;
  runReviewById: (gid: string) => void;
  reviewRes: any;
}) {
  const [kw, setKw] = useState("");
  const shownGames = useMemo(() => {
    const s = kw.trim().toLowerCase();
    if (!s) return games;
    const kws = [s, toSimplified(s), toTraditional(s)];
    return games.filter(g => {
      const txt = `${g.date || ""} ${g.blue_team || ""} ${g.red_team || ""} ${g.stage || ""}`.toLowerCase();
      return kws.some(k => txt.includes(k));
    });
  }, [games, kw]);

  return (
    <div className="grid g2">
      <div className="card">
        <h2>賽後復盤</h2>
        <div className="stack">
          <input
            placeholder="篩選戰隊或日期（例如：WB、AG、2026-11）…"
            value={kw}
            onChange={e => setKw(e.target.value)}
          />
          <select value={gameId} onChange={e => setGameId(e.target.value)}>
            <option value="">選擇對局（共 {shownGames.length} 場）…</option>
            {shownGames.map(g => (
              <option key={g.id} value={g.id}>
                {g.date} 第 {(g.idx ?? 0) + 1} 局 · {g.blue_team} vs {g.red_team}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" disabled={busy || !gameId} onClick={() => runReviewById(gameId)}>
            {busy ? "復盤中…" : "復盤"}
          </button>
        </div>
      </div>
      <div className="card">
        <h2>復盤結果</h2>
        {reviewRes ? (
          <div className="stack">
            {(reviewRes.summary || []).map((s: string, j: number) => (
              <div key={j} className="small" style={{ paddingLeft: 10, borderLeft: "2px solid var(--accent)" }}>{s}</div>
            ))}
            {reviewRes.key_swings?.length > 0 && (
              <>
                <h3 style={{ marginTop: 10 }}>關鍵手</h3>
                {reviewRes.key_swings.slice(0, 3).map((s: any, j: number) => (
                  <div key={j} className="small">
                    第 {s.hand} 手 {s.hero}（{s.side === "B" ? "藍" : "紅"}）
                    <span style={{ color: (s.delta ?? 0) > 0 ? "var(--blue)" : "var(--red)" }}>
                      {" "}{(s.delta ?? 0) > 0 ? "+" : ""}{((s.delta ?? 0) * 100).toFixed(1)}pp
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : <div className="empty">選擇對局後按「復盤」</div>}
      </div>
    </div>
  );
}
