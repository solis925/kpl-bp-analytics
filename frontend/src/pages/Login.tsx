import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { BrandLogo } from "../components/BrandLogo";
import { patch, post } from "../api";

export default function Login() {
  const { user, login, register, logout, refresh } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [newNick, setNewNick] = useState("");
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      if (mode === "login") await login(username, password);
      else await register(username, password, nickname || username);
      nav("/records");
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const saveNick = async () => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      await patch("/api/auth/nickname", { nickname: newNick });
      await refresh();
      setMsg("暱稱已更新");
      setNewNick("");
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const savePwd = async () => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      await post("/api/auth/password", { old_password: oldPwd, new_password: newPwd });
      setMsg("密碼已更新");
      setOldPwd(""); setNewPwd("");
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  if (user) {
    return (
      <div className="grid g2">
        <div className="card">
          <h1>我的帳號</h1>
          <div className="stack">
            <div className="row"><span className="mute2" style={{ width: 80 }}>用戶名</span><b>{user.username}</b></div>
            <div className="row"><span className="mute2" style={{ width: 80 }}>暱稱</span><b>{user.nickname}</b></div>
            <div className="row"><span className="mute2" style={{ width: 80 }}>註冊時間</span><span>{user.created_at}</span></div>
          </div>
          <div className="divider" />
          <button className="btn btn-danger" onClick={() => { logout(); nav("/"); }}>登出</button>
        </div>

        <div className="card">
          <h2>修改資料</h2>
          {err && <div className="error-box">{err}</div>}
          {msg && <div className="pill pill-green" style={{ marginBottom: 10 }}>{msg}</div>}
          <h3>改暱稱</h3>
          <div className="row" style={{ marginBottom: 14 }}>
            <input placeholder="新暱稱（1-24 字）" value={newNick} onChange={e => setNewNick(e.target.value)} />
            <button className="btn btn-sm btn-primary" disabled={busy || !newNick.trim()} onClick={saveNick}>儲存</button>
          </div>
          <h3>改密碼</h3>
          <div className="stack">
            <input type="password" placeholder="原密碼" value={oldPwd} onChange={e => setOldPwd(e.target.value)} />
            <input type="password" placeholder="新密碼（至少 6 字）" value={newPwd} onChange={e => setNewPwd(e.target.value)} />
            <button className="btn btn-sm btn-primary" disabled={busy || !oldPwd || !newPwd} onClick={savePwd}>更新密碼</button>
          </div>
        </div>
      </div>
    );
  }

  return (
      <div style={{ maxWidth: 420, margin: "40px auto" }}>
      <div className="card" style={{ borderTop: "2px solid var(--accent)" }}>
        <div className="row" style={{ gap: 10, marginBottom: 12 }}>
          <BrandLogo size={54} />
          <div className="brand-copy">
            <h1 style={{ marginBottom: 0, fontSize: 20, lineHeight: 1.2 }}>{mode === "login" ? "登入 KPL 戰情室" : "註冊新帳號"}</h1>
            <div className="muted small" style={{ lineHeight: 1.2 }}>個人 BP 記錄與風格分析</div>
          </div>
        </div>
        {err && <div className="error-box">{err}</div>}
        <div className="stack">
          <div>
            <label htmlFor="auth-user" className="small mute2" style={{ display: "block", marginBottom: 4 }}>用戶名</label>
            <input id="auth-user" style={{ width: "100%" }} placeholder="3-24 字，英數字" value={username}
                   onChange={e => setUsername(e.target.value)} autoComplete="username" />
          </div>
          <div>
            <label htmlFor="auth-pwd" className="small mute2" style={{ display: "block", marginBottom: 4 }}>密碼</label>
            <input id="auth-pwd" style={{ width: "100%" }} type="password" placeholder="至少 6 字" value={password}
                   onChange={e => setPassword(e.target.value)} autoComplete="current-password"
                   onKeyDown={e => e.key === "Enter" && submit()} />
          </div>
          {mode === "register" && (
            <div>
              <label htmlFor="auth-nick" className="small mute2" style={{ display: "block", marginBottom: 4 }}>暱稱（選填）</label>
              <input id="auth-nick" style={{ width: "100%" }} placeholder="留空則同用戶名" value={nickname}
                     onChange={e => setNickname(e.target.value)} />
            </div>
          )}
          <button className="btn btn-primary" disabled={busy || !username || !password} onClick={submit}>
            {busy ? "處理中…" : mode === "login" ? "登入" : "註冊並登入"}
          </button>
          <div className="small muted" style={{ textAlign: "center" }}>
            {mode === "login" ? "還沒有帳號？" : "已有帳號？"}
            <button
              type="button"
              style={{
                marginLeft: 6, cursor: "pointer", background: "none", border: "none",
                padding: 0, color: "var(--accent)", font: "inherit", fontWeight: 600,
              }}
              onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}
            >
              {mode === "login" ? "註冊" : "登入"}
            </button>
          </div>
        </div>
      </div>
      <div className="small mute2" style={{ textAlign: "center" }}>
        密碼用 PBKDF2 雜湊儲存，明文不會落盤。
      </div>
    </div>
  );
}
