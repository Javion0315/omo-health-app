## 本機健康事件自動整理

Node 24.22.3、pnpm 11.25.0。57/57 單元測試通過。Chromium 桌機與手機模擬共 38 個案例，首輪通過 34 個，4 個因「完整時間軸」同時出現在說明文字及連結而無法定位。改以連結角色定位後，4 個重跑均通過。lint、typecheck、build 通過，audit 未列出已知漏洞。建置仍有 css.devSourcemap 棄用及 Nitro 相依項目警告。

驗證 72 小時邊界、否定語句、跨寵物隔離、備份轉換、自動建立病程、摘要標示、拆開與恢復、編輯後重載、離線操作、手機導覽及雙語 A4 PDF。使用合成資料。未評估真實病程關聯準確率，未驗證實體手機或紙本輸出，未部署。

## 自動影像外觀比對 · 2026-12-24

Windows、Node 24.22.3、pnpm 11.25.0。53/53 單元測試與 36/36 Chromium 瀏覽器測試通過。lint、typecheck、build 通過，audit 未列出已知漏洞。Nuxt 建置仍有 css.devSourcemap 棄用與 Nitro cache-driver 警告。

- 桌機及手機模擬均以實際 CLIP 權重在本機推論。測試指定的合成棕色顆粒得到食物塊描述，斷網後指定的紅色顆粒得到血色提示。規則排列的另一組棕色顆粒則未能可靠分類。這些結果僅限合成樣本。
- 檢查自動執行、追加未確認標記、避免自動修改原文、影片暫停再分析、斷網重載、手機導覽及雙語 A4 PDF。額外阻斷模型下載後，360 像素英文畫面能重試並對無關照片回傳不確定，沒有觀察到外部或 API 請求。
- 無患者影像、外部 Gemini 影像測試、臨床效能評估、實體手機和紙本列印驗證。未部署。

## 嘔吐影像觀察 · 2026-12-24

Windows、Node 24.22.3、pnpm 11.25.0。lint、typecheck、build 通過，audit 未列已知漏洞。51 項單元測試及 34 項 Chromium 瀏覽器測試通過，涵蓋手機與桌機導覽、離線重載、雙語 A4 PDF 與備份復原。Nuxt 建置仍有 css.devSourcemap 棄用與 Nitro cache-driver 警告。

合成 PNG 與 MP4 測試確認九宮格取樣、偏紅提示、暫停影片、由飼主確認後追加外觀、回讀原文及未呼叫雲端 API。另以 360 像素寬的英文介面離線重載，驗證鍵盤選區與加入外觀。未使用真實病患影像，沒有臨床辨識準確率或安全分級。尚未驗證實體手機、所有影片編碼及紙本列印。未部署。

## Gemini 本機連線複驗

載入未追蹤的 .env.local，確認金鑰及免費層旗標已設定。使用內建合成範例，未寫入個人紀錄。

- 主模型 gemini-3.5-flash-lite 實際回傳 HTTP 200，早餐吐回範例分類為嘔吐。
- 模擬主模型 HTTP 429，實際呼叫 gemini-3.1-flash-lite。第一次超過 8 秒，端點回 503。另一次測試暫時放寬等待上限，約 835 ms 回傳 HTTP 200，英文晚餐範例分類為飲食。未變更正式逾時設定，未耗盡真實額度。
- 隔離 Chromium 直接操作本機預覽，固定範例編號 1 的請求沒有文字本文。主模型回傳排便，畫面顯示模型與分類，套用後進入排泄表單並保留原文。未按儲存。
- 未查核 Google 計費狀態、Vercel 環境變數或正式部署。測試僅確認串接及個別輸出，無法據此估算模型準確率。

# 一句話記錄與語意辨識 · 2026-12-24

本機 Windows、Node 24.22.3、pnpm 11.25.0，使用合成文字與隔離的 Chromium。沒有部署。

| 驗證 | 結果 |
| --- | --- |
| pnpm install --frozen-lockfile、lint、typecheck | 通過 |
| pnpm test | 48/48，涵蓋四種同義句、否定、語意衝突、固定範例限制、重複請求合併、429 切換與冷卻恢復 |
| pnpm build | 通過，靜態輸出三個 HTML 入口的 CSP 校驗成功。仍有 css.devSourcemap 棄用和 Nitro cache-driver 警告 |
| pnpm e2e | 32/32，桌機和 390 × 844 手機模擬各 16 項。包含導覽、離線重載、雙語 A4 PDF 產生與分頁、資料還原 |
| pnpm audit | 未列出已知漏洞 |

實際以公開量化 MiniLM 在桌機及手機模擬下載、離線重新載入、推論與移除。斷網時「牠一下就把晚餐掃光了」得到飲食類別，單純字詞比對未命中。個人模式測試期間沒有雲端 API 請求。簡短或矛盾句仍可能誤判，樣本結果不代表泛化準確率。

本機預覽實測缺金鑰回 503，有任意文字內容的請求回 400，均禁止快取。Google 回應、額度耗盡與切換路徑採模擬，未配置金鑰、未驗證 Google 實際回應、計費狀態、Vercel 函式部署、實體手機或紙本列印。

# AI for Pets 開發版驗證 · 2026-12-22

基準 76f1d76。Windows，Node 24.22.3，pnpm 11.25.0，使用合成資料，未部署。

| 項目 | 結果 |
| --- | --- |
| pnpm lint、pnpm typecheck | 通過 |
| pnpm test | 39/39，含 22 項分類、拒答與保留數值空白的回歸測試 |
| pnpm build | 靜態建置、28 個 precache 項目、3 個 HTML 入口 CSP 驗證通過 |
| pnpm e2e | 28/28，Chromium 桌機及 390 × 844 手機模擬各 14 項。含一句話記錄、回讀原文、導覽、離線重載、雙語 A4 PDF 生成與分頁 |
| pnpm audit | 當次未列出已知漏洞 |

環境說明：Windows 預設 pnpm 啟動器自帶 Node 22.14，曾出現 engine 警告，並行的舊版建置被 Nuxt 鎖擋下。成功的建置和瀏覽器測試在 PATH 優先使用 Node 24 的環境執行。另用 Node 24 直接啟動 pnpm 重驗 lint、typecheck、test、audit。建置仍有 css.devSourcemap 棄用與 Nitro cache-driver 外部依賴警告。

未測實體手機安裝、印表機與真實飼主語料。回歸案例不代表模型準確率。既有離線測試覆蓋新增與摘要，一句話記錄另由一般瀏覽器流程驗證。

# OMO HEALTH 1.1.0 驗證紀錄

Windows、Node 24.24.0、pnpm 11.25.0。使用隔離的 Chromium 與合成資料，正式建置由本機 serve.mjs 提供。未對正式站寫入或部署。

| 驗證 | 最後結果 |
| --- | --- |
| pnpm lint / pnpm typecheck | 通過 |
| pnpm test | 17/17 通過，含 fake-indexeddb 舊快照重讀和首次寫入、備份轉換、時區、1,000 筆同日事件、不同療程與缺劑量、檢驗原文 |
| pnpm build | 通過，靜態產物及三個入口的 CSP 已驗證 |
| pnpm e2e | 26 項均通過，桌機與手機各 13 項（含分開重跑） |
| pnpm audit | 執行時未列出已知漏洞 |

雙語摘要改版後，完整瀏覽器測試首輪 24 項通過，另兩項在病程載入前取得列表網址。修正測試等待條件後，單獨重跑這兩項均通過，涵蓋草稿前與重載後返回同一病程、雙語桌機雙欄與手機上下排版。

追加測試驗證舊展示事件補入病程、刪除後不重建，以及從病程、日誌篩選、醫療文件分類及離線摘要進入編輯後返回來源。初次返回時 Nuxt 重建頁面導致狀態遺失，固定共用頁面 key 並保留最近一個來源元件後重跑通過。

瀏覽器測試涵蓋日誌與時間軸、新增就醫和原件、未關聯文件後續整理、病程連結與刪除、原始資料更新、三種摘要、語言切換、空日期範圍、列印模式、A4 PDF 生成、長文多頁、備份還原、配額例外、離線重載與寫入、manifest 圖示和預快取版本。另檢查六個主畫面在 360、768、1280 px 的文件寬度。曾發現摘要字典缺項、測試誤依相同時間列序比對、編輯頁載入時機與測試資料庫初始化順序問題，修正後重跑。

覆蓋限制：UUID 檢查在列印 DOM，另驗證 PDF 大小和多頁結構。未逐頁目視核對字形、頁碼及實體印表機。中文使用系統字體，頁碼依瀏覽器支援。未驗證實機 Safari、真正跨版本 service worker 接管、滿額裝置、10,000 筆 UI 效能或實際醫療資料。配額不足透過模擬例外測試。未執行臨床或法規審查。

---

# 測試紀錄 · 2026-12-19

Node 24.24.0、pnpm 11.25.0、Linux、Playwright 1.66.1，Chromium 158.0.8127.0 headless。正式輸出由 serve.mjs 提供。桌機 1366 × 900、觸控模擬 390 × 844。每個 E2E 案例各跑兩種尺寸。

| 指令或案例 | 預期 | 實際 | 狀態 |
|---|---|---|---|
| pnpm install --frozen-lockfile | 鎖檔可重用 | 安裝成功 | PASS |
| pnpm lint、pnpm typecheck | 無錯誤 | 兩項退出成功 | PASS |
| pnpm test | schema、DST、篩選、摘要、附件、隔離、匯入、交易 | 8/8 | PASS |
| pnpm build | 產出靜態站、SW、manifest 與 CSP | Nuxt generate 及後處理成功。有 css.devSourcemap 棄用提示 | PASS |
| CHROME_PATH=/tmp/chromium pnpm e2e | 正式版兩種尺寸 | 12/12，最終執行 23.4 秒 | PASS |
| A/B/E 完整歷程 | 嘔吐附圖、刷新、編輯、就醫連結與 PDF、手選、列印、刪除 | 兩尺寸均核對原文與檔名，排除未選用藥，PDF 非空，未觀察到頁面對第三方 HTTP 請求 | PASS |
| C 安全 | 拒絕 SVG、超限 JPEG，script 字串不執行 | 顯示錯誤及純文字，DOM 無注入節點 | PASS |
| D 離線 | 等待 SW 接管，斷網重載與直接進入子路由 | 確認 scope、manifest 與圖示，查看既有圖，寫入照片、影片與就醫 PDF，重載摘要，離線編輯、刪除並驗證 | PASS |
| 個人資料 | 鍵盤啟動、空狀態、英語與展示隔離 | Enter 建檔，切換後個人檔案仍在 | PASS |
| 備份 | 其他類型、重設、清除與匯入 | 建立另外七類，重設保留新增事件，完整 JSON 下載還原後可按類別找回飲水紀錄 | PASS |
| 儲存失敗 | 草稿保留並可重試 | 攔截一次 IDB put 拋出 QuotaExceededError，重試成功。該流程 console 無 CSP 違規 | PASS |
| 本機 TLS 額外抽查 | 可離線開啟摘要 | 暫時自簽憑證、瀏覽器略過測試憑證錯誤，secure context 為真。斷網開啟 /vet-visit 有 9 區，A4 PDF 3 頁，抽查來源到第 16 筆 | PASS |
| pnpm audit | 已知公告檢查 | 修補後未回報已知漏洞 | PASS |
| 預設瀏覽器安裝 | Playwright CDN | HTTP 403，改用上述 Chromium 完成 E2E | BLOCKED |
| 公開 HTTPS、Vercel headers 及 GitHub Actions | 真實託管環境 | 未發布或觸發 CI | NOT RUN |
| iOS、Android 實機、Safari、Firefox、更新提示與安裝 | 裝置相容性 | 僅驗證 Chromium 模擬 | NOT RUN |
| 真實配額耗盡、100 MB 壓力、所有 codec、螢幕閱讀器、Lighthouse、滲透測試 | 專項驗證 | 尚未執行 | NOT RUN |

重現步驟見 README。上述 /tmp/chromium 是本次暫存路徑，一般環境使用 Playwright 安裝後執行 pnpm e2e。TLS 抽查使用本機測試腳本，沒有攜入私鑰。PDF 由 Playwright 的 Chromium 列印介面產生，未操作作業系統列印對話框。
