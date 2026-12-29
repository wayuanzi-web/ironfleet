# 07 交接：1-3a 戰場核心（不帶畫面）（2026-12-29）

- **做到哪**：`engine/core/` 全部寫好，用假單位、假武器、假的平海與有島的世界測。`createBattle()`、`restoreBattle()` 由 `makeCore(零件)` 給。用法、零件長什麼樣子在 `engine/core/README.md`，型別全文在 `engine/core/parts.js`。
- **單段怎麼判**搬進 `engine/core/end.js`、`route.js`；原本的核對程式改成 `test/core/single.test.js`，一句都沒少；`docs/plans/07-single/` 刪了。任務怎麼換（難度、題目、無雙那一格）是 `schema/` 的事，先放在 `test/core/goal-of.mjs` 當替身。
- **好幾段的**沒有寫：`nextStep()`、`judge()`、`chainState()`、`settleChain()` 碰到就丟例外。0-5e（#71）合併後照它改 `end.js`、`route.js`。
- **能力**：CAP-03、05、10、19 做完；CAP-06 先做結束、電腦接手、看著打完、`onDry`。

## 自己決定的
| 決定 | 為什麼 | 怎麼退回 |
|---|---|---|
| 行為、武器、感測、世界由外面交進核心，不由核心引用 | 依賴方向不准核心往外引用；測試也才換得了假的 | 在 `engine/shell/` 固定組好一份 |
| 用到還沒做的，開場一次列出來丟例外 | 打到一半才壞最難查 | `parts.js` 的 `notYet()` 改成只記一筆 |
| 離開邊界的電腦單位先自己回頭，到最外圈才算撤離 | 不然繞大圈的飛機會白白不見 | `battle.js` 的 `steerSquad()` 最後一段 |
| 前段正在沉的，帶到下一段算已經沉了 | 段與段之間有時間 | `carry.js` 的 `alive` 那一格 |
| 倍率、張數、畫面取不取事件都不進雜湊；倍率事件另用一段編號 | 快轉的那一場要和 1 倍的逐步相同 | — |
| 按了收場的鍵，當步就判，不等每 6 步一次 | 按下去要馬上有反應 | `battle.js` 的 `input()` |

## 請主控轉給別條線
- **08（1-2）**：①`buildSetup()` 要填核心多認的幾格，見 `engine/core/README.md` 的表：`tables.mode`、`groups[].more` 的 `loadout`、`ammo`、`initial`、`carried` ②段間帶入直接叫 `carryIn()`、`applyCarry()`、`howMany()`，不要另寫 ③`test/core/goal-of.mjs` 是任務那一半的參考，做好 `engine/schema/` 後讓 `test/core/single.test.js` 改讀正式的，再刪掉它 ④`tools/check/budget.json` 說上限檔有了就改讀 `engine/core/limits.json`，現在有了。
- **08（檢查）**：`tools/check/test/single-run.test.js` 的六條已經搬進 `test/core/single.test.js`，原檔會自動略過，可以單獨一筆刪掉；`plans.test.js` 也少一條。
- **07（0-5e，#71）**：它改了 `07-single/` 的兩個檔，這裡刪了，後合併的那一邊會衝突：保留刪除，把差異搬到 `engine/core/end.js`、`test/core/single.test.js`。
- **1-6、1-7、1-8**：照 `parts.js` 的 `Behavior`、`Weapon` 寫；最小的例子在 `engine/core/test/fakes.js`。1-7a 要給段間浮沉（`carryIn()` 的 `settle`），沒給而戰役檔寫了 `floodSec` 會丟例外。
- **1-9**：同時攻擊玩家的上限（難度那一格的 `attackers`、`arriveGapSec`）跟著 CAP-14 做，這裡只算出名額、還沒有限制誰可以攻擊。
- **09（1-9）**：`parts.now` 給 `performance.now`，算不完才會自動降倍率；除錯時 `freeze: true` 會擋住寫快照的人。

## 坑
- 剛 `sit()` 的那一刻還沒坐好，下一步才生效；同一格接著 `act()` 會回 `none`。
- 型別註解要放在 `import` 後面，放前面 typescript 會看不懂。
- `node --test 資料夾` 不能用，要寫 `"engine/core/test/*.test.js"`。
