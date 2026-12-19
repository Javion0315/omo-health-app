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
