# 架構與取捨

## 多貓、分批輸入與病程整理

settings.activePetId 指向個人空間中的貓咪，展示模式保留此選擇。切換時以 petId 重建快取中的頁面。事件讀取、就醫建議、統計與摘要都以目前檔案為範圍。所有檔案共用同一份快照，切換只做資料篩選，無法隔離共用裝置的其他使用者。

BatchNote 將每段觀察保留為可編輯草稿，domain/diary.ts 在裝置上拆分與解析欄位。選用的 Gemini 端點只接收預覽過的詞表索引。app/store.ts 儲存前再次檢查 petId，所有草稿轉為有效事件後才在一次 Local.change 內寫入。就醫原因和病程重點使用同一個本機統計函式，沒有生成式醫療解讀。

## 由畫面到本機

Nuxt 4 靜態 SPA 使用 app/pages/[...slug].vue 作為共用導覽與路由分派。HomePanel 由目前檔案計算統計。JournalPanel 分派月曆、醫療分類與時間軸，SummaryPanel 處理摘要，EventEditor 同時處理新增與詳情編輯，FileItem 管理短期 Blob URL。Pinia 的 useHealth 負責載入、訊息和操作狀態。中英文共用 Nuxt i18n locale，domain/words.ts 提供可獨立測試的詞彙，畫面短句用 tr 配對。

1. 使用者輸入先留在表單。category 對應 Zod discriminated union。發生時間以 UTC ISO 保存並記錄 IANA 時區。日期篩選按原當地日，時間排序按 UTC。夏令時間缺口與重複時刻拒絕新輸入，避免猜測。七日統計為最近 168 小時。
2. 對選定附件檢查檔名、MIME、容量及檔頭。儲存前驗證整份物件圖，檢查重複 ID、孤立附件、跨檔案關聯和預算。Blob 非同步檢查在交易前完成，避免等待檔案讀取時失去交易。
3. infrastructure/repo.ts 的 Local 實作非同步 Repository。Dexie v1 的 state 表以 local 為鍵，存放 rev 和一份含 Settings、Pet[]、EventRow[]、Episode[]、FileRow[] 的快照。交易內比對 rev 才取代快照，另一頁更新時拒絕舊寫入。刪除事件同步清除引用和附件。成功後重讀更新畫面。快照升級見 MIGRATION.md，僅調整欄位時無需更改 Dexie 索引。
4. 單一快照簡化交易與還原，代價是每次寫入重驗整體，記憶體與延遲隨筆數增加。限制 10,000 筆事件、1,000 件附件、100 MB 原件，共用於兩個空間。JSON 中 Blob 轉 Base64，還原上限 160 MB，嚴格驗證後整批覆寫。未提供增量合併。未來可拆分 indexed tables、惰性讀取附件並將設定與展示切換操作納入遠端 adapter。
5. domain/clinical.ts 的 SummaryService 只讀取已選事件和允許列出的原件，以來源日期分組。快速版顯示各觀察最後值，完整及病程版保留各次測量。症狀缺次數時不推算總數。藥物按飼主提供的療程名、藥名、劑量、單位、途徑、頻率、期間、狀態及就醫連結分組，必要資訊不足則分列。保留每次時間及反應。原文不翻譯，UUID 僅供內部關聯。草稿不持久化。

## v1.2 接入方向

以 petId 作資料邊界。先設計 User 與 PetMembership 的角色、撤權、伺服器端授權及稽核，再建立遠端 Repository 與逐筆版本衝突處理。區分處方、實際給藥及具來源檔案的檢驗項目。若保留摘要，記錄來源事件版本及確認者。展示資料不遷入帳號，個人資料須由使用者確認後才匯入。

## PWA

@vite-pwa/nuxt 的 generateSW 使用 Workbox 預快取靜態入口、chunks、字體、圖示、公開合成展示檔。Nuxt 生成的入口鍵為 /，導覽 fallback 同樣用 /，排除 /api 和 /auth。沒有通用 runtime cache。clientsClaim 在初次啟用接管，更新需手動確認。網路狀態只作提示。安裝依瀏覽器事件或說明降級。

## 建置

pnpm build 使用固定 static preset 與 .output/public。headers.mjs 的 CSP 函式在 Nitro prerender:generate 階段注入 inline script SHA-256 允許清單，早於 HTML 寫出及 Workbox revision 計算；generate 後的 CLI 只驗證必要入口與最終 CSP，不再改寫 HTML。部署端不得改寫這些腳本。Vercel 明列核心子路由及 /200、/404 重寫，其他靜態資源保留原路徑。開發與預覽資料因 origin 不同而分開。
