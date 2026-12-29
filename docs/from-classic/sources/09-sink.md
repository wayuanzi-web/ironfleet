# 從經典版搬來的東西（09 沉沒的演出，1-6c）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。錄製的物理是 1-7a 搬的，見 `03-flood.md`。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `engine/fx/sink/edit.js` | `tools/phys/sink_game.js` 的 `sphEdit` | C：放慢、快轉、跳過的想法與倍率照它；片長上下限、要緊的窗口、短版重寫 |
| `engine/fx/sink/cams.js` | 同一個檔的 `sphCams`、`sphShots` | C：鏡位的種類與距離照它，按船長縮放；看斷口的鏡頭重寫 |
| `engine/fx/sink/rooms.js` | `tools/ui/cvin.js`、`tools/ui/shin.js` | C：艙裡有什麼照它，形狀改成由沉沒檔的船殼與分艙算出來 |
| `engine/fx/sink/hulk.js` | `tools/phys/sink_game.js` 的 `sphRenderBuild` 與斷口的著色 | C：切成幾截、鋸齒、越深越暗的想法；接到底座的實例畫法 |

不是搬來的、這次新寫的：`tape.js`、`worker.js`、`queue.js`、`judge.js`、`script.js`、`cues.js`、`shape.js`、`merged.js`、`index.js`。沒有搬任何圖、聲音、模型。
