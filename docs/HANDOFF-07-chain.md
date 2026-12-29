# 交接：07 戰場核心・1-3a 補（好幾段的路線與收場）

**做完的**：好幾段的鏈、打完還有航程或選擇的鏈，核心都走得動、收得了場。中間段離開、被擊落、「看結算」，整條鏈的累計、輸贏、重來、「還贏不贏得了」，存檔與重播都接上。參考程式 `docs/plans/07-chain/` 搬進引擎並刪掉。規則沒有改，正本還是 `docs/plans/07-engine.md` 第 17 題。

**做法簿**：第 1 號，照 BP-FLOW-001。**引擎能力**：不適用（核心自己的規則，沒有用到別的 CAP）。

## 在哪裡
| 檔 | 內容 |
|---|---|
| `engine/core/chain.js` | `makeRoute(零件)`：任務、累計、下一步、輸贏、還贏不贏得了、重來 |
| `engine/core/tally.js` | 一個條件數到多少、怎麼疊、鍵怎麼寫 |
| `engine/core/across.js` | 戰鬥中，整條鏈的任務連前面的段一起看 |
| `end.js`、`battle.js`、`conditions.js` | 中間段的收場、帶過來的不重複算、結果的 `chain` 與 `tally` |
| `test/core/chain.test.js` | 點名的情形、寫壞的 24 份 |
| `test/core/chain-leave.test.js` | 任何一段、任何一刻離開，都不比留下來好 |
| `test/core/chain-walk-*.test.js` | 樣本的每一條路線走到有輸贏，三種難度各 117,532 條 |
| `test/core/chain-battle.test.js` | 真的核心連打：離開、「看結算」、保住誰、帶入、存還原、重播 |

怎麼用寫在 `engine/core/README.md`「好幾段的鏈」。

## 接口多了什麼
公開函式的名稱與簽名沒改，沒有刪格。`BattleSetup.goal` 多兩格選填，由核心的 `taskOf` 填，只有一段的不寫：
- `ahead`：這一段後面還有段、只剩航程或選擇、還是最後一步。
- `names`：條件點名、這一段卻看不到的合稱與隊有幾個。

`public.d.ts` 其他的改動都是說明，沒有改意思；「重來洗不掉」改窄成總次數（下面）。

## 自己決定的
| 決定 | 為什麼 | 怎麼退回 |
|---|---|---|
| 六支由 `makeRoute(零件)` 做出來，核心直接匯出的只走只有一段的 | 核心不引用 `engine/schema/`，換補丁、換接點是那邊的事 | 把零件改成固定引用 |
| 「重來洗不掉」只保證整條鏈的總次數 | 重來第一段，第二段就當成還沒打過，它自己的次數跟著清掉；要一段一段留，整場紀錄得多一格 | `chain.js` 的 `redo` |
| 中間段已經到了自己的收場、只在等東西落地的，之後玩家才被打沉不算 | 設計書寫「之後的事不算」；參考程式漏了這一種 | `end.js` 的 `tick` 第 5 點、`battle.js` 的 `lose()` |
| 收場那一刻，玩家自己那艘已受致命傷就算沉，照 `onPlayerLost` 走 | 別的船都這樣算；不然下一段會白換一艘新的 | `battle.js` 的 `ownWound()` |
| 離開以後，沒有命令的在原地繞；這一段還有沒做到的「到哪裡」「回來」才開過去 | 只做玩家自己那一份，不替玩家打 | `battle.js` 的 `goHome()` |
| 離開以後飛出邊界不算玩家沒了 | 是電腦在開 | `battle.js` 的 `gone()` |
| `protect` 沒寫數量＝全部；`strafe-chain` 要滿 `times`；`close` 照規則的 `hits` | 段裡本來就這樣判，參考程式把沒寫的當 1 | `tally.js` 的 `bounds()` |

## 限制
- `close`、`strafe-chain`、`streak` 要在同一段裡做滿。同一隊兩段都到同一個地方，`reach` 各算一次。
- 每段各自有任務的鏈，被擊落可能比留到最後好（0-5e 就列出來的），由 1-2 列出提醒。
- 「離開不比留下來好」是用假的戰場與假的單位驗的。真的電腦駕駛比玩家會躲的話，離開還是會划算：灰模要量「一開場就離開」的過關率。

## 請主控轉給別條線
- **08（1-2 接好幾段的開場）**：
  - `goal`、`watch`、`chainState` 直接叫 `taskOf`、`watchList`、`chainState`；`carryIn()` 的 `holds` 給 `holdsBefore(run, campaign)`。不要另寫。寫法照 `test/core/chain-fight.mjs` 的 `setupOf()`。
  - `checkRoutes`、`fitRun`、`combosOf` 的替身在 `test/core/route-kit.mjs`，做好正式的就讓測試改讀正式的。
  - `docs/plans/08-content-format.md` 有兩處、`docs/HANDOFF-08.md` 一處還寫 `docs/plans/07-chain/`，請改成上面的檔名。
- **1-9（組裝）**：`makeRoute({ resolve, goalOf, swap, kinds })` 從 `engine/schema/` 拿零件，做出來的六支就是公開的那六支。中間段離開以後給「快轉」「跳過」，沒有「現在結算」；`end-ask` 出現時 `tmp.result` 會變回按得動。
- **09**：`docs/plans/09-shell-look.md` 一處還寫 `07-chain/`。**06**：`docs/HANDOFF-06-bomber.md` 的表是當時的紀錄，不用改。
- **1-3b**：條件多了 `released.countKills`、`tonnage.countDoomed`、`inflight` 的 `from` 與 `by`。新增會跨段的條件時，要在 `tally.js` 選好是相加、看最後、取最差，還是同一段裡做滿，並用 `carried` 不重複算。

## 坑
- 走路線的三檔測試各約 40 秒，分成三檔是為了同時跑。
- `RT.taskOf` 每次都會重算；測試替身用 `WeakMap` 記著，不然慢六倍。

**做法改進**：沒有。
