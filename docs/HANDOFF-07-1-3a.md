# 07 交接：1-3a 戰場核心（不帶畫面）（2026-12-29）

- **做到哪**：`engine/core/` 全部寫好，用假單位、假武器、假的平海與有島的世界測。`createBattle()`、`restoreBattle()` 由 `makeCore(零件)` 給。用法、零件長什麼樣子在 `engine/core/README.md`，型別全文在 `engine/core/parts.js`。
- **單段怎麼判**搬進 `engine/core/end.js`、`route.js`；原本的核對程式改成 `test/core/single.test.js`，一句都沒少；`docs/plans/07-single/` 刪了。任務怎麼換（難度、題目、無雙那一格）是 `schema/` 的事，先放在 `test/core/goal-of.mjs` 當替身。
- **0-5e（#71、#107）已經併進來**：最後一段、中間段用的判法（`tick`、`settleOne` 多的那幾格）搬進 `end.js`，`07-single/` 照刪，`07-chain/`、`07-surface/` 改讀 `engine/core/end.js` 與 `test/core/goal-of.mjs`。
- **好幾段的還沒接**：`nextStep()`、`judge()`、`chainState()`、`settleChain()` 碰到就丟例外，等 0-5e 線改好 `public.d.ts` 那幾格，再另開一筆照 `07-chain/chain.mjs` 做。
- **能力**：CAP-03、05、10、19 做完；CAP-06 先做結束、電腦接手、看著打完、`onDry`。

## 第 2 輪改了什麼（2026-12-29）
必改六條各先寫會紅的測試再改。改的時候另外找到四個同一類的洞，一起補了，打星號的就是。

| 條 | 改成 | 測試 |
|---|---|---|
| 1 玩法零件看的單位 | 玩法零件自己一份，每一步算完、要看才更新；★開場的 `start()` 也看得到（原本是空的，一讀就丟例外） | `step.test.js`「玩法零件看到的單位…」 |
| 2 快轉遇敵 | 倍率變動不再清事件；倍率那一件不交給玩法零件，外殼照樣收得到，排在同一步的後面 | 「坐著快轉時碰到敵人…」 |
| 3 同一格的搖桿 | 只留最後一次，和按住的一樣就不記；★中間放過手的不合併（原本會把放手蓋掉）；★方向量化再量一次也一樣（原本正上方、正下方重播會差半圈） | 「同一格裡搖桿…」「方向量化…」 |
| 4 `follow`、`escort` 指到別方 | 位置與走向只讀情報；沒看到就去它開場的位置，和 `attack` 一樣 | `units.test.js`「…沒有情報就跟不到」 |
| 5 換算表 | 大於等於左邊就用右邊，不內插；比第一格小用第一格 | `carry.test.js`「數量換成分隊的數目」 |
| 6 `worst` | 帶進來比它好才用它。壓不了的五格（`flood`、`trimDeg`、`hangar`、`parked`、`unstable`）、沒帶那一格、打錯字，組開場時丟例外。★`count` 的 `ammo`、`when` 沒給 `full`、`holds` 也丟例外（原本給總發數、給 0） | 「worst：…」七條 |

主控的更正清單七件都做了（`zigzag` 弧度、`slot` 整數、`units` 的格子寫進說明、`more.hdgs`、`rounds: null`、`Snapshot.env`、遮蔽區漂移的說明與測試）。**還沒做、要等別人的**：
- 等 #79：`actions` 寫得到 `special:stunt`，每個參數各一筆 `KeyState`；`act(a, v)` 問 `why("a:v")`；`why("auto:level")` 要認得；`auto` 收座位檔的參數或 `off`。另開一筆小的。
- 好幾段的路線那一筆，驗收先記著：中間段按「看結算」要有反應、之後被打沉不算輸；「保住誰」的各種寫法都認；`docs/HANDOFF-07-5e.md`「審核留下的建議」給 1-3a 的四條；敵人射出去的（`Now.foe`）與現在是哪一段（`Now.seg`）要由 `battle.js` 的 `nowIs()` 給。
- `docs/HANDOFF-00-1-1.md` 還寫 `07-single` 的舊位置，那一份歸 00。

**跟著 0-5e 改變的單段行為**（`battle.test.js` 三條，先紅再改）：①自己先沒了，水裡、空中的還會落地，只換得到部分達成，不會再贏；沒有東西在飛就當場結束 ②離開以後在等結果，再按一次 `tmp.result` 就照現在的判；接口說明那一格由 0-5e 線改，這裡沒動 ③`endWhen` 可以寫 `{"win": true}`；部分達成有寫 `text` 的，結算那一句用它的。

審核的其他建議先記著：`sequence` 兩步落在同一個 6 步窗會漏第二步、`restoreBattle()` 沒核對開場資料的雜湊、命令裡值是 `undefined` 的格、`goto` 不存在的地點晚一點才說（1-2 接上時一起看）；`timeline.js` 漸變與延遲爆炸的邊界測試（1-3b）；已全沉的分隊下命令要不要給原因（1-9）。

## 自己決定的
| 決定 | 為什麼 | 怎麼退回 |
|---|---|---|
| 行為、武器、感測、世界由外面交進核心，不由核心引用 | 依賴方向不准核心往外引用；測試也才換得了假的 | 在 `engine/shell/` 固定組好一份 |
| 用到還沒做的，開場一次列出來丟例外 | 打到一半才壞最難查 | `parts.js` 的 `notYet()` 改成只記一筆 |
| 離開邊界的電腦單位先自己回頭，到最外圈才算撤離 | 不然繞大圈的飛機會白白不見 | `battle.js` 的 `steerSquad()` 最後一段 |
| 前段正在沉的，帶到下一段算已經沉了 | 段與段之間有時間 | `carry.js` 的 `alive` 那一格 |
| 倍率、張數、畫面取不取事件都不進雜湊；倍率事件另用一段編號 | 快轉的那一場要和 1 倍的逐步相同 | — |
| `follow` 的 `slot` 沒寫、或那個位置本來就是帶頭那一隊的，就接在最後一個後面 | 不會疊在一起 | `commands.js` 那一行的 `Math.max` |
| 跟著別方的，在它正後方 200 公尺 | 它的隊形看不到，不能照它的排 | `commands.js` 的 `TAIL` |
| 之字只寫 `true` 的，90 秒、30 度〔預設值〕 | 格式准寫 `true`，沒有數字會壞掉；4-3b 再調 | `commands.js` 的 `ZIGZAG` |
| `worst` 的舵、幾成速度、電，和這一段自己的開場狀態同時寫時，速度取比較慢的，其他以 `worst` 為準 | 前段的結果沒有這幾格可以比 | `battle.js` 的 `enlistMinds()` |
| 開場就寫了不存在的隊的命令，開場時丟例外 | 打到一半才壞最難查 | `openSim()` 開頭那一行 |
| 按了收場的鍵，當步就判，不等每 6 步一次 | 按下去要馬上有反應 | `battle.js` 的 `input()` |

## 每 600 步頓一下的修正（2026-12-29）
- 原因：每 600 步把整場狀態抄一份算雜湊，那一步要 6 到 16 毫秒（上限 4）。
- 決定：`makeCore({ …, marks: false })` 就不算，走出來的每一步都一樣；**正式遊玩（1-9）一律給 `false`**。沒寫是開著，測試與重播核對照舊。要核對某一場：拿它的輸入紀錄重播，那時再開。
- 為什麼不分攤：分攤要先留一份快照，光快照在雲端就要 2 到 3 毫秒，手機會更久（推估），一樣會頓。退回法：拿掉 `index.js` 那一行的 `parts.marks !== false`。
- 雜湊的值沒有變；算法改成一趟寫完，不先複製一份排好的，時間約為原來的四成。
- **存檔也會佔一步**：滿名額 84 個假單位、131 KB，雲端量存檔中位 1.6 毫秒、讀檔 2.6；頁面剛開的第一次分別 9.6、7.2（程式還沒熱）。手機還沒量。存檔請放在暫停、過段、切到背景的時候做，不要在打的中間定時存（給 1-9）。

## 請主控轉給別條線
- **08（1-2）**：①`buildSetup()` 要填核心多認的幾格，見 `engine/core/README.md` 的表：`tables.mode`、`groups[].more` 的 `loadout`、`ammo`、`initial`、`carried` ②段間帶入直接叫 `carryIn()`、`applyCarry()`、`howMany()`，不要另寫 ③`test/core/goal-of.mjs` 是任務那一半的參考，做好 `engine/schema/` 後讓 `test/core/single.test.js` 改讀正式的，再刪掉它 ④`carryIn()` 遇到 `count.ammo` 要給 `full(兵器, 彈)`＝剩幾成（兵器表在 `schema/` 手上），`count.when` 要給 `holds`（0-5e）；沒給會丟例外 ⑤`worst` 不能寫的五格請格式檢查先擋，`worst` 要壓的那一格 `fields` 也要有 ⑥`tools/check/budget.json` 說上限檔有了就改讀 `engine/core/limits.json`，現在有了。
- **08（檢查）**：`tools/check/test/single-run.test.js` 的六條已經搬進 `test/core/single.test.js`，原檔會自動略過，可以單獨一筆刪掉；`plans.test.js` 也少一條。
- **07（0-5e 那條線）**：`docs/plans/07-single/` 沒有了，以後單段的判法改 `engine/core/end.js`、`test/core/single.test.js`。`Snapshot.closing` 那一格要寫：離開以後不能取消；在等結果時 `why("tmp.result")` 是空字串，再按就照現在的判；自己先沒了、在等落地的，兩顆都是 `leaving`。`engine/CONTRACT.md` 第 124 行同一件事也請一起改。
- **1-6、1-7、1-8**：照 `parts.js` 的 `Behavior`、`Weapon` 寫；最小的例子在 `engine/core/test/fakes.js`。1-7a 要給段間浮沉（`carryIn()` 的 `settle`），沒給而戰役檔寫了 `floodSec` 會丟例外。
- **1-9**：同時攻擊玩家的上限（難度那一格的 `attackers`、`arriveGapSec`）跟著 CAP-14 做，這裡只算出名額、還沒有限制誰可以攻擊。
- **09（1-9）**：`makeCore()` 要給 `marks: false`，不然每 10 秒頓一下；存檔放在暫停、過段、切到背景的時候。
- **09（1-9）**：`parts.now` 給 `performance.now`，算不完才會自動降倍率；除錯時 `freeze: true` 會擋住寫快照的人。

## 坑
- 剛 `sit()` 的那一刻還沒坐好，下一步才生效；同一格接著 `act()` 會回 `none`。
- 型別註解要放在 `import` 後面，放前面 typescript 會看不懂。
- `node --test 資料夾` 不能用，要寫 `"engine/core/test/*.test.js"`。
