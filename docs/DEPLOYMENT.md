# OMO HEALTH 部署指南

## 分支與自動部署

| Git 操作                           | Vercel 環境 |
| ---------------------------------- | ----------- |
| Push master                        | Production  |
| Push feature/*                     | Preview     |
| Pull Request（建立或更新來源提交） | Preview     |
| Merge into master                  | Production  |

其他非正式分支也保留 Vercel 預設 Preview 行為。外部 fork PR 仍可能需要 Vercel 的安全授權。GitHub Actions 僅在 master、feature/** push 和目標為 master 的 PR 執行檢查，不呼叫 Vercel CLI、不需要部署 secrets；Vercel 原生 Git Integration 負責部署。兩者獨立執行，CI 失敗不會自動阻擋已觸發的 Vercel 部署；合併前應檢查結果。

本次唯讀查核 GitHub origin HEAD = refs/heads/master，本機分支 master、origin/master 指向同一提交。未更名分支、建立其他正式分支、修改 GitHub 預設分支或重寫歷史。本機尚未設定 upstream；明確執行 git push origin master 即可，無須改 Git 設定。

## 建置設定

- Node：24.x；本機／CI 固定 24.24.0（.nvmrc），Vercel 的 24.x 修補版本由平台管理。
- pnpm：11.25.0（packageManager）；lockfileVersion 9.0 保留，安全 overrides 與 allowBuilds 保留。
- Install Command：npx --yes pnpm@11.25.0 install --frozen-lockfile。
- Build Command：npx --yes pnpm@11.25.0 run build（執行專案的 pnpm build），即 nuxt generate && node headers.mjs。
- Framework：Other（vercel.json 的 framework: null），Output Directory：.output/public。
- 保留 ssr: false、靜態 SPA，不混用 Nuxt SSR／Vercel Functions preset。
- git.deploymentEnabled: true；沒有 ignoreCommand 或停用 Preview 的分支規則。

目前 Vercel 官方支援 pnpm 11 與 Node 24，沒有依據將 pnpm 降級。安裝與建置命令均明確執行指定 pnpm，無須另設實驗性 Corepack 變數，也不依賴安裝步驟的 PATH 延續到建置步驟。保留 frozen lockfile，安裝仍需要 npm registry 可用。

建置產生的 SW 會預快取 /200 和 /404，但輸出檔名為 200.html 和 404.html；新增這兩條明確映射，避免 404 阻止 SW 安裝。這是本次離線測試確認的路由缺口，並非已取得日誌證實的 Vercel 建置失敗原因。

vercel.json 保留 /records/:path*、/medical/:path*、/timeline、/vet-visit、/settings 到 /index.html 的精確 SPA 重寫。/_nuxt、/icons、/demo、manifest、SW、Workbox、字體和其他資產不使用全域 fallback。安全 headers 保留；sw.js 使用 Cache-Control: no-cache。headers.mjs 在 generate 完成後對 HTML inline scripts 計算 CSP，沒有移除或放寬 CSP。

## Vercel Dashboard 一次性核對

本次沒有可用的 Vercel 帳戶連線或部署日誌，以下為使用者需要核對的設定，並非已套用的遠端變更。

| 位置（Project Settings）                        | 值                                               |
| ----------------------------------------------- | ------------------------------------------------ |
| Git → Connected Git Repository                  | Javion0315/omo-health-app                        |
| Environments → Production → Branch Tracking     | master                                           |
| Build and Deployment → Root Directory           | 專案根目錄（預設空白）                           |
| Build and Deployment → Framework Preset         | Other                                            |
| Build and Deployment → Node.js Version          | 24.x                                             |
| Build and Deployment → Install / Build / Output | 依 vercel.json；移除過時的 Dashboard overrides   |
| Build and Deployment → Ignored Build Step       | Automatic；移除自訂略過 master 或 feature 的命令 |

保留非正式分支 Preview。不要新增 VERCEL_TOKEN、VERCEL_ORG_ID 或 VERCEL_PROJECT_ID，不需要執行 vercel deploy。沒有應用程式環境變數需求。若先前手動設過 NITRO_PRESET 或 NUXT_APP_BASE_URL，確認不會覆寫根路徑的靜態建置。

## 驗證與 PWA

在乾淨目錄執行 pnpm install --frozen-lockfile、pnpm lint、pnpm typecheck、pnpm test、pnpm build、pnpm exec playwright install chromium、pnpm e2e、pnpm audit。不要把 .output、node_modules、Playwright 產物或原始日誌提交。

本次執行結果將記錄於下方。既有 docs/TEST_REPORT.md 是先前 Linux 測試，不能視為本次結果。

新增部署 E2E 覆蓋全部核心深層路由、CSP、JS/CSS MIME、示範附件、manifest、SW cache header 與缺少資產的 404。serve.mjs 修正 Windows 路徑分隔符，並共用 vercel.json 的重寫與 headers；它不是 Vercel 邊緣平台的完整模擬器。

公開站點部署後仍需確認：首次連線等待 SW 接管、斷網重載 /vet-visit、離線新增與編輯附件、手機導覽、列印摘要、跨版本更新提示與使用者確認後重載。Workbox navigateFallback 保持 /；只預快取公開 shell 與合成資料，保留 IndexedDB。不要以清除站點資料解決更新問題；個人資料會依 origin 隔離，Preview 與 Production 不共享資料。

## 故障排除

- ERR_PNPM_UNSUPPORTED_ENGINE：先看 node -v；本次初始 shell 為 22.14.0，需用 Node 24。不要因本機舊版而放寬到 Node 22。
- 安裝失敗：核對第一個錯誤、實際 Node/pnpm 版本、registry 連線與 lockfile；不要刪鎖檔、使用 --force 或關閉 frozen-lockfile。
- push 無部署：核對 repository、Branch Tracking、Ignored Build Step、GitHub App 權限及提交者 Vercel 存取權。不要改 GitHub Default Branch。
- JS/CSS 收到 HTML：核對靜態檔存在、Output Directory 和 rewrites；本機舊 serve.mjs 在 Windows 有此路徑判斷缺陷。
- CSP 失敗：確認 headers.mjs 成功且託管平台未改寫 inline scripts，不要新增 unsafe-eval 或萬用 script-src。
- 雲端建置仍失敗：提供部署 URL／commit SHA、選用的 Node/pnpm 版本，以及第一個實際錯誤前後的已遮蔽敏感資訊日誌；只有 Command exited with 1 不足以判斷原因。

## 官方依據

- [Vercel package managers](https://vercel.com/docs/package-managers)
- [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel Git Integration 與 Production Branch](https://vercel.com/docs/git)
- [Vercel git.deploymentEnabled](https://vercel.com/docs/project-configuration/git-configuration)
- [Nuxt 靜態部署](https://nuxt.com/docs/4.x/getting-started/deployment)
