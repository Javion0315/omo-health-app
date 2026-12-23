# 一句話記錄

## 怎麼用

1. 從中央新增入口輸入一句觀察，例如「今天早上把早餐全部吐出來了」。瀏覽器可立即用本機字詞比對。任何模式下，自己輸入的文字、病程與檔案都不會交給雲端模型。
2. 若常用不同說法，可選「下載到此裝置」。首次需約 150 MB 流量及額外運行記憶體，建議使用 Wi-Fi。等待「已啟用，可離線使用」，試試「牠一下就把晚餐掃光了」。模型來自同一個網站。清理網站資料或儲存空間不足可能需要重新下載。移除模型不會刪除健康紀錄。
3. 確認分類來源及結果後再按「套用並核對」。核對時間、時區、次數和單位，最後按儲存。可保留原文改選類別。每次處理一項觀察。模型無法保證辨認所有否定、反問及多事件，不自動填數量、不翻譯病史、不作醫療判斷。

## Gemini 展示設定

只有展示模式的「試用 Gemini 內建範例」按鈕會呼叫雲端。可選 3 句繁中與 3 句英文。使用者修改任何字元後，舊結果會失效並回到本機。重選樣本時，若已有不同文字會先詢問是否取代。

- 使用專用、**未連結 Cloud Billing** 的 Gemini Free Tier 專案。先至 [AI Studio](https://aistudio.google.com/) 核對資格、[模型價格](https://ai.google.dev/gemini-api/docs/pricing)、[實際配額](https://ai.google.dev/gemini-api/docs/rate-limits) 和 [使用條款](https://ai.google.dev/gemini-api/terms)。請限制金鑰只用於 Gemini API。
- 在 Vercel 的伺服器環境變數或專案根目錄未追蹤的 .env.local 設定 GEMINI_API_KEY，並在確認專案為免費層後設定 GEMINI_FREE_TIER_CONFIRMED=true。缺任一項時端點會拒絕呼叫 Google。切勿使用 NUXT_PUBLIC_、前端設定或提交金鑰。
- 此旗標是管理者聲明。程式無法從 API key 查詢帳單狀態，若切換到付費專案或價格變更，請撤銷旗標或移除金鑰。應用程式不啟用計費、不自動切付費金鑰或其他供應商。
- 本機用 Node 24 執行 pnpm build 和 pnpm preview。preview 讀取 .env.local。一般 pnpm dev 只有前端流程，無 Gemini 函式時自動使用本機。Vercel 使用根目錄 api/demo.ts 的 Node Function，僅複製靜態資料夾的主機沒有此端點。
- 成功後分類下方顯示實際模型名稱。未設定、離線、超時或回傳結果無效時，畫面顯示備援狀態。沒有個人資料的雲端測試需求時，可完全不設定金鑰。

## 資料流與限制

雲端按鈕只能請求 POST /api/demo?sample=0 至 5，不夾帶 body、cookies 或來源網址。伺服器從 domain/demo.json 依編號取出固定文字，只接受預定分類或 unknown。429、暫時性服務錯誤及逾時可從 gemini-3.5-flash-lite 切至 gemini-3.1-flash-lite，每次最多兩次上游請求。權限錯誤直接停止。429 至少暫停 60 秒，採計 Retry-After。各執行個體合併同時請求，合成結果保留 60 秒，失敗保留 10 秒。不同實例可能共用專案配額且無法共用記憶體。HTTP 回應禁止快取。對外開放前宜在主機限制請求速率。

本機在 Web Worker 執行 [多語 MiniLM 量化模型](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2)。以平均池化和正規化產生向量，取 30 組合成範例中各類別最高餘弦相似度。最高分低於 0.55、前兩名差距不足 0.08 或 unknown 時不採用語意結果，回到字詞比對。相似度不代表正確率。少於 4 或超過 300 字元、超過 128 tokens 時只用字詞比對。已辨認的否定、分類競爭或語意與字詞衝突時交給使用者判斷。任何建議都需自行核對。

pnpm model、dev 和 build 會執行 prepare-model.mjs。首次會從 Hugging Face 下載固定修訂的公開資源，SHA-256 驗證後在 .local-model 重用。模型分成兩檔，搭配斷詞器、ONNX Runtime Web 及合成向量放入 public/semantic/v1。這些產物不進 Git 或 PWA 預快取。模型檔、WASM 在瀏覽器再次驗證。更換模型、套件、參照語句或向量格式時請同步更新快取名稱、資源版本及校驗碼。
