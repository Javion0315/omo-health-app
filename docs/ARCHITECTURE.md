# 架構與取捨

## 由畫面到本機

Nuxt 4 靜態 SPA 使用 app/pages/[...slug].vue 作為共用導覽與路由分派。HomePanel 由目前檔案計算統計。JournalPanel 共用清單與摘要篩選，EventEditor 同時處理新增與詳情編輯，FileItem 管理短期 Blob URL。Pinia 的 useHealth 負責載入、訊息和操作狀態。中英文共用 Nuxt i18n locale，domain/words.ts 提供可獨立測試的詞彙和摘要，畫面短句用 tr 配對。

1. 使用者輸入先留在表單。category 對應 Zod discriminated union。發生時間以 UTC ISO 保存並記錄 IANA 時區。日期篩選按原當地日，時間排序按 UTC。夏令時間缺口與重複時刻拒絕新輸入，避免猜測。七日統計為最近 168 小時。
2. 對選定附件檢查檔名、MIME、容量及檔頭。儲存前驗證整份物件圖，檢查重複 ID、孤立附件、跨檔案關聯和預算。Blob 非同步檢查在交易前完成，避免等待檔案讀取時失去交易。
3. infrastructure/repo.ts 的 Local 實作非同步 Repository。Dexie v1 的 state 表以 local 為鍵，存放 rev 和一份含 Settings、Pet[]、EventRow[]、FileRow[] 的快照。交易內比對 rev 才取代快照，另一頁更新時拒絕舊寫入。刪除事件同步清除引用和附件。成功後重讀更新畫面。版本升級需新增 db.version(n).stores(...).upgrade(...) 與對應備份轉換測試。
4. 單一快照簡化交易與還原，代價是每次寫入重驗整體，記憶體與延遲隨筆數增加。限制 10,000 筆事件、1,000 件附件、100 MB 原件，共用於兩個空間。JSON 中 Blob 轉 Base64，還原上限 160 MB，嚴格驗證後整批覆寫。未提供增量合併。未來可拆分 indexed tables、惰性讀取附件並將設定與展示切換操作納入遠端 adapter。
5. Summary Engine 接收檔案、已勾選且符合篩選的事件和原件清單。編號依當次順序，參照表保留 UUID。自由文字不翻譯，未選事件不帶入。列印 CSS 隱藏控制列，避免拆分短事件。附件另下載。

## PWA

@vite-pwa/nuxt 的 generateSW 使用 Workbox 預快取靜態入口、chunks、字體、圖示、公開合成展示檔。Nuxt 生成的入口鍵為 /，導覽 fallback 同樣用 /，排除 /api 和 /auth。沒有通用 runtime cache。clientsClaim 在初次啟用接管，更新需手動確認。網路狀態只作提示。安裝依瀏覽器事件或說明降級。

## 建置

pnpm build 使用固定 static preset 與 .output/public。headers.mjs 的 CSP 函式在 Nitro prerender:generate 階段注入 inline script SHA-256 允許清單，早於 HTML 寫出及 Workbox revision 計算；generate 後的 CLI 只驗證必要入口與最終 CSP，不再改寫 HTML。部署端不得改寫這些腳本。Vercel 明列核心子路由及 /200、/404 重寫，其他靜態資源保留原路徑。開發與預覽資料因 origin 不同而分開。
