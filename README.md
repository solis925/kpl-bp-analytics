<a id="zh-hant"></a>

# KPL 職業聯賽實戰數據分析與 AI BP 戰術決策平台

> **繁體中文（默認）** · [简体中文](#zh-hans) · [English](#en)
>
> 🔗 **Live Demo（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/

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

---

<a id="zh-hans"></a>

# KPL 职业联赛实战数据分析与 AI BP 战术决策平台

> [繁體中文（默認）](#zh-hant) · **简体中文** · [English](#en)
>
> 🔗 **在线演示（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/

> 基于 **2026 KPL 赛季 806 场完整实战 BP 序列** 打造的电竞训赛与数据可视化系统，整合 **Walk-Forward 时序胜率评估、Wilson 置信区间与贝叶斯收缩统计、BO 全局 BP 状态机与转播级沙盘推演、BO 败方选边预测与实时流式 AI 参谋**。

## 核心功能与技术亮点

### 1. 电竞转播级 KPL 20 手全局 BP 模拟系统（AI 对战 ＆ 双边沙盘）
- **严格后端状态机权威校验**：完整建模 KPL 标准 20 手 BP（`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`），支持单局、BO5 与 BO7 全局已锁英雄追踪、第 7 局互不可见「巅峰对决」盲选开牌与五路二分图不冲突校验。
- **赛训防呆与复盘**：人机对战期间自动隐藏实时胜率防干扰，选完 10 人阵容立即解锁模型胜率条与逐手波动曲线，并仅将人机对局自动同步记入个人风格记录；Ban 阶段自动侦测并锁定敌方全局已用英雄（「敌锁」）避免浪费 Ban 位；支持单步／任意进度点回溯与跨局快照还原。

### 2. Walk-Forward 胜率预测与 BO 败方选边模型 V3
- **防数据泄漏时序评估**：全部战队 Elo（90 天时间半衰期、阶段加权与蓝红修正）与预测模型均采用严格 **Walk-Forward 时间序滚动评估**，确保零未来信息泄漏。
- **BO 败方选边预测 V3**：结合分层经验贝叶斯转移先验、上局蓝红执边、全局剩余强势英雄池差及大比分差推估败方下一局选边倾向。

### 3. 全方位数据研究与 AI 赛训参谋
- **深度研究实验室 ＆ 进阶分析**：条件组合胜率查询（均附 `n`、Wilson 95% 区间、贝叶斯收缩值与样本可信度）、分路对位克制、版本梯队榜与热力图。
- **零幻觉 AI 参谋（SSE 流式）**：通过结构化查询工具直接读取 806 场实战库与模型指标，支持赛前对比报告、实时 BP 推荐与对局复盘。

## 系统架构（前后端分离部署）

- **在线演示（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/

```text
GitHub Pages（纯静态 SPA：React 18 + TypeScript + Vite + ECharts）
   │  HashRouter + BASE_URL + HTTPS CORS
   ▼
Render Free Docker（FastAPI + 只读赛事库 + 战术决策与胜率评估引擎）
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite（个人账号与人机对战记录持久化）
```

## 本地开发启动

```bash
# 后端依赖（轻量推理）
pip install -r backend/requirements.txt

# 前端构建与本地启动
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```

---

<a id="en"></a>

# KPL Esports Analytics & AI Ban/Pick Tactical Platform

> [繁體中文（默認）](#zh-hant) · [简体中文](#zh-hans) · **English**
>
> 🔗 **Live Demo (GitHub Pages)**: https://solis925.github.io/kpl-bp-analytics/

> An esports analytics, draft simulation, and tactical decision platform built on **806 complete 2026 KPL competitive Ban/Pick sequences**, integrating **Walk-Forward temporal win-rate evaluation, Wilson confidence intervals & empirical Bayes shrinkage, Global BP state-machine simulation, BO loser-side selection prediction, and streaming AI tactical coaching**.

## Core Features & Engineering Highlights

### 1. Broadcast-Grade 20-Step KPL Global BP Simulator (vs-AI & Two-Side Sandbox)
- **Authoritative Backend State Machine**: Models the full 20-step KPL draft (`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`) with Single-Game, BO5, and BO7 global hero-lock tracking, Game-7 blind-pick Finale mode, and bipartite 5-lane conflict validation.
- **Training Guardrails & Post-Draft Review**: Live win-rate bars stay hidden during vs-AI drafting to prevent bias, unlock automatically once all 10 picks lock in, and auto-sync only human-vs-AI games to personal history; bans automatically lock opponent series-used heroes to prevent wasted bans; supports single-step rewind, timeline scrubbing, and cross-game snapshot undo.

### 2. Walk-Forward Win-Rate Modeling & BO Loser Side Predictor V3
- **Leakage-Free Temporal Evaluation**: Team Elo ratings (90-day half-life, stage weighting, and blue/red side offset) and predictive models are strictly evaluated via **Walk-Forward out-of-time validation**.
- **BO Loser Side Predictor V3**: Combines hierarchical empirical Bayes transition priors, previous-game side ownership, remaining global power-pool differentials, and series score gap to estimate the loser's next-game side pick.

### 3. Research Lab & Streaming AI Tactical Advisor
- **Deep Research & Advanced Analytics**: Conditional combo win-rate queries (with sample size `n`, 95% Wilson CI, empirical Bayes shrinkage, and confidence badges), lane matchups, meta tier lists, and synergy/counter heatmaps.
- **Grounded AI Advisor (SSE Streaming)**: Queries the 806-match database and predictive engines directly via structured tools for pre-match briefs, real-time draft suggestions, and post-game reviews.

## System Architecture (Decoupled Deployment)

- **Live Demo (GitHub Pages)**: https://solis925.github.io/kpl-bp-analytics/

```text
GitHub Pages (Static SPA: React 18 + TypeScript + Vite + ECharts)
   │  HashRouter + BASE_URL + HTTPS CORS
   ▼
Render Free Docker (FastAPI + Read-Only Match DB + Tactical & Win-Rate Engines)
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite (Persistent User Accounts & vs-AI Draft History)
```

## Local Development

```bash
# Backend inference dependencies
pip install -r backend/requirements.txt

# Build frontend & start local preview
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```
