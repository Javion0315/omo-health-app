# OMO HEALTH · v1.1.0

**One Pet. One Health Journey.** 一隻貓咪，一份持續累積的健康歷程。

當症狀在候診時消失、兩間醫院各有一份報告，飼主需要把當時的畫面、檢查和後續反應放回同一條時間軸。

以下截圖為 v0.1 介面。新版請見 [更新紀錄](CHANGELOG.md) 和 [資料轉換](docs/MIGRATION.md)。

![展示資料的桌機首頁](docs/desktop.png)

[初次使用](docs/welcome.png) · [手機畫面](docs/mobile.png)

## 展示病程與返回操作

展示模式的時間軸提供嘔吐與食慾、體重與進食、排尿與排便三組合成病程。編輯既有紀錄後，儲存或取消會回到原本的站內頁面。若直接開啟編輯網址而沒有來源頁，會返回日誌或就醫清單。

## 貓咪嘔吐影像觀察

「新增 → 症狀 → 嘔吐」選取照片或影片後，裝置會自動比對食物塊、血色痕跡、深色顆粒等外觀。影片只看一格，播放到想看的位置後可重新取樣。首次需下載約 104 MB，原件留在裝置上。按「將未確認的 AI 描述加入外觀」可保留來源標記，再自行核對並儲存。

這是實驗性外觀比對，無法確認是否出血、食物消化程度或就醫急迫性。遇到警訊請直接聯絡動物急診，不需先拍照或等待辨識。[使用方式與限制](docs/VISUAL.md)

## 一句話記錄

中央新增入口可輸入觀察，核對分類後再儲存。自行輸入的文字只在本機處理。選擇下載 MiniLM（約 150 MB）後可離線辨識不同說法。展示模式可另外試用 Gemini，限內建合成範例。詳見 [操作、隱私與伺服器設定](docs/QUICK_NOTE.md)。

## 先試一次

1. 首頁選「體驗展示模式」。Omo、院所、時間與文件都是假資料。選「症狀」，輸入嘔吐次數，附上 public/demo/photo.jpg。
2. 回首頁選「就醫」，填院所、原因，展開補充詳細資訊，勾選剛才的症狀。上傳 public/demo/blood.pdf，分類為血液檢查。從「用藥」可連結這次就醫。
3. 日誌以發生地月曆查看日常紀錄。手機底欄可直接進入就醫。健康時間軸可建立病程、勾選既有紀錄並手動更新狀態，或切換完整時間軸依日期、院所及類型查找。
4. 總覽、就醫或病程詳情可建立摘要。預設最近七個發生地日期，進階設定可調整選取。選擇報告語言及是否列出文件後產生草稿，補充病史和問題。核對後複製或列印另存 PDF，關閉瀏覽器自帶頁首頁尾以免網址出現在文件。原件請分開下載。
5. 設定可切換個人與展示空間、重設展示事件、匯出完整 JSON 或清除資料。還原會整批取代兩個空間，請先備份。展示空間自行新增的紀錄仍標註 DEMO，重設範例事件時會保留。若編輯內建事件，重設會還原該筆的內容和附件。

> 本版本為產品展示用途。資料儲存於目前使用的瀏覽器。請勿輸入真實個人敏感資訊或醫療文件。
>
> 僅供觀察與溝通，無診斷、處方或治療建議。緊急時優先尋求獸醫協助。

## 在本機執行

Node.js 24.24.0、pnpm 11.25.0。先解壓縮，在含 package.json 的目錄操作。首次開發或建置需連線下載固定版本的公開模型。基本功能無須金鑰或資料庫伺服器。

```sh
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm dev
```

瀏覽 http://localhost:3000 。正式版才啟用 Service Worker。停止開發伺服器後執行

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm preview
```

正式預覽位於 http://127.0.0.1:4173 。請勿直接雙擊 index.html。停止 preview 後可跑下列測試，Playwright 會自行啟動預覽。

```sh
pnpm exec playwright install chromium
pnpm e2e
pnpm audit
```

已有可用 Chromium 可改設 CHROME_PATH 指向執行檔，跳過瀏覽器下載。測試使用獨立瀏覽器環境。詳見 [實測紀錄](docs/TEST_REPORT.md)。

## 安裝與離線

首次保持連線直至 Service Worker 啟用。Chrome 等瀏覽器支援時按安裝，iOS Safari 使用分享 → 加入主畫面。若無安裝選項可繼續使用網站。安裝與持久儲存由平台決定。離線仍可操作本機事件與摘要。新版本出現時先儲存表單再確認重載。清除站點資料、無痕環境結束、裝置遺失或容量回收都可能造成資料遺失，請定期備份並保護未加密 JSON。

## 技術與限制

Nuxt 4 SPA、Vue 3、TypeScript strict、Pinia、Tailwind、Lucide、Nuxt i18n、Dexie / IndexedDB、Zod、@internationalized/date、Vite PWA / Workbox、Vitest、Playwright。英文 Lora 與 Inter 本機打包，授權見 public。中文依裝置字體。銀虎斑品牌圖為本次 AI 生成的示意插畫，非真實病患照片。短片為靜態示意圖編碼的播放測試檔。

單一個人檔案，預設頭像固定。無自動翻譯、醫療判讀、帳號或雲端同步。摘要僅含附件索引。瀏覽器支援度會影響相機、MOV、剪貼簿、列印、離線與安裝。未儲存的表單在主動離頁時會失去。大型備份可能受記憶體限制。請參閱 [需求](docs/PRD.md)、[架構](docs/ARCHITECTURE.md)、[安全](docs/SECURITY.md)、[AI 協作](docs/AI_COLLABORATION.md) 及 [後續規劃](docs/ROADMAP.md)。
