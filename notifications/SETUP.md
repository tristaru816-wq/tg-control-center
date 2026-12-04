# 啟用 TG 手機推播

網站的通知入口已準備好；在完成以下雲端部署及手機測試前，不能視為已啟用鎖屏提醒。

## 1. 雲端計費與登入

在 Firebase 的 `tg-control-center` 專案確認已啟用 Blaze（依用量計費）。此設定需要專案擁有人確認付款帳戶；不要把密碼或服務帳號金鑰貼到 GitHub 或對話。

此功能部署一個 HTTPS 通知 API 與一個每分鐘檢查的排程。可能有 Functions、Cloud Scheduler、Firestore、建置與儲存費用。未設定保證零費用。可以在 Google Cloud 設預算提醒（預算提醒不會自動限制支出）。

## 2. 部署

在 Cloud Shell，從儲存庫根目錄執行：

```sh
bash notifications/deploy.sh
```

如果 Firebase CLI 提示尚未登入，執行 `npx --yes firebase-tools login --no-localhost`，完成登入後再執行部署。部署會建立／更新 `tgNotifyApi` 與 `tgNotifyMonitor`，不部署或修改原 Telegram 執行服務、不更改桌面腳本、不覆寫 Firestore 規則。

請確認目前 Firestore 規則仍與儲存庫的 `firestore.rules` 一致：只有管理員可存取自己的 `adminData`；其他路徑預設禁止。新功能的訂閱、推播私鑰及事件存於 `tgNotificationPrivate`，僅透過伺服器 Admin SDK 存取。若實際規則包含全資料庫開放讀取，請先收緊規則再部署。

## 3. 手機啟用與驗收

1. iPhone 從 Safari 開啟 https://tristaru816-wq.github.io/tg-control-center/ 。從分享選單「加入主畫面」，由主畫面圖示開啟。
2. 登入管理員，進入「電腦執行 → 手機異常通知」，按「重新檢查」。應顯示雲端監測運作中；若剛部署，等下一分鐘再檢查。
3. 點「開啟通知」並允許，再按「測試通知」。確認手機實際收到。
4. 方便時手動關閉桌面執行器，等待超過 2 分鐘與下一輪每分鐘檢查，驗證離線提醒；再次啟動，驗證恢復提醒。測試期間桌面排程不會執行。
5. 鎖屏後再做一次驗證，才能確認背景推播。無網路、專注模式、使用者關閉權限等會影響顯示；推播不保證即時送達。

## 行為

- 首次有回報後，`online=false` 或 `lastSeen` 超過 120 秒視為離線。每分鐘檢查，因此逾時通知通常約 2–3 分鐘，仍受雲端排程延遲影響。
- `blocked=true` 或帳號 `status=unknown` 時提醒。訊息只包含帳號名稱與一般說明，不傳電話、驗證碼、排程內容或 Session。
- 相同異常只在狀態轉變時建立事件，解除時提醒一次。推播失敗會重試最多 5 分鐘，使用固定通知 tag 減少重複；平台在極端重試情境不保證端到端恰好一次。
- 新訂閱若已有異常，可於下一輪收到初始提醒。已無訂閱時不持續讀取桌面資料。
- 通知只提醒，不啟用、停用、解鎖任何 TG 帳號，不發送 TG 訊息。
- 按「關閉此手機通知」會移除此手機的伺服器訂閱；其他手機不受影響。
- 前端加入 service worker 只處理推播，沒有頁面快取與 fetch 攔截，不影響 Firebase 登入及原網站更新。

## 停用監測

先在各手機關閉此手機通知；若不再使用，在 Cloud Scheduler 停用 `firebase-schedule-tgNotifyMonitor-asia-east1` 工作，或透過 Firebase CLI 刪除這兩個函式。這不影響原本桌面排程。
