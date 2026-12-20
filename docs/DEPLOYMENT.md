# OMO HEALTH 部署指南

## 固定的部署架構

本專案為 Nuxt 4 SPA／Local-first PWA。保留 ssr: false，明確使用 Nitro static preset，輸出固定為專案根目錄的 .output/public。不需要 SSR、Functions 或 API Server。

| 項目                   | 設定                                                            |
| ---------------------- | --------------------------------------------------------------- |
| Node                   | .nvmrc 為 24.24.0；保留 package.json 的 >=24.15 <25             |
| pnpm                   | 11.25.0；既有依賴、lockfile、allowBuilds、安全 overrides 均保留 |
| 本機建置               | pnpm build（nuxt generate && node headers.mjs）                 |
| Vercel Install Command | npx --yes pnpm@11.25.0 install --frozen-lockfile                |
| Vercel Build Command   | npx --yes pnpm@11.25.0 run build                                |
| Framework Preset       | Other（vercel.json 的 framework: null）                         |
| Output Directory       | .output/public                                                  |

安裝與建置命令均固定 pnpm 版本，無須額外設定實驗性 Corepack。vercel.json 已符合這套靜態架構，本次保留原有安裝命令、建置命令、重寫及安全 headers。

## 已重現的失敗原因與修正

2026-12-20 使用既有 Nuxt 4.7.1／Nitro 2.14.0，在乾淨目錄設定 VERCEL=1、VERCEL_ENV=production、CI=true 後，修改前的 nuxt generate 自動選用 vercel-static，將 index.html 輸出至 .vercel/output/static。後續 headers.mjs 卻讀取 .output/public/index.html，重現使用者提供的 ENOENT，整體建置 exit code 1。並非缺少依賴或 Node 版本錯誤。

修正後 nuxt.config.ts 明確設定 nitro.preset: static，並與 headers.mjs 共用以 fileURLToPath(import.meta.url)、node:path 解析的根目錄及輸出位置。建置輸出 preset、publicDir、cwd 診斷資訊；若有衝突的 preset/output 設定，立即報錯。

CSP 在 Nitro 的 prerender:generate 階段注入 HTML，早於檔案寫出及 Workbox 產生 revision。原本 generate 完成後才改寫 HTML 的方式會使 precache revision 與最終內容不同，已改為：

1. 生成 HTML，依 inline script 的原始 UTF-8 內容產生 SHA-256 CSP hashes。
2. 寫出帶 CSP 的 HTML，再由 PWA 工具產生預快取清單。
3. node headers.mjs 只讀驗證最終輸出，不再改寫 HTML。

index.html 為必要檔案，缺少時輸出預期路徑、cwd、其他已存在的輸出入口及修正方向並以非零狀態失敗。200.html、404.html 存在時一併驗證，不存在時可略過。驗證器不依賴執行時 cwd；不產生空白入口、不忽略 CSP 錯誤。

保留 default-src 'self'、限制 script-src、blob 圖片／影片、worker-src、object-src 'none' 及其他安全指令。未新增 unsafe-eval 或 inline script 通配許可。

## Git 與 Vercel 自動部署

| Git 操作                        | Vercel 環境 |
| ------------------------------- | ----------- |
| Push master                     | Production  |
| Merge into master               | Production  |
| Push feature/* 或其他非正式分支 | Preview     |
| 建立或更新 Pull Request         | Preview     |

維持 master 與原生 Vercel Git Integration。GitHub Actions 僅負責 CI，不執行部署、不需要 Vercel tokens。本次 CI 的 build 步驟新增 VERCEL=1、VERCEL_ENV=production、CI=true，後續 E2E 驗證這份輸出。CI 與原生 Vercel 部署獨立執行，合併前應自行核對 CI；外部 fork 的 Preview 可能需要平台授權。

## Vercel Dashboard 核對

使用者已確認 Git Integration 與 master Production Branch 可觸發建置。本次修正不需新增環境變數、secret 或服務。既有設定如下即可：

| 位置（Project Settings）                    | 值                                             |
| ------------------------------------------- | ---------------------------------------------- |
| Git → Connected Git Repository              | Javion0315/omo-health-app                      |
| Environments → Production → Branch Tracking | master                                         |
| Build and Deployment → Root Directory       | 專案根目錄（預設空白）                         |
| Build and Deployment → Framework Preset     | Other                                          |
| Build and Deployment → Node.js Version      | 24.x                                           |
| Install / Build / Output                    | 依 vercel.json；移除過時的 Dashboard overrides |
| Ignored Build Step                          | Automatic；不得略過 master 或 Preview          |

若曾手動設定 NITRO_PRESET／SERVER_PRESET，移除與 static 衝突的值；保持根路徑部署。不要修改 GitHub Default Branch，不需建立或重新命名分支，也不需執行 vercel deploy。

## 路由與 PWA

保留 /records/:path*、/medical/:path*、/timeline、/vet-visit、/settings 的 SPA 重寫。/200、/404 分別映射至 200.html、404.html，供生成的 Workbox 預快取使用。/_nuxt、/icons、/demo、manifest、sw.js、Workbox 及字體不走全域 SPA fallback。

sw.js 保留 Cache-Control: no-cache；其他安全 headers 不變。Workbox navigateFallback 保留 /，更新仍需使用者同意，只快取公開 shell 與合成資源。未修改 IndexedDB、附件、備份格式、健康紀錄、摘要或 UI。

## 本次驗證（2026-12-20）

Windows 上使用獨立目錄，不複製既有 node_modules、.nuxt、.output 或 .vercel。安裝可重用 pnpm 內容快取。測試工具鏈 Node 24.24.0、pnpm 11.25.0，未更動系統全域 Node。兩份修正後目錄各自執行 frozen-lockfile 安裝。

| 檢查                              | 結果                                                                        |
| --------------------------------- | --------------------------------------------------------------------------- |
| 修改前模擬 Vercel build           | 成功重現 vercel-static → .vercel/output/static → headers.mjs ENOENT，exit 1 |
| pnpm install --frozen-lockfile    | PASS，兩個乾淨目錄均成功                                                    |
| pnpm typecheck、pnpm lint         | PASS                                                                        |
| pnpm test                         | PASS，11/11，含 CSP、缺檔、錯誤雜湊、不同 cwd 的 CLI 測試                   |
| 一般 pnpm build                   | PASS，exit 0，static → .output/public                                       |
| 模擬 Vercel production pnpm build | PASS，exit 0，static → .output/public                                       |
| CSP 輸出驗證                      | index.html、200.html、404.html 均通過                                       |
| 模擬建置輸出的 pnpm e2e           | PASS，16/16，39.2 秒                                                        |
| pnpm audit                        | PASS，未發現已知漏洞                                                        |

E2E 涵蓋桌機與手機模擬、JS/CSS、manifest、SW 註冊、離線重載與附件 CRUD、摘要、備份還原、列印 PDF、深層路由、缺少資產 404。新增測試核對 /、/200、/404 最終 HTML bytes 與 Workbox revision 相同。

建置仍有 Nuxt 外掛 metadata、css.devSourcemap 棄用及 Windows cache-driver 模組解析警告；未阻擋上述檢查。模擬成功不代表已在 Vercel 正式部署成功；本次未 push、未執行 vercel build 或遠端部署。Linux 託管、真實 HTTPS、實機 Safari/iOS/Android、安裝與跨版本更新提示仍待後續確認。

## 重現與提交

一般驗證：

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm e2e
pnpm audit
```

模擬 Vercel（PowerShell，在另一個乾淨目錄中執行）：

```powershell
$env:VERCEL = '1'
$env:VERCEL_ENV = 'production'
$env:CI = 'true'
pnpm install --frozen-lockfile
pnpm build
pnpm e2e
```

使用獨立 shell，避免這些測試變數影響後續一般開發。瀏覽器尚未安裝時先執行 pnpm exec playwright install chromium。

建議由使用者檢閱後執行：

```sh
git add .
git commit -m "fix: resolve Vercel static build and CSP output path"
git push origin master
```

## 官方依據

- [Nitro 2 設定與輸出目錄](https://v2.nitro.build/config)
- [Nuxt 靜態部署](https://nuxt.com/docs/4.x/getting-started/deployment)
- [Vercel Git 與 Production Branch](https://vercel.com/docs/git)

若重新部署仍失敗，請提供 commit SHA、實際 preset/publicDir 診斷，以及第一個真正錯誤前後已遮蔽敏感資訊的日誌。不要刪 lockfile、停用 CSP、清除瀏覽器資料或使用 --force。
