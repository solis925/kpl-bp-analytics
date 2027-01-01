<a id="zh-hant"></a>

# KPL 職業聯賽實戰數據分析與 AI BP 戰術決策平台

> [简体中文（默认）](#zh-hans) · **繁體中文** · [English](#en)
>
> **Live Demo（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/

> 基於 **2026–2027 KPL 5 大賽季 1,606 場完整實戰數據**（33 支戰隊、116 位聯賽登場英雄、141 位完整英雄名單）打造的電競賽訓與數據可視化系統，整合 **Walk-Forward 時序勝率評估、Wilson 信心區間與貝葉斯收縮統計、BO 全局 BP 狀態機與轉播級沙盤推演、BO 敗方選邊預測 V4、實時串流 AI 參謀與站內意見回饋**。

---

## 核心功能與技術亮點

### 1. 電競轉播級 KPL 20 手全局 BP 模擬系統（AI 對戰 ＆ 雙邊沙盤）
- **單一最強 Master AI ＆ 嚴格狀態機校驗**：完整建模 KPL 標準 20 手 BP（`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`），預設統一啟用最強 Master 戰術引擎，內建系列賽漸進收緊策略與純坦防呆護欄；支援單局、BO5 與 BO7 全局已鎖英雄追蹤、第 7 局互不可見「巔峰對決」全英雄解鎖盲選開牌、完整賽果冠軍卡結算與五路二分圖不衝突校驗。
- **全局英雄池三態標識 ＆ 轉播視聽體驗**：支援曜石（深色預設）與玉石（淺色）雙主題、兩翼與橫排（Ban 置頂）雙佈局，英雄池與圖例條提供三態系列賽已用標識（人機模式 `我用 / 敵用 / 雙用`、沙盤與觀戰模式 `藍用 / 紅用 / 雙用`）；內建 5 首 CC-BY 4.0 配樂（Kevin MacLeod）＋瀏覽器本機音檔分組匯入（IndexedDB 永久保存、語音自動避讓）、135 張高清大原畫與 135 位原版英雄語音開關。
- **戰報圖匯出、鍵盤快捷鍵與賽訓防呆**：對局與系列賽結算支援純前端一鍵匯出 **1600×900 高清轉播戰報圖 PNG**（跟隨曜石／玉石主題，人機鎖滿 10 人前嚴格隱藏勝率）；內建桌機快捷鍵（`/` 搜尋、`Esc` 清除、`0` / `1–5` 切五路、`Ctrl/Cmd+Z` 撤回）；人機期間由後端權威隱藏即時勝率、選完 10 人即解鎖並自動同步記入個人戰術復盤儀表板；Ban 階段自動鎖定敵方已用英雄（「敵鎖」），全站均附實時思考／載入秒數提示與跨局快照還原。

### 2. Walk-Forward 勝率預測、藍紅雙邊診斷與 BO 敗方選邊模型 V4
- **防數據洩漏時序評估與對位校準**：全數戰隊 Elo（90 天時間半衰期、階段加權與藍紅補正）與預測模型均採嚴格 **Walk-Forward 時間序滾動評估**，並完成全庫 1,606 場對位與局部陣容倒掛審計校準（高樣本同路／全局 1v1 與 2v2 倒掛清零，全期與純未來 OOS 全面提升）。
- **藍紅雙邊陣容預測 ＆ 首發 5 人選手模擬**：提供藍紅一鍵互換（含選邊差對照）、藍／紅雙邊弱勢位微調建議與一鍵套用替換、雙方歷史對位明細與隊內協同對照、隨機載入近期 KPL 實戰對局；並支援**首發 5 人選手模擬**（跨轉會 Player-Elo 勝率融合＋選手絕活 BP 選角與針對 Ban，選隊自動帶入最新首發並可自由換人模擬輪換或轉會）。
- **BO 敗方選邊預測 V4 ＆ 雙情境敏感度**：結合動態版本 Offset GLM、在線 L2 校準轉移先驗與戰隊傾向，支援同英雄池下「輸紅 vs 輸藍」雙情境敏感度對照與「抽一場真實 KPL 系列賽現場實測」。

### 3. 全方位數據研究、互動式 AI 參謀與極致載入體驗
- **多賽季合併統計、備戰手冊與互動閉環**：支援 5 賽季倒序多選合併查詢、條件組合勝率（附 `n`、Wilson 95% 區間、貝葉斯收縮值與可信度）、英雄 BP 備戰手冊（20 手優先級、藍紅偏移、克制/搭檔一鍵試陣與簡報複製）、戰隊任選對手 H2H 實時對比、進階分析全分頁篩選與一鍵試陣、對局詳情直達陣容預測／沙盤推演（支援 `1×/2×` 倍速與方向鍵逐手回放）以及個人 BP 戰術復盤儀表板（4 維拆解、篩選、CSV 與一鍵復盤）。
- **互動式零幻覺 AI 參謀（SSE 串流）＆ 意見回饋**：升級雙陣營視覺化 BP 參謀推演台（一鍵鎖入候選並續算下一手）、賽前／賽後報告一鍵複製與 Markdown 戰報匯出，並提供免登入站內意見回饋入口。
- **極致首屏與 API 載入加速**：後端實作唯讀連線復用、資料庫複合索引、LRU 預序列化快取、GZip 壓縮與首屏優先分段預熱；前端採用非同步圖表載入、16 路由按需拆包、HTML 首幀零 preflight 預取與快取瞬顯，顯著壓縮首屏阻塞體積與回應延遲。

---

## 系統架構（前後端分離 ＆ 免費多平台鏡像部署）

- **線上展示（GitHub Pages）**：`https://solis925.github.io/kpl-bp-analytics/`
- **開箱即用多平台免費鏡像**：同時相容 **GitHub Pages、Cloudflare Pages、騰訊雲 EdgeOne Pages、Vercel**，內建同源 `/api/*` 邊緣反代（支援 SSE 無緩衝串流與嚴格防 SSRF 校驗，詳見 `docs/FREE_MIRROR_DEPLOY.md`）。

```text
GitHub Pages / Cloudflare / EdgeOne / Vercel（純靜態 SPA ＋ 可選同源 /api/* 邊緣反代）
   │  HashRouter + BASE_URL + HTTPS（零 preflight 或同源邊緣轉發）
   ▼
雲端 Docker 容器（FastAPI + 唯讀賽事庫 + 背景啟動預熱 + 戰術決策與勝率評估引擎）
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite（個人帳號、人機對戰紀錄與站內意見回饋持久化）
```

## 本機開發啟動

```bash
# 後端依賴（輕量推論）
pip install -r backend/requirements.txt

# 前端建置與本機啟動
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```

## 音訊授權鳴謝

- 內建 BP 背景配樂來源：Kevin MacLeod（`incompetech.com`），依 Creative Commons: By Attribution 4.0（CC-BY 4.0）授權使用。

---

<a id="zh-hans"></a>

# KPL 职业联赛实战数据分析与 AI BP 战术决策平台

> **简体中文（默认）** · [繁體中文](#zh-hant) · [English](#en)
>
> **在线演示（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/

> 基于 **2026–2027 KPL 5 大赛季 1,606 场完整实战数据**（33 支战队、116 位联赛登场英雄、141 位完整英雄名单）打造的电竞训赛与数据可视化系统，整合 **Walk-Forward 时序胜率评估、Wilson 置信区间与贝叶斯收缩统计、BO 全局 BP 状态机与转播级沙盘推演、BO 败方选边预测 V4、实时流式 AI 参谋与站内意见反馈**。

## 核心功能与技术亮点

### 1. 电竞转播级 KPL 20 手全局 BP 模拟系统（AI 对战 ＆ 双边沙盘）
- **单一最强 Master AI ＆ 严格状态机校验**：完整建模 KPL 标准 20 手 BP（`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`），默认统一启用最强 Master 战术引擎，内置系列赛渐进收紧策略与纯坦防呆护栏；支持单局、BO5 与 BO7 全局已锁英雄追踪、第 7 局互不可见「巅峰对决」全英雄解锁盲选开牌、完整赛果冠军卡结算与五路二分图不冲突校验。
- **全局英雄池三态标识 ＆ 转播视听体验**：支持曜石（深色默认）与玉石（浅色）双主题、两翼与横排（Ban 置顶）双布局，英雄池与图例条提供三态系列赛已用标识（人机模式 `我用 / 敌用 / 双用`、沙盘与观战模式 `蓝用 / 红用 / 双用`）；内置 5 首 CC-BY 4.0 配乐（Kevin MacLeod）＋浏览器本地音频分组导入（IndexedDB 永久保存、语音自动避让）、135 张高清大原画与 135 位原版英雄语音开关。
- **战报图导出、键盘快捷键与赛训防呆**：对局与系列赛结算支持纯前端一键导出 **1600×900 高清转播战报图 PNG**（跟随曜石／玉石主题，人机锁满 10 人前严格隐藏胜率）；内置桌面快捷键（`/` 搜索、`Esc` 清除、`0` / `1–5` 切五路、`Ctrl/Cmd+Z` 撤回）；人机期间由后端权威隐藏实时胜率、选完 10 人即解锁并自动同步记入个人战术复盘仪表板；Ban 阶段自动锁定敌方已用英雄（「敌锁」），全站均附实时思考／加载秒数提示与跨局快照还原。

### 2. Walk-Forward 胜率预测、蓝红双边诊断与 BO 败方选边模型 V4
- **防数据泄漏时序评估与对位校准**：全部战队 Elo（90 天时间半衰期、阶段加权与蓝红修正）与预测模型均采用严格 **Walk-Forward 时间序滚动评估**，并完成全库 1,606 场对位与局部阵容倒挂审计校准（高样本同路／全局 1v1 与 2v2 倒挂清零，全期与纯未来 OOS 全面提升）。
- **蓝红双边阵容预测 ＆ 首发 5 人选手模拟**：提供蓝红一键互换（含选边差对照）、蓝／红双边弱势位微调建议与一键套用替换、双方历史对位明细与队内协同对照、随机加载近期 KPL 实战对局；并支持**首发 5 人选手模拟**（跨转会 Player-Elo 胜率融合＋选手绝活 BP 选角与针对 Ban，选队自动带入最新首发并可自由换人模拟轮换或转会）。
- **BO 败方选边预测 V4 ＆ 双情境敏感度**：结合动态版本 Offset GLM、在线 L2 校准转移先验与战队倾向，支持同英雄池下「输红 vs 输蓝」双情境敏感度对照与「抽一场真实 KPL 系列赛现场实测」。

### 3. 全方位数据研究、交互式 AI 参谋与极致加载体验
- **多赛季合并统计、备战手册与交互闭环**：支持 5 赛季倒序多选合并查询、条件组合胜率（附 `n`、Wilson 95% 区间、贝叶斯收缩值与可信度）、英雄 BP 备战手册（20 手优先级、蓝红偏移、克制/搭档一键试阵与简报复制）、战队任选对手 H2H 实时对比、进阶分析全分页筛选与一键试阵、对局详情直达阵容预测／沙盘推演（支持 `1×/2×` 倍速与方向键逐手回放）以及个人 BP 战术复盘仪表板（4 维拆解、筛选、CSV 与一键复盘）。
- **交互式零幻觉 AI 参谋（SSE 流式）＆ 意见反馈**：升级双阵营可视化 BP 参谋推演台（一键锁入候选并续算下一手）、赛前／赛后报告一键复制与 Markdown 战报导出，并提供免登录站内意见反馈入口。
- **极致首屏与 API 加载加速**：后端实现只读连接复用、数据库复合索引、LRU 预序列化缓存、GZip 压缩与首屏优先分段预热；前端采用异步图表加载、16 路由按需拆包、HTML 首帧零 preflight 预取与缓存瞬显，显著压缩首屏阻塞体积与响应延迟。

## 系统架构（前后端分离 ＆ 免费多平台镜像部署）

- **在线演示（GitHub Pages）**：https://solis925.github.io/kpl-bp-analytics/
- **开箱即用多平台免费镜像**：同时兼容 **GitHub Pages、Cloudflare Pages、腾讯云 EdgeOne Pages、Vercel**，内置同源 `/api/*` 边缘反代（支持 SSE 无缓冲流式与严格防 SSRF 校验，详见 `docs/FREE_MIRROR_DEPLOY.md`）。

```text
GitHub Pages / Cloudflare / EdgeOne / Vercel（纯静态 SPA ＋ 可选同源 /api/* 边缘反代）
   │  HashRouter + BASE_URL + HTTPS（零 preflight 或同源边缘转发）
   ▼
云端 Docker 容器（FastAPI + 只读赛事库 + 后台启动预热 + 战术决策与胜率评估引擎）
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite（个人账号、人机对战记录与站内意见反馈持久化）
```

## 本地开发启动

```bash
# 后端依赖（轻量推理）
pip install -r backend/requirements.txt

# 前端构建与本地启动
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```

## 音频授权鸣谢

- 内置 BP 背景配乐来源：Kevin MacLeod（`incompetech.com`），依 Creative Commons: By Attribution 4.0（CC-BY 4.0）授权使用。

---

<a id="en"></a>

# KPL Esports Analytics & AI Ban/Pick Tactical Platform

> [简体中文（默认）](#zh-hans) · [繁體中文](#zh-hant) · **English**
>
> **Live Demo (GitHub Pages)**: https://solis925.github.io/kpl-bp-analytics/

> An esports analytics, draft simulation, and tactical decision platform built on **1,606 complete 2026–2027 KPL competitive match records across 5 seasons** (33 teams, 116 match-played heroes, 141 full roster heroes), integrating **Walk-Forward temporal win-rate evaluation, Wilson confidence intervals & empirical Bayes shrinkage, Global BP state-machine simulation, BO loser-side selection prediction V4, streaming AI tactical coaching, and in-app feedback**.

## Core Features & Engineering Highlights

### 1. Broadcast-Grade 20-Step KPL Global BP Simulator (vs-AI & Two-Side Sandbox)
- **Single Strongest Master AI & Authoritative State Machine**: Models the full 20-step KPL draft (`1–4 B1` → `5–10 P1` → `11–16 B2` → `17–20 P2`) on the unified Master tactical engine with progressive series tightening and double pure-tank guardrails; supports Single-Game, BO5, and BO7 global hero-lock tracking, Game-7 full-roster unlocked blind-pick Finale mode, complete series champion settlement cards, and bipartite 5-lane conflict validation.
- **Tri-State Series Pool Badges & Broadcast Audio-Visual Suite**: Offers Obsidian (default dark) and Jade (light) themes, Wings and Strip (top-pinned Bans) layouts, and tri-state series hero-pool badges with a legend bar (`Self / Opp / Both` in vs-AI mode; `Blue / Red / Both` in Sandbox/Spectator mode), paired with 5 built-in CC-BY 4.0 tracks (Kevin MacLeod), browser-local IndexedDB audio import with voice ducking, 135 WebP splash arts, and a 135-hero original voice toggle.
- **Poster Export, Keyboard Shortcuts & Training Guardrails**: Exports **1600×900 broadcast battle-report PNG posters** purely on-device (Obsidian/Jade themed; hides win-rate in vs-AI until all 10 picks lock), provides desktop drafting shortcuts (`/` search, `Esc` clear, `0` / `1–5` lanes, `Ctrl/Cmd+Z` undo), keeps vs-AI win rates masked by the backend until 10-pick lock-in, auto-syncs human-vs-AI games to the personal tactical review dashboard, locks opponent series-used heroes in bans, and shows real-time elapsed wait timers with cross-game snapshot undo.

### 2. Walk-Forward Win-Rate Modeling, Two-Side Lineup Diagnostics & BO Loser Side Predictor V4
- **Leakage-Free Evaluation & Matchup Calibration**: Team Elo ratings (90-day half-life, stage weighting, blue/red offset) and predictive models are strictly evaluated via **Walk-Forward out-of-time validation**, with full 1,606-match matchup audit calibration eliminating high-sample 1v1 and 2v2 inversion artifacts while improving full-horizon and future OOS accuracy.
- **Two-Side Lineup Diagnostics & 5-Player Roster Simulation**: Supports one-click Blue/Red swap with side-advantage delta comparison, symmetric Blue and Red weak-slot swap suggestions with one-click apply, historical head-to-head matchup and intra-team synergy breakdowns, random recent KPL match loading, plus **5-player starting roster simulation** (cross-transfer Player-Elo win-rate fusion, signature-hero draft bias & targeted bans, auto-filled team lineups with free substitution/transfer overrides).
- **BO Loser Side Predictor V4 & Dual-Scenario Sensitivity**: Combines dynamic meta-offset GLM calibration, online L2 transition priors, and team tendencies, featuring side-by-side dual-scenario sensitivity (`lost on Red` vs `lost on Blue`) and one-click real KPL series context testing.

### 3. Research Lab, Interactive AI Advisor & High-Speed Loading
- **Multi-Season Analytics, Playbooks & Closed-Loop Workflows**: Reverse-chronological multi-season filtering across 5 seasons, conditional combo queries (`n`, 95% Wilson CI, empirical Bayes shrinkage, confidence badges), Hero BP Playbooks (20-step phase priority, side bias, one-click draft trials, brief copy), interactive Team H2H comparisons, Analysis tab filtering with one-click lineup trials, Game Detail direct launch into prediction/sandbox with `1×/2×` speed and arrow-key replay, and a 4-dimension personal BP review dashboard with CSV export.
- **Interactive Grounded AI Advisor (SSE Streaming) & Feedback**: Visual two-side BP advisor workbench (lock recommended picks and continue step-by-step), one-click copy and Markdown `.md` export for pre-match briefs and post-game reviews, plus login-free in-app feedback.
- **End-to-End Startup & API Acceleration**: Thread-local read-only DB connections, composite SQLite indexes, pre-serialized LRU JSON caching, GZip compression, staged non-blocking background warmup, async ECharts loading, 16-route code splitting, zero-preflight cross-origin GET requests, and early HTML prefetching cut first-screen blocking assets and cold-path latency dramatically.

## System Architecture (Decoupled & Free Multi-Mirror Deployment)

- **Live Demo (GitHub Pages)**: https://solis925.github.io/kpl-bp-analytics/
- **Turnkey Free Multi-Platform Mirrors**: Works out of the box on **GitHub Pages, Cloudflare Pages, Tencent Cloud EdgeOne Pages, and Vercel**, bundling same-origin `/api/*` edge proxies with unbuffered SSE streaming and SSRF guards (see `docs/FREE_MIRROR_DEPLOY.md`).

```text
GitHub Pages / Cloudflare / EdgeOne / Vercel (Static SPA + Optional Same-Origin /api/* Edge Proxy)
   │  HashRouter + BASE_URL + HTTPS (Zero-Preflight or Same-Origin Edge Forwarding)
   ▼
Cloud Docker Container (FastAPI + Read-Only Match DB + Background Startup Warmup + Tactical & Win-Rate Engines)
   │  Hrana HTTP v2 (/v2/pipeline)
   ▼
Turso Cloud SQLite (Persistent User Accounts, vs-AI Draft History & In-App Feedback)
```

## Local Development

```bash
# Backend inference dependencies
pip install -r backend/requirements.txt

# Build frontend & start local preview
cd frontend && npm ci && npm run build
cd .. && python run_server.py
```

## Audio Credits

- Built-in BP background music by Kevin MacLeod (`incompetech.com`), licensed under Creative Commons: By Attribution 4.0 (CC-BY 4.0).
