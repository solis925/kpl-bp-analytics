import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight, Check, Copy, Download, FileText, MessageSquare, SearchCheck, Swords,
} from "lucide-react";
import { post, get, apiUrl } from "../api";
import { toSimplified, toTraditional } from "../locale";
import AdvisorBpWorkbench from "../components/AdvisorBpWorkbench";
import RosterPicker, { EMPTY_ROSTER, getTeamDefaultRoster, toApiPlayers, useRosters, useTeamRosterState } from "../components/RosterPicker";
import {
  buildPrematchBrief, buildReviewBrief, copyTextSafely, downloadMarkdownFile,
} from "../utils/tacticalBrief";

type Msg = { id: number; role: "user" | "bot"; text: string; tool?: string; done?: boolean };

const SCENARIOS = [
  { k: "ask", label: "問數據", Icon: MessageSquare },
  { k: "report", label: "賽前報告", Icon: FileText },
  { k: "bp", label: "BP 建議", Icon: Swords },
  { k: "review", label: "賽後復盤", Icon: SearchCheck },
];

export default function Advisor() {
  const [sp] = useSearchParams();
  const [scenario, setScenario] = useState(() => {
    if (sp.get("review")) return "review";
    const t = sp.get("tab");
    if (t && ["ask", "report", "bp", "review"].includes(t)) return t;
    if (sp.get("blue") || sp.get("red")) return "bp";
    if (sp.get("a") || sp.get("b")) return "report";
    return "ask";
  });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState<any>(null);
  const [teams, setTeams] = useState<string[]>([]);
  const { rosters } = useRosters();
  const {
    blueTeam: ta, setBlueTeam: setTa, setBlueTeamRaw: setTaRaw,
    redTeam: tb, setRedTeam: setTb, setRedTeamRaw: setTbRaw,
    rosterEnabled, setRosterEnabled, setRosterEnabledRaw, manualOffRef,
    bluePlayers: playersA, setBluePlayers: setPlayersA,
    redPlayers: playersB, setRedPlayers: setPlayersB,
    swapTeamRosters,
  } = useTeamRosterState(rosters, sp.get("a") || "", sp.get("b") || "");
  const [blueSide, setBlueSide] = useState<"A" | "B">("A");
  const [reportRes, setReportRes] = useState<any>(null);
  const [reportCopied, setReportCopied] = useState(false);

  const [games, setGames] = useState<any[]>([]);
  const [gameId, setGameId] = useState(sp.get("review") || "");
  const [reviewRes, setReviewRes] = useState<any>(null);

  const initialBlue = useMemo(
    () => (sp.get("blue") || "").split(/[,，\s]+/).filter(Boolean).slice(0, 5),
    [sp],
  );
  const initialRed = useMemo(
    () => (sp.get("red") || "").split(/[,，\s]+/).filter(Boolean).slice(0, 5),
    [sp],
  );
  const initialSide: "B" | "R" = sp.get("side") === "R" ? "R" : "B";

  const msgIdRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const reportGenRef = useRef(0);
  const reportAbortRef = useRef<AbortController | null>(null);
  const lastAutoReportSigRef = useRef("");

  useEffect(() => {
    const ac = new AbortController();
    get("/api/meta", { signal: ac.signal }).then(m => { if (!ac.signal.aborted) { setMeta(m); setTeams(m.teams || []); } }).catch(() => {});
    get("/api/games?limit=150", { signal: ac.signal }).then(d => { if (!ac.signal.aborted) setGames(d.games || []); }).catch(() => {});
    return () => {
      ac.abort();
      streamAbortRef.current?.abort();
      reportAbortRef.current?.abort();
    };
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
    streamAbortRef.current?.abort();
    const ac = new AbortController();
    streamAbortRef.current = ac;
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
        signal: ac.signal,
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
      if (ac.signal.aborted || e?.name === "AbortError") return;
      setMsgs(x => x.map(m => m.id === botId ? { ...m, text: "發生錯誤：" + e.message, done: true } : m));
    } finally {
      if (streamAbortRef.current === ac) streamAbortRef.current = null;
      if (!ac.signal.aborted) setBusy(false);
    }
  };

  const runReport = async (
    a = ta, b = tb, bs = blueSide,
    pa = playersA, pb = playersB, useRoster = rosterEnabled,
  ) => {
    if (!a || !b || a === b) return;
    reportAbortRef.current?.abort();
    const ac = new AbortController();
    reportAbortRef.current = ac;
    const myGen = ++reportGenRef.current;
    setBusy(true); setErr("");
    const paPayload = useRoster ? toApiPlayers(pa) : null;
    const pbPayload = useRoster ? toApiPlayers(pb) : null;
    const blueP = bs === "A" ? paPayload : pbPayload;
    const redP = bs === "A" ? pbPayload : paPayload;
    try {
      const r = await post("/api/advisor/report", {
        team_a: a,
        team_b: b,
        blue_side: bs,
        ...(blueP ? { blue_players: blueP } : {}),
        ...(redP ? { red_players: redP } : {}),
      }, { signal: ac.signal });
      if (myGen === reportGenRef.current && !ac.signal.aborted) setReportRes(r);
    } catch (e: any) {
      if (myGen === reportGenRef.current && !ac.signal.aborted && e?.name !== "AbortError") setErr(e.message);
    } finally {
      if (reportAbortRef.current === ac) reportAbortRef.current = null;
      if (myGen === reportGenRef.current && !ac.signal.aborted) setBusy(false);
    }
  };

  useEffect(() => {
    const a = sp.get("a") || "";
    const b = sp.get("b") || "";
    if (!a || !b || a === b) return;
    const pa = rosters ? getTeamDefaultRoster(rosters, a) : [...EMPTY_ROSTER];
    const pb = rosters ? getTeamDefaultRoster(rosters, b) : [...EMPTY_ROSTER];
    const useR = !manualOffRef.current && (pa.some(Boolean) || pb.some(Boolean));
    const sig = `${a}|${b}|${rosters ? "1" : "0"}|${useR ? "1" : "0"}`;
    if (lastAutoReportSigRef.current === sig) return;
    lastAutoReportSigRef.current = sig;
    setTaRaw(a);
    setTbRaw(b);
    setPlayersA(pa);
    setPlayersB(pb);
    setRosterEnabledRaw(useR);
    setBlueSide("A");
    runReport(a, b, "A", pa, pb, useR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, rosters]);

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
                  maxWidth: "82%", padding: "10px 14px", borderRadius: 10,
                  background: m.role === "user" ? "color-mix(in srgb, var(--accent) 14%, var(--bg-soft))" : "var(--bg-soft)",
                  border: m.role === "user" ? "1px solid color-mix(in srgb, var(--accent) 34%, var(--bd))" : "1px solid var(--bd)",
                  whiteSpace: "pre-wrap", fontSize: 13.5, lineHeight: 1.55,
                }}>
                  {m.tool && <div className="small mute2" style={{ marginBottom: 4 }}>工具：{m.tool}</div>}
                  {m.text || (!m.done ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                      <span className="small mute2">思考中…</span>
                    </span>
                  ) : "（無內容）")}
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
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h2 style={{ marginBottom: 0 }}>賽前分析報告</h2>
              <button className="btn btn-sm" disabled={!ta && !tb} onClick={() => {
                const nextA = tb; const nextB = ta;
                const nextPa = [...playersB]; const nextPb = [...playersA];
                swapTeamRosters();
                if (reportRes && nextA && nextB && nextA !== nextB) {
                  runReport(nextA, nextB, blueSide, nextPa, nextPb, rosterEnabled);
                }
              }}>
                <ArrowLeftRight size={13} strokeWidth={1.75} /> 互換兩隊
              </button>
            </div>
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
              <RosterPicker
                rosters={rosters}
                blueTeam={blueSide === "A" ? ta : tb}
                redTeam={blueSide === "A" ? tb : ta}
                bluePlayers={blueSide === "A" ? playersA : playersB}
                redPlayers={blueSide === "A" ? playersB : playersA}
                onBluePlayersChange={blueSide === "A" ? setPlayersA : setPlayersB}
                onRedPlayersChange={blueSide === "A" ? setPlayersB : setPlayersA}
                enabled={rosterEnabled}
                onEnabledChange={setRosterEnabled}
                title="首發 5 人選手（賽前報告）"
                subtitle="選戰隊自動帶入最新 5 路首發，可隨時替換或清空"
                disabled={busy}
              />
              <button className="btn btn-primary" disabled={busy || !ta || !tb || ta === tb} onClick={() => runReport()}>
                {busy ? "生成中…" : "生成報告"}
              </button>
            </div>
          </div>
          <div className="card">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <h2 style={{ marginBottom: 0 }}>報告輸出</h2>
              {reportRes && (
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-sm" onClick={async () => {
                    const ok = await copyTextSafely(buildPrematchBrief(ta, tb, blueSide, reportRes));
                    if (ok) { setReportCopied(true); setTimeout(() => setReportCopied(false), 1800); }
                  }}>
                    {reportCopied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />}
                    {reportCopied ? "已複製" : "複製簡報"}
                  </button>
                  <button className="btn btn-sm" onClick={() => downloadMarkdownFile(`kpl_prematch_${ta}_vs_${tb}.md`, buildPrematchBrief(ta, tb, blueSide, reportRes))}>
                    <Download size={13} strokeWidth={1.75} /> 匯出 .md
                  </button>
                </div>
              )}
            </div>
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
        <AdvisorBpWorkbench
          heroes={meta?.heroes || []}
          initialBlue={initialBlue}
          initialRed={initialRed}
          initialSide={initialSide}
        />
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
  const [copied, setCopied] = useState(false);
  const shownGames = useMemo(() => {
    const s = kw.trim().toLowerCase();
    if (!s) return games;
    const kws = [s, toSimplified(s), toTraditional(s)];
    return games.filter(g => {
      const txt = `${g.date || ""} ${g.blue_team || ""} ${g.red_team || ""} ${g.stage || ""}`.toLowerCase();
      return kws.some(k => txt.includes(k));
    });
  }, [games, kw]);
  const selectedGame = useMemo(() => games.find(g => String(g.id) === String(gameId)), [games, gameId]);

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
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2 style={{ marginBottom: 0 }}>復盤結果</h2>
          {reviewRes && (
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-sm" onClick={async () => {
                const ok = await copyTextSafely(buildReviewBrief(selectedGame, reviewRes));
                if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
              }}>
                {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />}
                {copied ? "已複製" : "複製復盤"}
              </button>
              <button className="btn btn-sm" onClick={() => downloadMarkdownFile(`kpl_review_${gameId || "game"}.md`, buildReviewBrief(selectedGame, reviewRes))}>
                <Download size={13} strokeWidth={1.75} /> 匯出 .md
              </button>
            </div>
          )}
        </div>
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
