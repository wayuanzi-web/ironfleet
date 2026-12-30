# 從經典版搬來的東西（01 玩家飛行，1-8a）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`；中間經過試搬（分支 `line/01-flight-trial`，提交 `749f9d0`，[試搬的表](01-flight-trial.md)）。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔 | 試搬的檔 | 方式 |
|---|---|---|
| `engine/air/body.js` | `src/flight.js` 的力學（升阻力、推力、轉動、急轉加成） | B：算式照抄，數字搬到兵器表，不用全域變數 |
| `engine/air/assist/hand.js` | `src/flight.js` 的簡易與直接操縱、體感、附近敵機輔助、手感表 | B |
| `engine/air/assist/stunt.js` | `src/flight.js` 的特技 | B |
| `engine/air/pullup.js` | `src/flight.js` 的自動拉起 | B：地面高度改問世界接口 |
| `packs/common/units/fa18e/unit.json` 的 `params`、`assist` | `src/flight.js` 的 `AC` 與手感表 | 數字照抄，角度換成度；沒有出處的列在 `assumed` |
| `test/air/classic/*.json` | `test/baseline/*.json` | A：用經典版跑出來的紀錄 |
| `test/air/replay.test.mjs`、`golden.test.mjs`、`touch.test.mjs`、`segments.mjs` 的段落、容許值與範圍 | `test/replay.mjs`、`golden.js`、`touch.js` | B：同一組輸入，改接新的模組 |
| `test/air/demo/main.js` 的鏡頭距離與高度 | `src/view.js` | C：數字照抄 |

不是搬來的：`engine/air/pilot.js`（電腦駕駛）、`index.js`、試飛頁的圈。模型是 `packs/common/models/air/fa18e` 的產物，出處在它自己的 `licenses.json`。

## 1-8b 機砲、炸彈、武器基準
| 新檔 | 經典版 `index.html` | 方式 |
|---|---|---|
| `engine/weapons/gun/index.js`、`packs/common/units/gun-20` | 機砲的初速、射速、散布、壽命 | C：數字照抄 |
| `engine/weapons/bomb/index.js`、`packs/common/units/mk83` | `dropBomb()` 與落點 | C：重寫，加上空氣阻力與風 |
| `test/weapons/classic/baseline.json` | 六種武器與干擾彈各 1,000 次 | A：用經典版跑出來的紀錄，量法在 `measure.mjs` |
| `seats/air/camera.js` 後上方的距離與看寬 | 跟機鏡頭 | C：數字照外殼替身 |
