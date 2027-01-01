import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Lightbulb, Bug, BarChart3, MessageCircle, CheckCircle2 } from "lucide-react";
import { post } from "../api";
import { useAuth } from "../AuthContext";

const CATEGORIES = [
  { key: "feature", label: "功能建議", Icon: Lightbulb },
  { key: "bug", label: "Bug 回報", Icon: Bug },
  { key: "data", label: "數據勘誤", Icon: BarChart3 },
  { key: "other", label: "其他想法", Icon: MessageCircle },
];

export default function Feedback() {
  const { user } = useAuth();
  const [sp] = useSearchParams();
  const fromPath = sp.get("from") || "/";
  const [category, setCategory] = useState("feature");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState("");
  const [includeCtx, setIncludeCtx] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [doneId, setDoneId] = useState<number | null>(null);

  const vp = typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setErr("請至少輸入 5 個字描述你的想法或建議");
      return;
    }
    setErr("");
    setBusy(true);
    try {
      const r = await post("/api/feedback", {
        category,
        message: trimmed,
        contact: contact.trim() || null,
        page_path: includeCtx ? fromPath : null,
        viewport: includeCtx ? vp : null,
        website,
      });
      setDoneId(r.id ?? 0);
      setMessage("");
      setContact("");
      setWebsite("");
    } catch (ex: any) {
      setErr(ex?.message || "送出失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 680 }}>
      <h1 style={{ marginBottom: 4 }}>意見回饋</h1>
      <div className="muted small" style={{ marginBottom: 16 }}>
        歡迎提交功能建議、發現的 Bug、數據勘誤或任何改進想法；免登入即可送出，內容僅供站長檢視。
      </div>
      {doneId !== null ? (
        <div className="card" style={{ borderColor: "var(--green)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 700, color: "var(--green)", marginBottom: 8 }}>
            <CheckCircle2 size={18} strokeWidth={2} /> 已收到你的建議，感謝回饋！
          </div>
          <div className="muted small" style={{ marginBottom: 14 }}>
            {doneId > 0 ? `回饋編號：#${doneId} · ` : ""}我們會定期檢視並持續優化網站體驗。
          </div>
          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={() => setDoneId(null)}>再填寫一則</button>
            <Link to={fromPath !== "/feedback" ? fromPath : "/"} className="btn btn-sm">返回剛才頁面</Link>
          </div>
        </div>
      ) : (
        <form className="card stack" onSubmit={submit} style={{ gap: 14, borderTop: "2px solid var(--accent)" }}>
          {err && <div className="error-box" style={{ marginBottom: 0 }}>{err}</div>}
          <div>
            <div className="small mute2" style={{ marginBottom: 8 }}>意見類型</div>
            <div className="row" style={{ gap: 8 }}>
              {CATEGORIES.map(c => {
                const Icon = c.Icon;
                return (
                <button
                  type="button"
                  key={c.key}
                  className={`chip${category === c.key ? " sel" : ""}`}
                  style={{ padding: "6px 12px", fontSize: 13, gap: 6 }}
                  onClick={() => setCategory(c.key)}
                >
                  <Icon size={14} strokeWidth={1.75} /> {c.label}
                </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <label className="small mute2" htmlFor="fb-msg">建議內容（必填）</label>
              <span className="small mute2 mono">{message.length} / 2000</span>
            </div>
            <textarea
              id="fb-msg"
              rows={6}
              maxLength={2000}
              placeholder="例如：希望某頁新增什麼篩選、遇到什麼 Bug、哪場數據有誤或使用手感建議…"
              value={message}
              onChange={e => setMessage(e.target.value)}
              style={{ width: "100%", resize: "vertical", lineHeight: 1.55 }}
              required
            />
          </div>

          <div>
            <label className="small mute2" htmlFor="fb-contact" style={{ display: "block", marginBottom: 6 }}>
              稱呼 / 聯絡方式（選填，僅站長可見）
            </label>
            <input
              id="fb-contact"
              maxLength={120}
              placeholder="例如：暱稱、Email 或 Discord ID"
              value={contact}
              onChange={e => setContact(e.target.value)}
              style={{ width: "100%" }}
            />
          </div>

          {/* 蜜罐欄位（防 Bot 灌水） */}
          <div style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }} aria-hidden="true">
            <input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
          </div>

          <label className="row small mute2" style={{ gap: 6, cursor: "pointer", userSelect: "none" }}>
            <input type="checkbox" checked={includeCtx} onChange={e => setIncludeCtx(e.target.checked)} />
            <span>附帶來源頁資訊（{fromPath}{vp ? ` · ${vp}` : ""}）{user ? `，帳號：${user.username}` : ""}</span>
          </label>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={busy || message.trim().length < 5}>
              {busy ? "送出中…" : "送出意見"}
            </button>
            <Link to={fromPath !== "/feedback" ? fromPath : "/"} className="btn btn-ghost">取消</Link>
          </div>
        </form>
      )}
    </div>
  );
}
