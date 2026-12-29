# 從經典版搬來的東西（03 船的浮沉，1-7a）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `engine/ship/flood/phys.js` | `tools/phys/yphys.js` | B：算式與排法照抄。船型改成一定要給、水深由外面給、海底改成七個站各看龍骨與甲板的兩舷、沉到底不再刪船、步長可以換；多了反注水上限、起火減半、兩種殉爆開關 |
| `engine/ship/flood/record.js` | `tools/phys/yphys.js` 的錄製那一段 | B：只搬算式 |
| `test/ship/classic/bb.json`、`cv.json`、`dd.json` | `tools/phys/` 的船型資料與情境、`sink_game.js` 的遊戲旋鈕 | A：數字照抄，換成 `sink.json` 的格式 |
| `test/ship/classic.test.mjs` 裡的雜湊 | `tools/phys/` 的基準雜湊；另外 14 個情境用經典版同一份程式跑出來 | 實測資料 |

不是搬來的、這次新寫的：`data.js`（白名單、換算）、`index.js`（沉沒中的判定、存檔、開場狀態、帶到下一段、往後預跑）、`generic.js`、`accept.mjs`。
