## 多貓照片切換

62/62 單元測試與 44/44 Chromium 測試通過，包含版本 4 轉 5、無效資料拒絕、選圖失敗保留舊照、縮圖重載、點圖切換、移除、備份復原、離線導覽及雙語 PDF。以專案內建 WebP 和 JPEG 測試，另檢視 390 × 844 模擬手機的設定畫面。lint、typecheck、build 通過，audit 未列已知漏洞。建置仍有 css.devSourcemap 棄用和 Nitro 相依警告。未測實機、紙本輸出或部署。

## 設定頁的貓咪管理

桌機及手機模擬均從展示模式設定新增第一隻貓，從個人模式設定新增第二隻貓，再由設定切回第一隻，確認展示檔案保留。61/61 單元測試、42/42 Chromium 測試（包含離線重載、手機導覽與雙語 PDF）、lint、typecheck、build 通過，audit 未列出已知漏洞。使用合成資料，未測實體手機或部署。

## 多貓、快速記錄與就醫整理

Node 24.22.3、pnpm 11.25.0。lint、typecheck、build、61/61 單元測試及 40/40 Chromium 測試通過，audit 未列已知漏洞。建置保留 css.devSourcemap、Nitro 相依與外掛耗時警告。

- 合成資料測試涵蓋版本 3 轉 4、跨貓關聯拒絕、語句拆分、相對時間和數量。桌機與 390 × 844 手機模擬涵蓋同意前不送出、模擬無法連線後本機核對、兩筆一起儲存、就醫連結、切換與重載，另驗證離線導覽、附件、雙語列印及 PDF。
- 使用本機設定直接呼叫個人分類處理函式，僅傳送合成詞組 drank water 和 vomited 的索引，gemini-3.5-flash-lite 回傳 HTTP 200 及 hydration、vomit。額度耗盡和模型切換使用模擬。未查證帳單、正式主機、實機手機、紙本輸出或真實語句準確率。未部署。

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

## 合併就醫與健康事件展示（格式 7）

本機執行 Node 24、pnpm lint、pnpm typecheck、pnpm test（67 項）、pnpm build、pnpm e2e（桌面與手機共 48 項）、pnpm audit（未回報已知漏洞），均通過。案例涵蓋離線重整、列印版面、手機導覽、分段總數不符、備份轉換、同寵物同日體重、多次就醫、手動拆分、跨時區和自訂症狀重用。

pnpm build:cloud 後以 tests/cloud-browser.mjs 模擬 Supabase。通過斷線重試、第二個瀏覽器工作階段、加密 PDF、單筆展示、整組事件及其兩份原件的預覽、訪客依事件檢視與整組撤下。使用合成資料，未操作真實帳戶。這不是遠端權限稽核或實體手機與電腦的實網同步測試。裝置端口述仍需支援的瀏覽器、離線語言包及實體麥克風驗證。

evaluation/run.mjs 保留固定答案、每句輸出及錯例。160 句內部檢查中，肯定句完整分類 87/112、次數 29/30、分段順序及食物與液體 24/24，口語改寫僅 15/32。不可當作臨床效能估計。

## 本機口語分類與數量核對

舊題庫的 160 句檢查集已用於分析錯例與調整規則，現在作為回歸測試。口語分類從 15/32 到 31/32。前次結果保留在 evaluation/results.json，重跑的結果另存 results-current.json。

另外固定 20 組中英合成情境，再執行 node evaluation/run.mjs --followup。30 句肯定句分類答對 28 句，其中一般口語 22/24、多事件完整順序 6/6。6 句否定句均無正向建議，4 句不確定語氣均提示核對。兩句英文的尿塊與少量飲水未辨識，須手動分類。這是內部合成資料，未測試麥克風、醫療準確度或真實飼主的節省時間。詳見 evaluation/followup.csv。

本機 Node 24 最終檢查通過 pnpm lint、pnpm typecheck、pnpm test（71 項）、pnpm build、pnpm build:cloud、pnpm e2e（桌機與手機共 50 項）與 pnpm audit（未回報已知漏洞）。驗證原文保留、草稿修正、複合句拆分、離線重開、手機導航、列印及 Gemini 固定範例備援。tests/cloud-browser.mjs 使用模擬後端驗證加密同步、訪客展示與撤下，沒有操作真實帳戶。另以 390px 瀏覽器確認飲水 35 毫升帶入正確欄位且畫面未水平溢出。

## 就醫筆記整理

本機 Node 24 通過 pnpm lint、pnpm typecheck、pnpm test（75 項）、pnpm build、pnpm build:cloud、pnpm e2e（桌機與手機共 52 項）及 pnpm audit（未回報已知漏洞）。包含離線重開、手機導覽、列印版面與原有 MiniLM 離線分類。

tests/unit/visitNote.test.ts 使用合成中英文筆記驗證日期、單位、否定、歧義與多個日期。tests/e2e/visit-note.spec.ts 驗證貼上後無自動儲存、保留手填院所、缺時間須補填、修正後儲存、重新載入後核對原文及體重紀錄，並檢查無 POST 請求。tests/cloud-browser.mjs 以模擬後端驗證就醫草稿、附件、加密同步、展示與撤下，未使用真實會員資料。

欄位整理使用本機規則，已下載的 MiniLM 可補充症狀分類。未測量真實筆記的辨識率，亦未驗證所有口語或日期格式。每次限一筆就醫，多個完整日期必須分開處理。

## 訪客互動展示

使用合成帳戶和模擬 Supabase，從會員端公開單筆與完整事件，確認訪客看不到未公開的筆記。測試涵蓋總覽、事件開啟與返回、英文搜尋、日期與類別篩選、就醫紀錄展開及收合、附件預覽、切回同一事件與撤下。測試腳本為 tests/cloud-browser.mjs，另在桌機尺寸檢查訪客畫面。未透過真實帳戶發布內容，未測試實體手機麥克風。

pnpm lint、pnpm typecheck、pnpm test（75 項）、pnpm build、pnpm build:cloud、pnpm e2e（52 項，含手機導覽、離線重開及列印）通過。pnpm audit 未回報已知漏洞。

## 公開副本的完整日誌體驗

pnpm lint、pnpm typecheck、pnpm test（78 項）、pnpm build、pnpm build:cloud、pnpm e2e（52 項，包含手機操作、離線重新整理與列印）及 pnpm audit 均通過。tests/unit/publicTrial.test.ts 覆蓋分頁隔離、缺少資料、欄位與事件轉換。tests/cloud-browser.mjs 在模擬 Supabase 上以公開的合成事件測試完整日誌入口、體重顯示、時間軸、附件、修改、刪除、新增、還原與重新載入，並確認公開版本未變動。另以桌機視窗重跑此流程。已修正較長摘要在手機首頁造成的水平溢出。未使用真實帳戶或私人病歷，未驗證所有歷史自由文字格式。

## 直接進入訪客日誌與公開貓咪檔案

本機 Node 24 通過 pnpm lint、pnpm typecheck、pnpm test（79 項）、pnpm build、pnpm build:cloud、pnpm e2e（52 項，包含手機導覽、離線重開和列印）與 pnpm audit。以模擬 Supabase 驗證未登入直接開啟完整日誌、登入與解鎖、原有公開紀錄相容性、勾選頭像和品種、未勾選生日留空、重設副本，以及撤下檔案後保留公開事件。模擬瀏覽器使用手機和桌機尺寸，未操作真實帳戶。已載入或下載的公開副本無法收回，重新整理會讀取最新內容。

## 會員入口與品牌圖示

登入和註冊在 1366、390、320 像素寬的 Chromium 視窗檢查版面，包含窄版英文提示。測試登入頁標誌解碼、註冊表單切換、密碼顯示切換，並以模擬後端完成登入、初次設定和解鎖。已核對 32 和 180 像素輸出的標誌。未測試實體手機安裝或真實信箱註冊。pnpm lint、pnpm typecheck、pnpm test（79 項）、pnpm build、pnpm build:cloud、pnpm e2e（52 項，含離線、手機和列印）與 pnpm audit 均通過。

水彩銀虎斑與單蛇杖圖示已在本機驗證登入頁的桌機、手機及 320 像素窄版。32 像素圖示的蛇杖細節較難辨識。pnpm lint、pnpm typecheck、pnpm test（79 項）、pnpm build、pnpm build:cloud、pnpm e2e（52 項，含離線、導覽及列印）、模擬會員流程及 pnpm audit 通過。白柳構圖另存為候選稿。

## 白柳版品牌圖示

已改用白柳枝、銀虎斑及單蛇杖透明原稿。比對本機會員登入、訪客首頁與靜態建置使用的 32、180、192、512 像素及可遮罩圖示，均符合新檔案。檢查 320、390、1366 像素寬登入畫面。32 像素圖示的細葉與蛇杖辨識度有限，未在實體手機測試已安裝圖示更新。pnpm lint、pnpm typecheck、pnpm test（79 項）、pnpm build、pnpm build:cloud、模擬會員流程、pnpm e2e（52 項，含離線重開、手機導覽與列印）及 pnpm audit 皆通過。

## 一句話新增症狀

使用合成資料測試否定句、手動更改次數、嘔吐順序、分段衝突、快速確認、儲存後重開和雙語就醫卡。以 390 × 844 模擬手機檢查畫面和「未公開 / Not shared」篩除。手寫備註未描述症狀時不推定嘔吐，列印測試已明確描述嘔吐。pnpm lint、pnpm typecheck、pnpm test（80 項）、pnpm build、pnpm build:cloud、模擬會員流程、pnpm e2e（54 項，含離線重開、手機導覽與列印）及 pnpm audit 均通過。

單筆輸入採本機分類與文字規則，未測試實體手機鍵盤、真實帳號或正式站。視窗較短時，需往下滑動查看完整確認按鈕。

## 就醫與用藥

合成資料驗證疫苗單筆事件、初診與體重及同次用藥三筆連結、只記用藥、手動修正優先、補填時間與自訂症狀命名。核對處方、未來計畫及重複給藥文字不直接轉成已給藥紀錄。以 Chromium 檢查 390 像素中文畫面及 320、390、1366 像素英文畫面。pnpm lint、pnpm typecheck、pnpm test（82 項）、pnpm build、pnpm build:cloud、模擬會員流程、pnpm e2e（56 項，含離線、手機導覽與列印）和 pnpm audit 均通過。

未使用真實帳號或實體手機。辨識為本機規則，無法完整判讀每種自由文字。就醫和同次用藥共用時間，跨時段或多次用藥需要另記。

## 首頁一句話記錄

合成資料驗證首頁直接拆分與一起儲存、手動修正、否定句、缺院所時只補院所、體重與就醫連結、嘔吐順序及重開雙語就醫卡。另測試切換貓咪時取消保留與確認捨棄草稿。Chromium 模擬 320、390、1366 像素寬度，未見水平溢出。使用模擬語音引擎驗證裝置端辨識、不可用時保留文字，以及沒有自動儲存。未測實體麥克風、語言包辨識率或真實帳號。pnpm lint、pnpm typecheck、pnpm test（84 項）、pnpm build、pnpm build:cloud、模擬會員流程、pnpm e2e（60 項含手機導覽、離線重開、列印）及 pnpm audit 通過。

## 首頁原件和疫苗補記

以合成資料驗證空格分隔的日期、疫苗劑次、未寫單位的體溫與尾端院所，確認手動修改體溫和時間後仍能在上方追加體重。透過首頁加入照片、影片與 PDF，重開核對原件和欄位。驗證錯誤檔頭拒絕、多筆附件歸屬、只存附件、本機影像分析及文字 PDF 帶入空欄並保留已填院所。測試版面寬度為 320、390 和 1366 像素。

pnpm lint、pnpm typecheck、pnpm test（85 項）、pnpm build、pnpm build:cloud、pnpm e2e（66 項，含離線、手機導覽與列印）和 pnpm audit 通過。模擬雲端測試改用首頁多檔選擇器後通過，含離線重試、第二台裝置讀取、選擇性展示和撤下。實體手機相機與正式帳號未測試。無文字層的報告不做 OCR。

## 日期必填、時間選填

以合成資料檢查格式 7 轉 8、午夜原值、時區、備份還原、日期限定的公開副本、同日體重、排除缺少時間的 72 小時比對與摘要。pnpm test 88 項通過，pnpm e2e 桌機及手機模擬共 68 項通過，包含離線重載、導覽和列印。微調摘要時間標示與首頁草稿後重跑 88 項單元測試和 8 項相關瀏覽器測試，皆通過。pnpm lint、typecheck、build、build:cloud、audit 及模擬會員同步通過。未用實體手機或正式帳號測試。

## 重複紀錄核對

合成資料測試同日同寵物、不同寵物、僅日期、時間不同、跨日、附件內容、重新產生的關聯 ID、編輯排除自身、同批重複及同次就醫與體重。既有同日用藥測試加入「確認是另一次」操作後，完整重跑桌機及手機模擬共 76 項通過，含離線重載與列印。pnpm test 91 項、lint、typecheck、build、build:cloud、audit 及模擬雲端流程通過。未使用正式帳號或實體手機。不同措辭不做語意去重，備份還原不清理歷史資料。

## 既有日誌合併

pnpm test 93 項、pnpm e2e 78 項、lint、typecheck、build、build:cloud、audit 及模擬會員測試通過。以合成資料核對不同附件的兩筆就醫，取消、確認、復原、再次合併及重新開啟後檢查照片和 PDF。測試涵蓋關聯轉移、保留指定時間、衝突及附件上限、桌機與手機模擬、離線重載和列印。未檢查實際私人帳戶，未測實體手機，未部署。

## 分頁登入與管理展示

pnpm test 94 項及 pnpm e2e 78 項通過，包含離線重載、手機導覽和列印。pnpm lint、typecheck、build、build:cloud、audit 通過。模擬 Supabase 驗證分頁登入、預設重新上鎖、勾選自動解鎖、日誌路徑重整、訪客隔離及登出。單元測試驗證 30 分鐘期限、帳號不符及移除解鎖資料。390 px 模擬畫面驗證關鍵字、類別、日期、公開狀態、翻頁、重設、整組撤下及公開檔案。以合成資料驗證本機會員改密碼與撤下展示。未使用正式帳號或實體手機，也未進行大量原件下載壓力測試。分頁限制畫面顯示數量，開啟管理時仍會讀取完整展示副本。

## 批次展示與重整畫面

pnpm test 94 項及 pnpm e2e 78 項通過，含離線重載、手機導覽與列印。pnpm audit 未列出已知漏洞。補上預覽草稿保留後，重新執行 lint、typecheck、build、build:cloud 和模擬雲端測試通過。以合成帳號檢查七筆跨頁公開、撤下其中六筆、兩事件和成員混選去重、事件獨立分組、附件預設及勾選、取消、保留預覽修訂、拒絕過期版本、登出。以 DOM 監測驗證自動解鎖重整 /records 期間沒有掛載登入或解鎖表單，網址維持原頁。未操作正式帳號或測試實體手機。

## 訪客預覽及就醫附件

pnpm test 94 項、pnpm e2e 80 項、lint、typecheck、build、build:cloud、audit 與模擬雲端流程均通過。驗證預覽分頁無 opener、不顯示未送出草稿，公開後可在訪客時間軸看到資料，關閉分頁仍保有原編輯內容。桌機與手機模擬測試涵蓋單段就醫筆記、既有分項內容、拍照欄位選檔、文字 PDF 帶入、保留手填院所及重開原件，也包含離線重載、手機導覽與列印。未測實體相機或正式帳號，未以私人文件測試，圖片及掃描件不做 OCR。

## 簡短就醫筆記自動填入

合成筆記驗證半形及全形院所括號、未標欄名的公斤數值、非預設症狀主題、保留原文與日期、體重關聯及時間軸展開。另驗證變化量、餵食、約數及多重讀值不自動填成體重。95/95 單元測試與 82/82 Chromium 桌機及手機模擬測試通過，涵蓋離線重載、導覽與列印。模擬會員流程、lint、typecheck、build、build:cloud、audit 通過。未測實機或實體列印，未變更既有紀錄或部署。

## 同日體重沿用與核對

合成資料驗證先單獨記錄含時間的體重，再由首頁新增未填時間的就醫。沿用後保留原時間與就醫連結。另一次量測可分開儲存，從事件前往日誌確認合併。單元測試涵蓋不同寵物、多筆候選、其他就醫連結、備註衝突及原附件。96/96 單元測試、84/84 桌機與手機模擬 Chromium 測試（含離線重載、導覽、列印）通過。lint、typecheck、build、build:cloud、模擬會員流程與 audit 通過。未測實機、實體列印或正式雲端，未部署。

## 事件展示預覽按鈕

模擬會員流程在 Chromium 的 320、390、1366 px 視窗驗證取消及確認展示同列、等高、至少 44 px 高，有間距且在畫面內。96 項單元測試及 84 項端對端測試通過，含離線、手機導覽與列印。lint、typecheck、兩種建置、audit 通過。未測實機或正式站。

## 外觀分類與偏紅提示分離

97/97 單元測試、84/84 Chromium 桌機及手機模擬測試通過，含複核分歧、模型中斷、離線影像、手動選格、重複加入防護、離線重載、手機導覽及列印。lint、typecheck、build、build:cloud、模擬會員流程及 audit 通過。

另以同一合成顆粒圖在 500 × 500 畫面改變背景、亮度與位置。白底、紅棕底、降低亮度、左上角四種情境均得到食物塊描述。純紅棕背景得到無法辨識與全圖偏紅提示。紅棕背景上的顆粒仍有全圖偏紅提示。這是單一素材的情境檢查，沒有評估臨床準確率、實機速度或實際紙本輸出。未部署。

## 英文就醫摘要

99/99 單元測試、86/86 Chromium 桌機與手機模擬測試通過。lint、typecheck、build、build:cloud、模擬會員流程和 audit 通過。以合成資料驗證英文就醫內容、雙語原文保留、英文修訂後重新核對、原始病歷不變、A4 PDF 輸出、離線重載和手機導覽。

翻譯限裝置端詞彙與句型，未涵蓋的自由文字需人工核對。未驗證實體印表機或手機實機，未部署。

## 裝置端 AI 翻譯

101/101 單元測試，86/86 Chromium 桌機與手機模擬測試通過。以合成資料實際執行量化 OPUS-MT，驗證品種名稱、首次載入、斷網後自動翻譯新句子、修改英文、雙語顯示與 A4 PDF。lint、typecheck、build、build:cloud、audit 通過。模擬會員流程首次等待登入按鈕逾時，重新執行通過。

模型曾將米克斯誤譯為 Meeks，布偶貓誤譯為 Muppet cat，也會自行補上第一人稱。以常見品種詞彙及譯文檢查降低風險，仍須人工核對，未評估醫療翻譯準確率。未測手機實機與實體印表機，未部署。

## 英文醫療欄位與品種

103/103 單元測試、86/86 Chromium 桌機與手機模擬測試通過。使用合成資料檢查品種預覽、藥名和檢驗單位、參考範圍及比較符號、實際處方文字翻譯、離線翻譯、逐項保留原文、雙語版與英文 A4 PDF。lint、typecheck、build、build:cloud、模擬會員流程和 audit 通過。未部署。

通用模型曾拼錯藥名、誤譯檢驗項目。常見詞彙校正不能涵蓋所有商品名與縮寫。測試未驗證臨床翻譯準確性、實體手機與印表機，請人工核對原件。品種別名非完整登錄資料，只有毛色時不推定品種。

## 私人譯文和多行處置

104/104 單元測試、86/86 Chromium 桌機及手機模擬測試通過。涵蓋格式 8 轉 9、備份還原、不同貓咪的譯文隔離、重複鍵拒絕、多行治療處置、核對後重載自動帶入院名、移除譯文、離線、導覽與列印。lint、typecheck、build、build:cloud、模擬會員測試及 audit 通過。未在真實帳號驗證跨裝置譯文同步，未測實機和實體印表機，未部署。

## 電腦至手機的譯文同步

用合成帳號在 1366 × 900 桌機修改就醫院名與獨立用藥紀錄的藥名，核對並等待同步後關閉桌機瀏覽器環境。在獨立 390 × 844 觸控模擬環境重新登入、解鎖，雙語及英文摘要均自動帶入兩項人工譯文且保留用藥原文。檢查上傳內容未出現兩組原文或英文的明文。第二次執行以 PGlite 載入專案遷移及提交函式，確認其他合成使用者不能讀取該私人資料列。身分驗證、檔案服務與網路請求使用本機模擬，未連正式 Supabase，未使用實體手機。當時兩個用藥入口的譯文分開套用，後續整合結果見下節。

## 同次用藥與獨立藥名共用譯文

用同一隻合成貓咪建立同次用藥及獨立用藥。桌機只修改一次藥名，確認後加密寫入。獨立手機瀏覽器環境解鎖後，分別在英文及雙語摘要檢查兩筆用藥均帶入同一英文藥名，原文仍保留。使用本機 PGlite 與模擬登入、儲存服務，未連正式 Supabase，未用實體手機。兩個入口的資料結構與原始病歷不變。

單元測試 108 項通過，涵蓋舊備註譯文、同名衝突、用量、快速紀錄與否定句。lint、typecheck 及會員版建置通過。pnpm audit 回報 node-forge 一項低風險警示（GHSA-4f24-j528-49r3），未變更相依套件。

一般版建置通過。Playwright 桌機與手機模擬共 90 項通過，包含兩種新增順序、每個藥名只核對一次、用量與頻率保留、離線重載、行動導覽及列印。

## 正式 Supabase 藥名同步實測

使用本機會員版與正式 Supabase，透過已驗證的臨時一般會員建立合成資料。桌機建立同名的同次用藥及獨立用藥，在摘要只修訂一次英文藥名，核對並等候同步後關閉桌機瀏覽器環境。獨立的 Chromium 手機環境（390 × 844、觸控模擬）重新登入並解鎖，在英文及雙語摘要中確認兩筆用藥都帶入同一個人工譯名，保留原文，核對區只有一項藥名。兩次登入、五次提交及手機端四次私人檔案讀取成功。測後查核該測試帳號、私人資料列、儲存物件與登入工作階段均為零。未使用實體手機、飼主私人日誌或正式前端，未部署程式。

## 手機會員登入入口

以 375 × 812 手機模擬環境在改版前的正式站確認首頁與登入網址皆載入單機版。改用會員建置後，在本機以正式環境參數建置，模擬公開展示回應空白與 503 故障。桌機、手機共四項登入測試通過，包含 320 × 568 首屏完整顯示會員入口、中英文登入頁、預覽分頁、舊版日誌開啟及本機合成資料與展示隔離。未使用會員憑證，也未測試實體手機。

## 會員儲存反應與提示

在本機 Chromium、模擬會員服務和 PGlite 中，用一個合成帳號從首頁先存入 4,247,026 位元組的模擬影片，再依序填入不同日期的四筆文字紀錄，每筆等待已同步後才開始下一筆。以送出表單到草稿清空為準，不包含後續遠端同步。改前四筆為 743、723、923、862 毫秒，改後為 267、242、243、227 毫秒，中位數從 802.5 降到 242.5 毫秒。首次附影片的單次結果為 263 與 279 毫秒，未見加速。兩次都能用獨立的手機瀏覽器模擬環境解鎖並開啟日誌。小樣本僅供本機比較，未測實機或正式網路延遲。

只有已驗證的同一個會員快照才會重用解析結果。匯入、版本改變或重新載入仍完整驗證。測試包含寫入失敗、編輯隔離、版本衝突、重讀與外部備份驗證。

## 會員附件背景同步

沿用前述本機合成影片與同一支測量腳本，改為直接加密備份位元組，待同步版本的異動資訊另行加密。在本機 Chromium 首筆附影片送出至清空為 150 毫秒（上次為 279 毫秒），後四筆為 151、164、186、161 毫秒。首次各僅一次，不含選檔、媒體預處理或雲端傳輸，不能推估手機實機效能。

模擬 Supabase 儲存服務暫停接收第一筆照片、影片與 PDF。桌機及手機視窗在解除暫停前都能再送出兩筆紀錄，解除後由獨立瀏覽器登入驗證後兩筆和原紀錄的三份附件。未使用正式帳號或病歷。

另測離線新增第四筆後關閉分頁，於相同瀏覽器重新登入解鎖，確認自動續傳並由獨立瀏覽器讀回四筆紀錄。lint、typecheck、一般與雲端建置、110 項單元測試、6 項模擬雲端測試、92 項端對端測試均通過，包含離線重載、手機導覽與列印樣式。pnpm audit 未發現已知弱點。

## 正式 Supabase 背景同步驗證

使用本機會員版與獨立測試會員，從 Chromium 手機模擬視窗依序新增三筆合成紀錄。暫停第一筆 Storage 上傳，三筆均在放行前完成本機儲存。從點擊儲存到表單清空分別為照片 84 ms、影片 165 ms、PDF 90 ms。各測一次，不含選檔與雲端傳輸時間。

放行後等到「已同步」，以獨立桌機瀏覽器環境登入解鎖，三筆均可見。從桌機匯出的備份核對附件關聯及 SHA-256，JPEG（76,674 bytes）、MP4（52,722 bytes）、PDF（1,902 bytes）皆與合成原檔一致。此測試未涵蓋實體手機、鎖屏、大型影片或長時間斷線。

## 大型私人影片中斷續傳

以本機 Chromium 桌機與手機視窗、模擬 Supabase 儲存服務驗證。在合成 MP4 加入 free 區塊，檔案共 12,052,722 位元組。上傳的加密日誌包含影片與先前紀錄。第一個完整片段成功後模擬下一段失敗，觸發頁面回到前景的事件。第二個完整片段成功後再次中斷，關閉分頁並用同一瀏覽器重新登入解鎖。四個完整的 4 MB 片段各成功傳輸一次，最終雲端版本包含全部四個路徑。以獨立瀏覽器重新下載並比對影片每個位元組，兩種視窗皆通過。

這次未測實機鎖屏、作業系統終止程序、伺服器已收檔但回應遺失或正式 Supabase 續傳。建置與單元測試並行時有一項 CLI 測試超時，獨立重跑 110 項均通過。六項模擬雲端測試、lint、型別檢查與依賴稽核通過。

## 首頁附件與跨國地點

本機 Chromium 桌機與手機模擬視窗使用合成資料，驗證搬家起始日前後的地點、院所與住所不符時需要選擇、單次改用其他城市及重新載入後的事件地點。一次加入 JPG、MP4、PDF，再選相同照片，草稿維持三份附件。另以模擬貼上與拖放測試檔名日期提示。單元測試涵蓋格式 9 備份升級、格式 10 還原、居住起始日重複與檔名日期歧義。會員版使用模擬服務，未存取正式病歷。未測實體手機相機與跨國旅行時的裝置設定。

環境長時間暫停後重跑，113 項單元測試、94 項一般端對端測試（含離線重載、手機導覽、列印與儲存鍵位置）、6 項模擬會員測試通過。一般版和會員版均建置成功。型別、lint、凍結鎖檔安裝及更新 tar、minimatch 後的 pnpm audit 均通過。

## 格式 11 與嘔吐交接核對

本機 Chromium 使用隔離的合成資料，時區 America/Toronto。輸入總數五次、兩次未消化食物及兩次液體，驗證儲存停用。改為三次液體後，系統要求核對交接文字。取消後保留草稿；修訂後儲存，重載後確認同一 ID、原文可查、修訂及分段相符。中文、英文與雙語的螢幕、列印模式和 PDF 文字各檢查一次，另以新環境重測，九項均通過。390 像素手機視窗另測只用欄位，未將原句列入交接。未做實體印表機或正式雲端跨裝置測試。

114 項單元及 94 項桌機與手機端對端測試通過。端對端套用原測試設定，僅允許重用已啟動的本機 4173 靜態站。pnpm build、lint、typecheck 和 audit 均通過。備份測試涵蓋格式 10 升級與格式 11 還原，原文及修訂分開保留。

## 首次開啟

以本機 Chromium、390 × 844 手機模擬視窗測量一般版，改動前後各三次獨立瀏覽器環境。停用 Service Worker 並阻擋對外連線，首頁出現體驗入口 350 ms 後統計同源 Resource Timing 的 decodedBodySize。首次請求 JavaScript 從 2,819,559 bytes 降到 730,514 bytes，包含預載及預取，不包含之後的離線安裝、使用者操作或私人資料。首次內容繪製中位數從 328 ms 降到 136 ms，僅代表首次看見內容（包括載入動畫），無法推估真實手機互動時間。數值為本機小樣本，最終另微調圖框與腳印動畫相位。

本機 lint、typecheck、114 項單元測試、一般版與雲端版建置及 audit 通過。預設 4173 已占用，使用 3976 替代，96 項桌機與手機模擬測試及 8 項雲端模擬測試通過，涵蓋停等腳本時的全畫面載入、減少動態效果、慢速展示期間登入、離線重開、導覽與列印。未在實體手機或正式 Supabase 量測。

## 會員登入後的本機優先讀取

本機一般版與雲端版建置、lint、typecheck、audit、114 項單元測試、96 項一般版端對端測試，以及 8 項模擬雲端測試通過。使用替代連接埠 3976 和 3981。以合成帳號、照片、影片和 PDF 在獨立 Chromium 環境測試，未連正式 Supabase 或使用實體手機。

桌機及手機視窗重新登入相同版本，私人 Storage 物件下載皆為 0 次。刻意暫停新版下載，確認可先讀舊版，恢復後閒置首頁自動更新。另驗證未儲存草稿保留、下載期間本機儲存後顯示衝突，以及跨裝置匯出影片內容一致。此次未量測真機解密時間。

## 站內載入與操作回饋

一般版和雲端版建置、lint、typecheck、audit、114 項單元測試、8 項雲端模擬測試通過。一般版端對端測試初跑 97/100 通過。慢速切頁案例改為停用該案例的 Service Worker 並以新增頁標題確認目的地，重新執行儲存、切頁、刪除的桌機及手機案例共 6 項均通過。手機英文摘要移除譯文時曾未在 5 秒內反映，原測試單獨重跑通過，原因未確定。未以同一輪全綠計算。測試使用本機替代連接埠和 Chromium 手機視窗，包含離線重開、雙語列印、弱化動畫、延遲載入時返回首頁及暫停 IndexedDB 寫入。未使用實體手機。

## 自動英文摘要與移除譯文

舊版以合成案例在手機視窗按住移除院名按鈕，等待自動翻譯開始再放開，重現按鈕停用而舊院名仍在的情形。原先逾時沒有逐次操作追蹤，無法確認唯一成因。調整後在翻譯期間可移除已記住的院名。首次自動翻譯與離線改寫共用一個 Worker，另測停用及重啟自動翻譯、雙語輸出、列印和跨欄位用藥記憶。手機模擬英文摘要完整測試 15.7 秒，包含建檔、編輯、重載及 PDF 輸出，並非單次翻譯耗時或實機效能。

一般版 build、lint、typecheck、audit、114 項單元測試及 100 項 Chromium 端對端測試通過。預設 4173 已使用，以本機 3976 執行並同步調整測試內固定網址。未使用私人病歷或呼叫外部翻譯服務。

## Gemini 單次選用翻譯

一般版 build、typecheck、lint、audit、117 項單元測試及 102 項 Chromium 桌機與手機視窗端對端測試通過。使用本機 3976 及合成資料，涵蓋預設關閉、重新勾選、只傳確認文字、拒絕不合規內容、429 暫停與回退到實際裝置端模型、修改不重送、離線重開及列印。另在 Chromium 以本機伺服器及模擬上游回應驗證 POST /api/translate，未呼叫正式 Google API 或確認帳單。未測實機與公開部署環境。

## Gemini 正式 API 合成測試

以獨立 Chromium 手機視窗及本機網站送出兩批請求，每批只含同兩句合成文字。正式 gemini-3.1-flash-lite 兩次均回覆 HTTP 200。首輪問句加入原文沒有的第一人稱，核對規則攔下該句。修訂翻譯指示後第二輪兩句均通過檢查並出現在雙語摘要。此為操作驗證，不代表整體翻譯準確率。

另在伺服器呼叫上游時注入 HTTP 429，確認應用程式提示額度不足並自動切換本機。首輪本機把食慾低落誤譯成食物數量不足，補強問句、食慾子句及譯文檢查後，確認回退及離線改寫可保留原意。未刻意耗盡真實額度，沒有查詢帳單，也未使用私人紀錄。正式請求僅用於這次手動驗證，自動化測試仍使用模擬上游。

修正後一般版建置、型別、lint、audit、118 項單元測試與 102 項端對端測試通過。端對端以 3976 替代連接埠執行，涵蓋桌機與手機模擬視窗、離線重開及雙語列印。

## Gemini 整批預覽與一次確認

另以 Chromium 模擬手機（390 × 844），從本機就醫摘要送出 14 項不同的合成就醫原因，實測正式 Gemini API（gemini-3.1-flash-lite）。確認前零請求，按一次同意後依序送出 12 項、2 項，兩批均回傳 HTTP 200。逐筆以原文核對 API 回覆、英文編輯欄與雙語摘要，14 項都對應正確，無漏項或本機回退。人工檢視語意未見顛倒或錯配，但「舔毛」譯為較籠統的 grooming。這次只驗證這組合成文字，未測實體手機或其他醫療欄位。

一般版 build、typecheck、lint、audit、121 項單元測試、102 項端對端測試通過。使用合成文字及模擬 Gemini 回應，未消耗正式配額。以 25 項測試依序拆為 12、12、1，另測第二批額度不足保留前批結果、停止後續請求、取消授權、整批驗證與去重。桌機及手機 Chromium 在 3976 測試確認前零請求、排除與加回、一次確認兩項、額度回退及後續編輯不重送，另含離線重開、導覽及雙語列印。以 375 × 810 視窗檢視兩項文字的預覽，未測實體手機。

## 具體照護行為的英文草稿

以 390 × 844 Chromium 模擬手機，在隔離的本機日誌中使用 14 項不同的合成文字，透過正式 gemini-3.1-flash-lite 實測兩輪。每輪一次確認、確認前零請求，確認後兩批（12、2）皆 HTTP 200。兩輪均逐筆比對模型輸出、英文編輯欄及雙語摘要，14 項皆配對正確。配對正確不等於語意全對。

第一輪有一項把昨晚的持續動作延伸為 since last night。加入時間範圍指引後，第二輪為 Constant scratching last night。第二輪五項含「舔毛」的句子都保留 licking 和 fur，包括有否定、頻率及兩種動作的例子。另以七項單元案例檢查具體與籠統譯文。詞彙檢查無法保證時態、否定範圍或其他語意正確，模型重跑可能不同。未使用私人資料、實體手機或附件。

本機建置、ESLint、型別檢查、128 項單元測試及 102 項桌機與手機端對端測試通過，涵蓋離線重開、手機導覽及雙語列印。pnpm audit 未報告已知漏洞。

## 本機翻譯備援對照

Chromium 模擬手機（390 × 844），使用與上述 Gemini 測試相同的 14 筆合成就醫原因，重建隔離日誌。以假金鑰攔截伺服器對外呼叫，模擬 HTTP 429，並實際執行瀏覽器本機翻譯及逐筆比對摘要。未連線 Google 或消耗配額。結果如下。

- 第一批即達上限，確認前零請求，確認後只嘗試一次。調整前僅 4 筆帶入英文，10 筆未帶入。「飯前喝水」成了 Drink water before dinner.，增加了晚餐及指令語氣。調整後 14 筆都帶入英文並對應正確。
- 第二批才達上限，以前次實測的英文模擬第一批回應，12 筆英文維持不變。其餘 2 筆交由本機完成。合計 14 筆均與雙語摘要一致。
- 同一測試從按下同意到檢查完成，調整前約 15.4 秒，調整後約 1.2 秒，包含固定等待 0.9 秒。單次觀察，非實機效能基準。
- 這組資料用於開發與回歸，全部符合本機句型，不能推論其他自由文字的準確率。保留模型處理未知語句，另測未涵蓋的部位、數字及疑問句不被規則截斷。

下表的 Gemini 欄為前次正式 API 第二輪結果。本機欄的「—」代表未帶入英文。

| 合成原文 | Gemini | 本機調整前 | 本機調整後 |
| --- | --- | --- | --- |
| 飯後開始舔毛 | Licking the fur started after meals | — | Onset of fur licking after eating. |
| 最近常常舔毛 | Licking the fur frequently recently | — | Frequent fur licking recently. |
| 今天沒有舔毛 | No licking of fur today | — | No fur licking today. |
| 昨天晚上一直抓癢 | Constant scratching last night | It's been scratching all night. | Constant scratching last night. |
| 早上偶爾打噴嚏 | Occasional sneezing in the morning | — | Occasional sneezing in the morning. |
| 最近掉毛增加 | Increased shedding recently | — | Increased shedding recently. |
| 早上乾嘔 | Retching in the morning | — | Retching in the morning. |
| 今天軟便 | Soft stools today | — | Soft stools today. |
| 飯前喝水 | Drinking water before meals | Drink water before dinner. | Water intake before eating. |
| 之後還要檢查嗎？ | Is a follow-up examination required? | Is an examination still needed later? | Is an examination still needed later? |
| 今天早上沒有嘔吐，但不太想吃東西。 | No vomiting this morning but decreased appetite | No vomiting this morning, but not very interested in eating. | No vomiting this morning, but not very interested in eating. |
| 下午吃乾糧 | Ate dry food in the afternoon | — | Dry food intake in the afternoon. |
| 沒有抓癢但一直舔毛 | No scratching but constant licking of fur | — | No scratching, but constant fur licking. |
| 餐後偶爾舔毛 | Occasional licking of fur after meals | — | Occasional fur licking after eating. |

## 口語、否定與多症狀的雙語摘要

先寫下 24 句不同的合成就醫原因及預期意思，並以全文比對排除既有測試、領域程式和文件中的相同句子。在隔離的 Chromium 手機視窗（390 × 844）輸入資料，每輪核對確認前零請求、預覽內容、英文編輯欄與同一列的雙語摘要。Gemini 用正式 gemini-3.1-flash-lite，每輪分兩批各 12 句。另以假金鑰攔截上游並回覆 HTTP 429，讓瀏覽器跑真正的本機備援。

| 路徑 | 初測帶入英文 | 調整後帶入英文 |
| --- | --- | --- |
| Gemini | 22/24 | 24/24 |
| 本機 | 8/24 | 24/24 |

Gemini 初測實際回傳 24 句。「不太想吃飯」譯成 Decreased interest in eating、「好像」譯成 Seeming，被原檢查誤擋。另有三句「吃完就吐」未保留立即性。本機初測把「喝水變少」譯成水源變少，還把「早上沒吐但是晚上吐了」譯成 No vomit in the morning, but at night.，第二個動作不清楚。

下表是調整後第一次重測，當時尚未加入下一輪對相對日期的修正。帶入數是英文有顯示且對到原文的筆數，並非翻譯準確率。這批文字用於開發，不是獨立驗證集。多症狀的共同時間可能只寫在第一項，仍需核對修飾範圍。未測實體手機或個人紀錄。

| # | 合成原文 | Gemini | 本機 |
| --- | --- | --- | --- |
| 1 | 傍晚吃完就吐了 | Vomiting immediately after eating in the early evening | Vomiting immediately after eating in the early evening. |
| 2 | 傍晚飯後嘔吐 | Vomiting after the meal in the early evening | Vomiting after eating in the early evening. |
| 3 | 傍晚吃完東西就吐了 | Vomiting immediately after eating in the early evening | Vomiting immediately after eating in the early evening. |
| 4 | 這幾天胃口變差 | Appetite became worse over these few days | Worsening appetite over the past few days. |
| 5 | 這幾天食慾下降 | Appetite decreased over these few days | Decreased appetite over the past few days. |
| 6 | 這幾天不太想吃飯 | Not very interested in eating over these few days | Not very interested in eating over the past few days. |
| 7 | 昨天晚上沒有吐但有拉肚子 | No vomiting last night but diarrhea | No vomiting last night, but diarrhea. |
| 8 | 今天沒拉肚子但有軟便 | No diarrhea today but soft stools | No diarrhea today, but soft stools. |
| 9 | 早晨沒有咳嗽也沒有打噴嚏 | No coughing and no sneezing in the morning | No coughing in the morning, and no sneezing. |
| 10 | 下午沒有嘔吐但偶爾乾嘔 | No vomiting in the afternoon but occasional retching | No vomiting in the afternoon, but occasional retching. |
| 11 | 昨天有咳嗽但今天沒咳嗽 | Coughing was present yesterday but no coughing today | Coughing yesterday, but no coughing today. |
| 12 | 飯後沒吐也沒乾嘔 | No vomiting and no retching after the meal | No vomiting after eating, and no retching. |
| 13 | 早晨咳嗽而且打噴嚏 | Coughing and sneezing in the morning | Coughing in the morning, and sneezing. |
| 14 | 最近一直舔毛，還常常抓癢 | Continuous fur licking recently and frequent scratching | Constant fur licking recently, and frequent scratching. |
| 15 | 上午吐了，下午拉肚子 | Vomited in the morning and diarrhea in the afternoon | Vomiting in the morning, and diarrhea in the afternoon. |
| 16 | 昨天晚上咳嗽、打噴嚏、乾嘔 | Coughing, sneezing, and retching last night | Coughing last night, sneezing, retching. |
| 17 | 今天喝水變多但吃飯變少 | Water intake increased today but food intake decreased | Increased water intake today, but decreased food intake. |
| 18 | 這幾天好像有咳嗽，偶爾打噴嚏 | Seems to have a cough these past few days and occasional sneezing | Possible coughing over the past few days, and occasional sneezing. |
| 19 | 前天吃完乾糧就吐了 | Vomited immediately after eating dry food the day before yesterday | Vomiting immediately after eating dry food the day before yesterday. |
| 20 | 早上沒吐但是晚上吐了 | No vomiting in the morning but vomiting in the evening | No vomiting in the morning, but vomiting in the evening. |
| 21 | 餐後沒有拉肚子也沒有軟便 | No diarrhea and no soft stools after a meal | No diarrhea after eating, and no soft stools. |
| 22 | 晚上偶爾抓癢，而且一直舔毛 | Occasional scratching in the evening and continuous fur licking | Occasional scratching in the evening, and constant fur licking. |
| 23 | 今天早上有軟便但沒拉肚子 | Soft stools present this morning but no diarrhea | Soft stools this morning, but no diarrhea. |
| 24 | 最近食欲變差，喝水變少 | Appetite has become worse recently and water intake has decreased | Worsening appetite recently, and decreased water intake. |

### 追加的 8 句

第一輪 24 句調整後另寫 8 句，先列預期語意，再用同一方式盲測。首次 Gemini 8 句帶入，但第 6 句把早晨補成今天早上。本機 7 句帶入，第 8 句未帶入。修正日期與時段後，同批重測如下。第 2 句 Gemini 重複了時間，第 8 句本機時間位置略生硬。以下保留實際回傳字句。

| 合成原文 | Gemini | 本機 |
| --- | --- | --- |
| 今天晚上吃完罐頭就吐了 | Vomiting immediately after eating canned food in the evening today | Vomiting immediately after eating canned food this evening. |
| 昨天早上沒有乾嘔但有吐 | No retching in the morning yesterday, but vomiting in the morning yesterday | No retching yesterday morning, but vomiting. |
| 前天有拉肚子，昨天沒拉肚子 | Diarrhea the day before yesterday, no diarrhea yesterday | Diarrhea the day before yesterday, and no diarrhea yesterday. |
| 傍晚偶爾咳嗽，還一直打噴嚏 | Occasional coughing in the early evening, sneezing throughout the early evening | Occasional coughing in the early evening, and constant sneezing. |
| 最近吃飯變多但喝水變少 | Increased food intake and decreased water intake recently | Increased food intake recently, but decreased water intake. |
| 早晨沒抓癢也沒舔毛 | No scratching and no fur licking in the morning | No scratching in the morning, and no fur licking. |
| 今天好像有軟便 | Seems to have soft stools today | Possible soft stools today. |
| 昨天傍晚吐了，今天早上打噴嚏 | Vomiting in the early evening yesterday, sneezing in the morning today | Vomiting yesterday early evening, and sneezing this morning. |

完整端對端測試 102 項通過，涵蓋離線重開、手機導覽及列印。追加日期修正後重新建置、執行 159 項單元測試、ESLint、型別檢查和 4 項桌機與手機 Gemini 及英文摘要端對端測試，皆通過。pnpm audit 未報告已知漏洞。

日期調整後再跑最初 24 句，兩條路徑均有 24 筆對應英文，但正式 Gemini 的第 23 句出現不同回覆 Soft stools in the morning but no diarrhea，遺漏「今天」。最後加上日期檢查，用該筆原始合成錯譯模擬伺服器回覆，確認系統拒收後由本機自動填入 Soft stools this morning, but no diarrhea.。最後這個檢查只針對漏日案例重播，沒有再次呼叫正式 API 跑全部 32 句。

## 今日照護、接續病程和雙語就醫

本機建置、型別、ESLint、162 項單元測試與 104 項 Chromium 桌機及模擬手機端對端測試通過。pnpm audit 未報告已知漏洞。含離線重開、手機導覽、附件及列印測試。

隔離的合成日誌先記嘔吐兩次，接續「下午又一次」，再記「晚上沒有再吐了」。重新載入後由首頁直接開啟雙語摘要，確認列出合計三次與晚間未再發生。測試多個可能來源、結案、拆組、超出時限、摘要取消選取及時間未知情形。另用 390 × 844 視窗檢視補記預覽與摘要，確認無水平溢出、可切換完整摘要、篩選待核對譯文、列印隱藏工具列及由七日內回診連至原紀錄。沒有使用實體手機或正式會員資料。未將整份病程傳給外部模型。近況關聯採既有分類與本機規則，不能涵蓋任意口語，次數仍須核對。

## 檢驗報告與歷次數值比較

本機 Node 24，合成資料。pnpm test 通過 165 項，pnpm e2e 通過 108 項（含離線重載、行動版導覽與列印媒體）。最後調整手動輸入、日期防護及檢體選擇後重新建置，桌機與手機模擬的 lab-ocr 共 4 項再次通過。pnpm lint、typecheck、build、audit 通過，稽核未回報已知漏洞。

- 從首頁與新增就醫上傳 JPEG、影像型 PDF 及文字 PDF。檢查核對前禁止儲存、草稿尚未寫入歷史、改值後重新整理與歷次比較、取消改手填不帶回候選值。下載的 JPEG 和文字 PDF 逐位元比對一致。辨識測試攔截外站及 /api/ 請求，未觀察到外送。
- 單次掃描曾把合成資料 85.5 讀成 855。加入第二次辨識與差異攔截，單元測試覆蓋漏小數、列序變動、日期歧義、不同單位、參考範圍及檢驗方法缺漏。兩次相同也可能有誤，仍須人工核對。
- Chromium 手機模擬使用檔案注入，未驗證實體相機、手機記憶體、真實院所版面或正式雲端同步。測試結果不代表臨床辨識率。
