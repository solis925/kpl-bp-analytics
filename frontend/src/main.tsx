import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./AuthContext";
import { applyLang, getLang } from "./locale";
import "./styles.css";

// 首幀渲染前即套用預設語系（zh-Hans）與主題，避免標題與主題閃爍
applyLang(getLang());
try {
  const savedTheme = localStorage.getItem("kpl_theme");
  document.documentElement.setAttribute("data-theme", savedTheme === "light" ? "light" : "dark");
} catch {}

// ECharts 由本地 vendor 檔載入（index.html 內 <script>），不依賴 CDN
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </HashRouter>
  </React.StrictMode>
);
