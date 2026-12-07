# KPL 職業聯賽實戰數據分析與 AI BP 戰術決策平台

> 基於 **2026 KPL 賽季 806 場完整實戰 BP 序列** 打造的電競賽訓與數據可視化系統，整合 **Walk-Forward 時序勝率評估、Wilson 信心區間與貝葉斯收縮統計、BO 全局 BP 狀態機與轉播級沙盤推演、BO 敗方選邊預測與實時串流 AI 參謀**。

---

## 核心功能與技術亮點

### 1. 電競轉播級 KPL 20 手全局 BP 模擬系統（AI 對戰 ＆ 雙邊沙盤）
- **嚴格後端狀態機權威校驗**：完整建模 KPL 標準 20 手 BP（`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`），支援單局、BO5 與 BO7 全局已鎖英雄追蹤、第 7 局互不可見「巔峰對決」盲選開牌與五路二分圖不衝突校驗。
- **賽訓防呆與複盤**：人機對戰期間自動隱藏即時勝率防干擾，選完 10 人陣容立即解鎖模型勝率條與逐手波動曲線，並僅將人機對局自動同步記入個人風格紀錄；Ban 階段自動偵測並鎖定敵方全局已用英雄（「敵鎖」）避免浪費 Ban 位；支援單步／任意進度點回溯與跨局快照還原。

### 2. Walk-Forward 勝率預測與 BO 敗方選邊模型 V3
- **防數據洩漏時序評估**：全數戰隊 Elo（90 天時間半衰期、階段加權與藍紅補正）與預測模型均採用嚴格 **Walk-Forward 時間序滾動評估**，確保零未來資訊洩漏。
- **BO 敗方選邊預測 V3**：結合階層經驗貝葉斯轉移先驗、上局藍紅執邊、全局剩餘強勢英雄池差及大比分差推估敗方下一局選邊傾向。

### 3. 全方位數據研究與 AI 賽訓參謀
- **深度研究實驗室 ＆ 進階分析**：條件組合勝率查詢（均附 `n`、Wilson 95% 區間、貝葉斯收縮值與樣本可信度）、分路對位克制、版本梯隊榜與熱力圖。
- **零幻覺 AI 參謀（SSE 串流）**：透過結構化查詢工具直接讀取 806 場實戰庫與模型指標，支援賽前對比報告、即時 BP 推薦與對局復盤。

---

## 系統架構（前後端分離部署）

- **線上展示（GitHub Pages）**：`https://solis925.github.io/kpl-bp-analytics/`

```text
GitHub Pages（純靜態 SPA：React 18 + TypeScript + Vite + ECharts）
   │  HashRouter + BASE_URL + HTTPS CORS
   ▼
Render Free Docker（FastAPI + 唯讀賽事庫 + 戰術決策與勝率評估引擎）
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite（個人帳號與人機對戰紀錄持久化）
```

## 本機開發啟動

```bash
# 後端依賴（輕量推論）
pip install -r backend/requirements.txt

# 前端建置與本機啟動
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```
