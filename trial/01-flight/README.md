# 試搬玩家飛行（0-4，試作，不合併）

報告在主線的 `docs/from-classic/TRIAL-REPORT.md`。這裡只留給 1-8a 參考。

`src/flight.js` 由 `tools/port-flight.js` 從經典版固定版本 3c6898f 產生，不要手改。

## 跑起來
在這個資料夾開任何靜態伺服器，用瀏覽器打開 `index.html`。例如 `python3 -m http.server 8080`。

## 放上公開試玩頁
在 repo 根目錄：`node trial/01-flight/tools/pack-preview.js && node tools/build/publish.js 01-flight`。會先跑公開前掃描，沒過就不推。模型的來源與授權登記在 `licenses.json`。

## 測試（在這個資料夾裡跑；要開瀏覽器的需要 Playwright 與 Chrome）
| 指令 | 查什麼 |
|---|---|
| `node test/golden.js` | 飛行性能 6 項 |
| `node --import ./test/node3.mjs test/replay.mjs` | 操作重播 12 段，對照 `test/baseline/`；不用瀏覽器 |
| `node test/layout.mjs` | 兩種版面有沒有重疊、夠不夠大；不用瀏覽器 |
| `node test/touch.js` | 真的觸控事件，和經典版的結果比 |
| `node test/smoke.js` | 起飛、暫停、墜海重來、存檔名、外連 |
| `node --import ./test/node3.mjs test/range.mjs` | 靶機與機砲；不用瀏覽器 |
| `SCALE=2 node test/shots.js <輸出資料夾>` | 截圖 |

重錄對照檔要先有經典版的唯讀副本：`CLASSIC=<經典版資料夾> node test/replay-record.js`。
