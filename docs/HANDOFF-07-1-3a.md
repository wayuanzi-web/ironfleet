# 07 交接：1-3a 戰場核心（不帶畫面）（2026-12-29）

- **做到哪**：`engine/core/` 全部寫好，用假單位、假武器、假的平海與有島的世界測。`createBattle()`、`restoreBattle()` 由 `makeCore(零件)` 給。用法、零件長什麼樣子在 `engine/core/README.md`，型別全文在 `engine/core/parts.js`。
- **單段怎麼判**搬進 `engine/core/end.js`、`route.js`；原本的核對程式改成 `test/core/single.test.js`，一句都沒少；`docs/plans/07-single/` 刪了。任務怎麼換（難度、題目、無雙那一格）是 `schema/` 的事，先放在 `test/core/goal-of.mjs` 當替身。
- **0-5e（#71、#107）已經併進來**：最後一段、中間段用的判法（`tick`、`settleOne` 多的那幾格）搬進 `end.js`，`07-single/` 照刪，`07-chain/`、`07-surface/` 改讀 `engine/core/end.js` 與 `test/core/goal-of.mjs`。
- **好幾段的還沒接**：`nextStep()`、`judge()`、`chainState()`、`settleChain()`、`outlook()`、`redo()` 碰到就丟例外，等 0-5e 線改好 `public.d.ts` 那幾格，再另開一筆照 `07-chain/chain.mjs` 做。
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
| `follow` 的 `slot` 沒寫、或那個位置本來就是帶頭那一隊的，就接在最後一個後面 | 不會和帶頭的疊在一起；好幾隊都沒寫 `slot` 跟同一隊，彼此會疊（建議 1，歸 1-7） | `commands.js` 那一行的 `Math.max` |
| 跟著別方的，在它正後方 200 公尺 | 它的隊形看不到，不能照它的排 | `commands.js` 的 `TAIL` |
| 之字只寫 `true` 的，90 秒、30 度〔預設值〕 | 格式准寫 `true`，沒有數字會壞掉；4-3b 再調 | `commands.js` 的 `ZIGZAG` |
| `worst` 的舵、幾成速度、電，和這一段自己的開場狀態同時寫時，速度取比較慢的，其他以 `worst` 為準 | 前段的結果沒有這幾格可以比 | `battle.js` 的 `enlistMinds()` |
| 開場就寫了不存在的隊的命令，開場時丟例外 | 打到一半才壞最難查 | `openSim()` 開頭那一行 |
| 按了收場的鍵，當步就判，不等每 6 步一次 | 按下去要馬上有反應 | `battle.js` 的 `input()` |

## 請主控轉給別條線
- **08（1-2）**：①`buildSetup()` 要填核心多認的幾格，見 `engine/core/README.md` 的表：`tables.mode`、`groups[].more` 的 `loadout`、`ammo`、`initial`、`carried` ②段間帶入直接叫 `carryIn()`、`applyCarry()`、`howMany()`，不要另寫 ③`test/core/goal-of.mjs` 是任務那一半的參考，做好 `engine/schema/` 後讓 `test/core/single.test.js` 改讀正式的，再刪掉它 ④`carryIn()` 遇到 `count.ammo` 要給 `full(兵器, 彈)`＝剩幾成（兵器表在 `schema/` 手上），`count.when` 要給 `holds`（0-5e）；沒給會丟例外 ⑤`worst` 不能寫的五格請格式檢查先擋，`worst` 要壓的那一格 `fields` 也要有 ⑥`tools/check/budget.json` 說上限檔有了就改讀 `engine/core/limits.json`，現在有了。
- **08（檢查）**：`tools/check/test/single-run.test.js` 的六條已經搬進 `test/core/single.test.js`，原檔會自動略過，可以單獨一筆刪掉；`plans.test.js` 也少一條。
- **07（0-5e 那條線）**：`docs/plans/07-single/` 沒有了，以後單段的判法改 `engine/core/end.js`、`test/core/single.test.js`。`Snapshot.closing` 那一格要寫：離開以後不能取消；在等結果時 `why("tmp.result")` 是空字串，再按就照現在的判；自己先沒了、在等落地的，兩顆都是 `leaving`。`engine/CONTRACT.md` 第 124 行同一件事也請一起改。
- **1-6、1-7、1-8**：照 `parts.js` 的 `Behavior`、`Weapon` 寫；最小的例子在 `engine/core/test/fakes.js`。1-7a 要給段間浮沉（`carryIn()` 的 `settle`），沒給而戰役檔寫了 `floodSec` 會丟例外。
- **1-9**：同時攻擊玩家的上限（難度那一格的 `attackers`、`arriveGapSec`）跟著 CAP-14 做，這裡只算出名額、還沒有限制誰可以攻擊。
- **09（1-9）**：`parts.now` 給 `performance.now`，算不完才會自動降倍率；除錯時 `freeze: true` 會擋住寫快照的人。

## 坑
- 剛 `sit()` 的那一刻還沒坐好，下一步才生效；同一格接著 `act()` 會回 `none`。
- 型別註解要放在 `import` 後面，放前面 typescript 會看不懂。
- `node --test 資料夾` 不能用，要寫 `"engine/core/test/*.test.js"`。

## 1-6f（#79）要的六件，另一筆補的
都在 `engine/core/keys.js`、`battle.js`，說明在 `engine/core/README.md`「要交給它的零件」，測試在 `keys.test.js`（核心）與 `test/core/keys.test.js`（和動作清單對）。

| 件 | 做法 |
|---|---|
| 1 同一個動作的兩種參數各一筆 | 行為模組的 `actions` 照座位檔的寫法列，快照就是那幾筆 |
| 2 `act(a, v)` 問 `why("a:v")` | `v` 是字才帶上；數字、搖桿值照問動作 |
| 3、4 `auto` | 照值設定、`off` 關。`route`、`helm` 換成電腦照命令開；`level`、`turn`、`waypoint` 由行為模組看 `fromActions` 的 `auto` 自己算 |
| 5 清單只寫 `zone.next` | 帶參數問就是問它 |
| 6 一定要填的格 | 開關的 `next`、`auto` 的 `on` 與 `next` 由核心補；`at`、`pick`、`on` 由行為模組填，漏了用 `lacks()` 查得出來 |

- **1-6、1-7、1-8 的行為模組**：自己的測試要跑一次 `lacks(snapshot().player.keys, 動作清單)`，要是空的。
- **1-9**：座位檔的 `auto`（坐下去哪幾件先給電腦）核心沒有讀，坐好以後由外殼一件一件叫 `act("auto", "guns")`。原本再叫一次會關掉，現在不會。
- 自己決定：沒有帶值的 `act("auto")`＝有開就關，沒開就開清單上第一種。退回：`battle.js` 收 `auto` 那一行。

## #111 的審核轉來的兩件，和上面六件同一筆
**1. 開始等結果就換電腦開**（`07-engine.md` 第 17 題「停手等結果」寫「從那一步起玩家不再出手，電腦駕駛、不開火」；原本贏了、補戰果的時間用完，玩家還能開）：
- 開始等的那一步，和玩家按「離開」走同一條路：離開座位（發 `seat-out`）、電腦把它開去還沒做到的地方、不開火、不能再坐回去。沒有東西要等、當場就收的不換。
- 兩顆收場鍵照 #111 寫的 `Snapshot.closing`：還沒按過離開就在等的，`tmp.result`、`tmp.return` 都是空字串，先按一次是離開（那架已經是電腦在開，按了只是記下來）；再按 `tmp.result` 才是現在結算，這時 `tmp.return` 是 `leaving`。自己先沒了、還沒贏的，兩顆都是 `leaving`，離開以後才沒了的也一樣。
- 等的時候飛到邊界，不再對玩家發 `bounds-warn`。
- 一起修好的：開始等、或被擊落而離開座位，快轉的上限原本要等下一次按鍵才放開；剛才「敵人有動作」留下的 5 秒不准快轉，離開座位以後也不算了（設計書同一題「快轉」那一條）。
- 退回：`battle.js` 的 `decide()` 叫 `goHome()` 那一行。測試在 `battle.test.js`「贏了、補戰果的時間用完…」起的六條。

**2. 只有一段的 `outlook()`、`redo()`**：`engine/core/route.js`，測試 `test/core/route-one.test.js`。`outlook()` 一律 `open`（後面沒有段）；`redo()` 清掉那一段的結果、`restarts` 加 1、給新的一份。好幾段的兩支都丟例外，和多段路線那一筆一起做。

- **1-9（外殼）**：收到 `seat-out` 又看到 `Snapshot.closing` 有值，就收掉座位的按鍵、換跟拍鏡頭、給「快轉」與收場鍵。

## #84 第 2 輪審核的 6 條建議，歸哪一件
| # | 建議 | 歸誰、現在怎樣 |
|---|---|---|
| 1 | 好幾隊都 `follow` 同一隊、都沒寫 `slot`，目的地幾乎相同（樣本 `midway-1942` 有三隊跟 `soryu`） | **1-7**（隊形，`commands.js` 的 `follow`）。上面那張表的說法已改 |
| 2 | 按鍵格要的可以開始做 | 這一筆做了 |
| 3 | `closes(…)`、「已經沒了的不算在等結果」兩處改壞不會紅 | 這一筆補了測試，兩處改壞都會紅 |
| 4 | 之字漏換、還留著 `deg` 不報錯；`worst` 的分區名、狀態寫錯字悄悄沒作用 | **1-2**：格式檢查或組開場時擋 |
| 5 | 用不完的彈（`rounds` 是 `null`）配 `ammo: 0`，這一段打不出去，帶到下一段又變回用不完 | **1-7**：`battle.js` 的 `enlistMinds()` 算 `u.body.ammo` 那兩行 |
| 6 | `chain.mjs` 檔頭的型別檢查指令報 3 個錯 | **多段路線那一筆**：`07-chain/` 到時整個刪掉。現在不動，因為要改的 `goal-of.mjs` 是既有的標準，不能和功能同一筆改 |

## #116 第 1 輪審核退回的，和它的建議
**必改：等結果的時候電腦把那架開出戰場，本來會贏的變成輸**。在等結果（自動換手、自己按離開都一樣）時飛出邊界的，算離場：發 `leave`、單位記 `withdrawn`，不發 `player-lost`，收場照樣等到落地。還在打的時候自己飛出去、等的時候真的被擊落，照舊算玩家沒了。連帶：
- 飛出去以後到不了、回不來的（`reach`、`returned`）不再空等；`escape` 照樣數到滿，出去以後算沒人看到。
- 按離開時已經回到家的，留在家附近，不會又被開走而丟掉 `returned` 那顆星。

| 建議 | 怎麼做 |
|---|---|
| 1 不是開關的鍵補錯下一個 | 核心只替動作清單裡的開關補（`keys.js` 的 `OTHER`，`test/core/keys.test.js` 兩個方向都和清單對）；`lacks()` 也查 `next` 在不在清單的值裡 |
| 2 `why("auto")` 說能按卻沒反應 | 照按下去會做的那一種回答，都不行就說原因；清單只寫 `auto` 的，帶參數問等於問它 |
| 3 存檔格式版本 | 加到 2 |
| 4 一直按著，紀錄變長 | 每一顆只記一筆，停一秒以後再按才是另一次 |
| 5 離開座位後還留著 `helm` | 離開時清掉 |

**看到、這一筆沒改的**：設計書寫 `retreat` 是「人還在場」，現在的 `commands.js` 讓它和 `withdraw` 一樣飛出戰場，而且既有測試就是這樣寫的。要改得先單獨改測試的預期值，歸 1-7 以前的一筆小修，由主控決定。
