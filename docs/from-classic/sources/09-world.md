# 從經典版搬來的東西（09 海、天與雲，1-6b）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `engine/world/waves.js` 的四列波與水圈 | `tools/ocean/p1_core.js`（`OCW_make`） | B：算式與常數照抄，狀態改由參數傳進來 |
| `engine/world/test/waves-classic.json` | 用經典版同一段程式跑出來的 300 點 | 實測資料 |
| `engine/world/draw/looks.js` 的白天、黃昏、低太陽、陰天四列 | `index.html` 的光照預設 `LK`（day、dusk、gold、over） | C：顏色用經典版自己的反解換成場景線性，再乘上那一列的曝光；夜裡兩列是新寫的 |
| `engine/world/draw/sea.js` | `index.html` 的海面材質與同心圓網格（0.45） | C：網格、三層細紋、反射上限的數字照抄；天空反射、水深、雲影、白浪門檻是新寫的 |
| `engine/world/draw/noise.js` 的水面細紋 | `index.html` 的 `seaTex` | C：做法相同，亂數換成自己的 |
| `engine/world/draw/glsl.js` 的天空漸層 | `index.html` 的 `skyGL` | C：只搬三段顏色怎麼混 |

不是搬來的、這次新寫的：太陽月亮的位置、雲、破洞、雨、煙、沙、視線、地形查詢、簡單的島。
