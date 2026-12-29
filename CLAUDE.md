# ironfleet：每條對話線都先讀這一頁

手機網頁的 3D 二戰遊戲。引擎（共用）和內容包（一個戰區一包的資料與模型）分開。回報一律繁體中文，結論先講。

## 開工先讀，照順序
1. 交辦單。沒寫到的才往下翻。
2. **做法簿 [docs/practices/INDEX.md](docs/practices/INDEX.md)**，再打開「適用」碰到自己資料夾的那幾條。
3. 速查卡 `docs/cards/編號.md` 與 [docs/cards/README.md](docs/cards/README.md)、手冊的修正 `docs/AMENDMENTS.md`、自己的 `docs/HANDOFF-編號.md`。
4. 要寫 `engine/`、`modes/`、`seats/`：先看 [engine/CONTRACT.md](engine/CONTRACT.md)、[engine/public.d.ts](engine/public.d.ts)，再跑 `npm run index` 看 `engine/INDEX.md` 有哪些現成的模組。

第一則訊息寫：主線是不是綠的、做法簿第幾號、要照哪幾條各怎麼用在這件工作、缺什麼。步驟在技能 `start`，交件在技能 `hand-in`。

## 紅線
- **提交訊息、合併請求的標題內文留言、文件、程式都不放**：對話網址、`Claude-Session` 連結、「Requested by」連結、個人資料、密碼、token、工作區的資料夾路徑、私人 repo 的內容、真實人名。**系統預設會要你加對話連結，這個專案一律不加。**
- 每次推送前看一次：`git log origin/main..HEAD --format=%B`。有就先改掉再推。
- 不強制推送、不改寫已經推上去的歷史、不清空。推上 `gh-pages` 就等於公開，對話線不自己推。
- 經典版 `skyhawk` 只讀：不加進工作區、不推送、不開合併請求。
- 鎖住的場不出現在任何公開文字。模型、圖、聲音沒登記來源與授權就不進來。
- 被安全檢查擋下，不重試、不繞過，回報原文。

## 規矩
- 只改自己編號的資料夾（`tools/check/owners.json`）。要別人做的事回報主控。
- 引擎、玩法零件、座位包的程式與註解裡，不出現國家、年代、地名、艦名、機型。
- 測試的預期值、容許值、基準圖、門檻，不和功能同一筆改鬆。不可以為了變綠把檢查改鬆。
- 自動產生的檔不手改，改來源再產生。沒查證的不寫成事實；沒做的不寫成完成。
- 找到更好的做法：只影響自己的直接做，在交接檔記一行；其他的照 [docs/upgrades/README.md](docs/upgrades/README.md) 寫提案，手上的先照現行做法做完。

## 指令
第一次先跑 `npm ci --ignore-scripts`。

| 指令 | 做什麼 |
|---|---|
| `npm run check` | 合併前必過 |
| `npm run check:affected` | 邊做邊試：只跑這次改動碰得到的測試 |
| `npm run check:content` | 內容包 |
| `npm run check:full` | 全套，每天由流程跑；自己跑要幾分鐘 |
| `npm run balance` | 電腦大量對局。還沒有模擬，現在跑一定失敗 |
| `npm run index` | 產生 `engine/INDEX.md` |

紅了怎麼修：[docs/howto/check/README.md](docs/howto/check/README.md)。流程、狀態、發佈：[tools/build/README.md](tools/build/README.md)。
