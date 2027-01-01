# 免費多網址鏡像與同源 `/api/*` 反代部署手冊

本倉庫（`solis925/kpl-bp-analytics`）已內建一套同時相容 **GitHub Pages** 與免費靜態／邊緣託管平台（**騰訊雲 EdgeOne Pages 國際版**、**Cloudflare Pages**、**Vercel**）的設定。

> **核心亮點（`$0` 永久免費、一推全同步）**
> 1. **同源 `/api/*` 邊緣反代**：前端建置時不設 `VITE_API_BASE`（預設空字串），所有 `/api/*`（含 AI 參謀 SSE 串流）改由各平台邊緣節點同源轉發至私有後端，無跨源預檢、不暴露後端地址，並繞開直連阻斷。
> 2. **GitHub Pages 零干擾**：`.github/workflows/deploy-pages.yml` 照常以 `VITE_BASE=/kpl-bp-analytics/` 建置，與鏡像平台互不影響。
> 3. **推一次全同步**：往後只要推送一次 `solis925/kpl-bp-analytics` 的 `main` 分支，全部已綁定平台會自動重新建置並上線。

---

## 一、免費平台內地訪問現況與選型對比

| 平台 | 免費額度（常規） | 免費預設子域名在內地直連 | 免費二級域名／自備解析效果 | 對應反代與設定檔 |
| :--- | :--- | :--- | :--- | :--- |
| **騰訊雲 EdgeOne Pages（國際免費版）** | 免費全球邊緣節點與邊緣函數 | 免費預覽域名在內地受合規與時效限制，非內地直連順暢 | **無備案**可選海外全球節點；支援接入免費社群二級域名（或既有已備案網域開內地加速區） | `edgeone.json` + `edge-functions/api/[[default]].js` |
| **Cloudflare Pages** | **無限頻寬**、500 次建置／月、每日 10 萬次 Functions 呼叫 | `*.pages.dev` 在內地多數地區無法直連 | **最推薦（`$0` 高性價比）**：搭配免費社群二級域名走 Cloudflare 全球邊緣網路，無需備案即可穩定覆蓋多數地區 | `functions/api/[[path]].js` |
| **Vercel** | 100 GB 頻寬／月、Hobby 免費邊緣函數 | `*.vercel.app` 在內地多數地區被阻斷或超時 | 可搭配免費社群二級域名並視需要接入 Cloudflare 代理以穩定直連 | `vercel.json` + `api/[...path].js` |

### 實務建議（`$0` 零成本方案）
1. **多入口互備（`$0` 原生免費網址）**：同時掛起 **Cloudflare Pages + EdgeOne Pages + Vercel + GitHub Pages**，不同運營商／網路環境下提供多個免費入口，誰通就用誰。
2. **進階 `$0` 穩定訪問（社群免費二級域名）**：若需在受限網路下更穩定直連，可申請免費社群二級域名（如 `*.dpdns.org`、`*.us.kg` 等開源免費二級域名），將不同子域名分別指向 **Cloudflare Pages** 與 **EdgeOne Pages**（無需花費購買商業域名）。

---

## 二、全平台共通環境變數（只需填 1 個必填項）

在以下任一平台的 **Environment Variables** 頁面新增變數（**切勿把後端網址寫進公開程式碼**）：

| 變數名稱 | 是否必填 | 填寫內容 |
| :--- | :---: | :--- |
| `API_UPSTREAM` | **必填** | 你的後端 API 根網址（例：`https://your-backend-host.example`，**不含結尾斜線**與 `/api`） |
| `API_ALLOWED_ORIGIN` | 選填 | 若後端有額外來源檢查才需設定（例：`https://solis925.github.io`）；一般留空即可，邊緣反代預設自動移除瀏覽器 `Origin` 頭 |
| `VITE_BASE` | 留空即可 | 預設為 `/`（鏡像站走根路徑，**不要**填 `/kpl-bp-analytics/`） |
| `VITE_API_BASE` | 留空即可 | 預設為空字串 `""`，啟用同源 `/api/*` 反代模式 |

---

## 三、三大鏡像平台 3 分鐘點擊綁定步驟

> **共通鐵律**：各鏡像平台的 **Root Directory（根目錄）一律保持預設空值 `/`**，**切勿**改成 `frontend`！這樣平台才能自動載入根目錄的邊緣反代函數。

### 1. 騰訊雲 EdgeOne Pages（國際免費版）
1. 登入 [EdgeOne Pages（國際版）](https://edgeone.ai/products/pages)，使用 GitHub 授權連接 `solis925/kpl-bp-analytics`（分支 `main`）。
2. 專案根目錄已有 `edgeone.json`，平台會自動套用：
   - **Install Command**：`npm --prefix frontend ci`
   - **Build Command**：`npm --prefix frontend run build`
   - **Output Directory**：`frontend/dist`
   - 邊緣函數自動偵測：`edge-functions/api/[[default]].js`
3. 在 **Environment Variables** 新增 `API_UPSTREAM` = `<你的後端 API 根網址>`，點擊 **Deploy**。
4. （可選）在 **Domain Settings** 綁定免費社群二級域名（未備案選「全球可用區（不含中國內地）」；若已有已備案網域可選「中國內地／全球可用區」）。

### 2. Cloudflare Pages
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**，選擇 `solis925/kpl-bp-analytics`。
2. 建置設定填入：
   - **Root directory**：留空（`/`）
   - **Build command**：`npm --prefix frontend ci && npm --prefix frontend run build`
   - **Build output directory**：`frontend/dist`
   - Cloudflare 會自動辨識根目錄的 `functions/api/[[path]].js` 並啟用 Pages Functions。
3. 在 **Settings → Environment variables**（Production 與 Preview 皆可設）新增 `API_UPSTREAM` = `<你的後端 API 根網址>`，保存並重新觸發一次部署。
4. （進階可選）在 **Custom domains** 綁定免費社群二級域名（如 `*.dpdns.org`、`*.us.kg`），擺脫 `*.pages.dev` 在內地的直連阻斷。

### 3. Vercel
1. 登入 [Vercel](https://vercel.com/) → **Add New… → Project** → 匯入 `solis925/kpl-bp-analytics`。
2. 根目錄已有 `vercel.json`，會自動套用 `frontend/dist` 輸出與 `/api/:path*` → `api/[...path].js`（Edge Runtime）路由；**Root Directory** 保持預設 `./`。
3. 展開 **Environment Variables**，新增 `API_UPSTREAM` = `<你的後端 API 根網址>`，點擊 **Deploy**。

---

## 四、內建安全防護與串流支援

四套邊緣反代函數共用同一套嚴格防護規則，零外部依賴：
- **零硬寫後端域名**：反代目標一律從 `API_UPSTREAM` 環境變數讀取；未設定時明確回傳 `503 JSON` 提示。
- **防 SSRF 與路徑穿越**：僅放行 `/api` 與 `/api/*` 路徑；雙重檢驗解碼前後不含 `..`、反斜線 `\`、空字節與雙斜線 `//`，並對 `URL.origin` 做二次斷言；上游請求強制 `redirect: "manual"`，且 3xx 重定向絕不外洩上游域名。
- **標頭清洗與防濫用**：自動移除 hop-by-hop 標頭（`host`、`connection`、`content-length`、`transfer-encoding` 等）、剝除上游 `content-encoding` 以免重複解壓錯亂、**預設封鎖 `X-Admin-Key`** 防止管理介面經公開鏡像暴露；同時正常透傳 `Authorization`、`Content-Type` 與所有業務方法（`GET`/`POST`/`PUT`/`PATCH`/`DELETE`）。
- **原生無緩衝 SSE 串流**：直接流式透傳 `upstreamRes.body`，針對 `text/event-stream`（如 `/api/advisor/chat/stream`）自動附帶 `Cache-Control: no-cache, no-transform` 與 `X-Accel-Buffering: no`。

---

## 五、上線後 3 步快速驗收

假設你的鏡像網址為 `https://<your-mirror-domain>`：

1. **驗證首頁與靜態資產**：瀏覽器開啟 `https://<your-mirror-domain>/`，確認總覽數據載入、英雄頭像與圖表顯示正常，F12 Network 面板中 API 請求全部走同源 `/api/*`（無跨源預檢 `OPTIONS`）。
2. **驗證健康檢查反代**：
   ```bash
   curl -i https://<your-mirror-domain>/api/health
   ```
   預期回傳 `200 OK` 且 JSON 含 `"ok": true`；若尚未設定 `API_UPSTREAM`，應回傳 `503` 提示設定環境變數。
3. **驗證 AI 參謀 SSE 串流**：進入 `#/advisor` 提問，確認文字逐段即時串流輸出（非卡住後整段蹦出）。

> 往後只需把新版本推送到 `solis925/kpl-bp-analytics` 的 `main` 分支，GitHub Pages、EdgeOne Pages、Cloudflare Pages 與 Vercel 四個入口將自動同步更新，完全免手動維護。
