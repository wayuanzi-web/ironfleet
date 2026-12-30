# 戰場核心（`engine/core/`）

一場交戰從開到收：時鐘、單位名冊、陣營、命令、座位、會變的世界、條件、時間表、收場、存檔與重播；不碰畫面，在沒有瀏覽器的地方也能跑。

## 怎麼叫
```js
import { makeCore, limits } from './engine/core/index.js';
const core = makeCore({ behaviors, weapons, world, sense, engine: '0.1.0', content: '內容包的雜湊', marks: false });   // 正式遊玩 marks 一律 false：不然每 600 步會頓一下
const battle = core.createBattle(setup, rules);          // setup＝BattleSetup，rules＝玩法零件
battle.sit({ unit: 2, seat: 'air', preset: 'fighter', assists: [], turnFeel: 'arcade' });
battle.advance(1 / 60);                                  // 畫面每一格；要快跑用 battle.step(600)
for (const e of battle.drain()) { /* 事件 */ }
const save = battle.save(), again = core.restoreBattle(save, rules);   // 讀不回來時給原因代號，不丟例外
```
最小的一場在 `test/fakes.js` 的 `setup()`；跑幾秒、像人一樣亂按的小工具在 `test/lab.js`。

## 要交給它的零件（型別全文在 `parts.js`）
核心不引用別的引擎模組，由組裝的人（`engine/shell/`，1-9）交進來。每一種都沒有自己的狀態：狀態是核心保管的一包純資料。

| 零件 | 是什麼 | 誰做 |
|---|---|---|
| `behaviors` | 動法 → 行為模組。`create`、`think`（情報 → 打算）、`control`（打算 → 操縱量）、`step`、`hurt`、`pose` 一定要有；`guard`、`float`（船的浮沉）、`fromActions`（玩家的動作 → 操縱量）、`keys`、`set`、`toFine`、`toCoarse`、`save`、`restore` 要用才寫 | 1-6、1-7、1-8 |
| `weapons` | 種類 → `spawn`、`step`、`onHit`；`canFire` 選填，回空字串＝能射 | 1-6 |
| `sense` | `step()` 更新一方的共同情報。沒給就誰都看不到誰 | 1-3b |
| `world` | `create()` 給世界接口十二支 | 1-6a |

- `think` 只拿到情報，沒有名冊、不知道哪一方是玩家。情報的編號不是單位編號，開火時寫 `contact`，由核心換成單位。
- 「沒了」由行為模組把 `life` 改成 `dying` 或 `gone`；分區三態、傾斜、進水、沉法也是它填在 `pose` 的 `body`。核心只比對前後、發事件、記歸屬。
- **怎麼挨打、功勞算誰的、怎麼載別的單位、換座位：一頁說明與最小例子在 [DAMAGE.md](DAMAGE.md)。**
- 船進入沉沒中那一步，在 `pose` 填一次 `body.sink`（`SinkView`：`flood`＝浮沉模組 `save()` 的複本、`depth`、`verdict`、`at`），之後不要再填、也不要改裡面。`verdict` 要和 `body.sinkClass`、`body.also` 一樣；定案還沒出來就先不交，出來那一步再交，`at` 照寫進入沉沒中的時刻。核心不看內容，`life` 是 `dying` 時原樣帶到快照的 `UnitView.sink`，存檔也帶著。沒交，沉沒的演出就不演。
- `actions` 照座位檔的寫法列，一種一筆：`zone.next`、`special:deck`、`special:stunt`、`auto:level`。快照的 `player.keys` 就是這幾筆，加收場的鍵與換目標。
- `keys(狀態, 寫法, out)` 填那一筆：`why`（沒有或輪不到是 `none`）、`at`、`pick`、`next`、`on`。填 `out.store` 的，剩幾發、裝填、補彈還要幾秒由核心填；開關只填 `on` 就好，`next` 由核心補。填漏了用 `keys.js` 的 `lacks(player.keys, 動作清單)` 查，寫進行為模組自己的測試。
- `why("動作:參數")`、`act(動作, 參數)` 先找那一種；清單只寫動作的就問那個動作；清單只有別的參數就是 `none`。只寫動作問的是第一個輪得到的。
- 開始等結果（按了離開、贏了補完戰果、打到這一段自己的收場）就換電腦開：發 `seat-out`，不開火，不能再坐回去；收場鍵還按得到：沒按過離開的先按一次是離開，再按 `tmp.result` 是現在結算。等的時候飛出戰場算離場，不算玩家沒了。
- 自動駕駛：`act("auto", "level")` 照值設定，再送一次還是開著；`off` 關掉；玩家碰操縱就關。`route`、`helm` 由核心換成電腦照分隊的命令開；其他的核心把名字交給 `fromActions` 的 `auto`，操縱由行為模組算。`guns`、`aa`、`formation` 是分工，也用 `act("auto", …)` 交給電腦。

## 開場資料裡，核心自己多認的幾格
| 格 | 意思 |
|---|---|
| `tables.mode[玩法]` | `afterWinSec`（贏了以後的補刀秒數）、`passRule`、`highlight`、`second` |
| `groups[].more.loadout`、`.ammo` | 掛哪一套；直接寫幾發的蓋過它 |
| `groups[].more.initial`、`.carried[]` | 開場狀態；前段帶來的，每個單位一筆（`applyCarry()` 寫）。`carried[].cap` 是 `worst` 裡要看兵器表才換得出來的幾格（幾成速度、舵、電、彈的幾成），核心和 `initial` 取比較糟的，合成一份交給行為模組的 `create` |
| `groups[].more.aboard` | 開場就在哪一隊船上（`enter` 寫 `event`）；時間表叫它進場＝把它放出來 |
| `tables.units[].carries`、`.layout` | 載什麼、怎麼放；從哪裡出去。見 [DAMAGE.md](DAMAGE.md) |
| `groups[].more.hdgs` | 一串位置各自的航向；沒有的照 `hdg` |
| `groups[].more.formation` | `type` 與 `spacingM`：只給一個位置時怎麼排，和 `follow` 的 `slot` 站哪裡。現在只有縱隊、橫隊，其他當橫隊（CAP-20） |
| `tables.units[].zones` | 分區清單 `[{ zone, kind, … }]`，就是 `hull.json` 的那幾格。船、潛艦、固定目標有寫 `shape` 的，命中照形狀算。核心讀 `kind`：引擎、動力、砲塔、飛行甲板失去了幾個決定算不算「清掉」、條件數哪一種部位。沒有的話只看沉沒與擊落 |
| `tables.units[].size` | 外殼的方盒 `{ lo, hi }`，單位自己的座標（右、上、後），公尺。命中、最近距離、一趟的進出都用它；沒寫當成 10 公尺見方 |
| `tables.units[].loadouts`、`.mounts[]` | 掛載 `{ stores: [{ store, count }] }`；砲座 `weapon`（沒寫看 `part`）與 `rounds`，**`null` 或沒寫是用不完**：結果的 `ammo` 不列它，帶到下一段還是用不完 |
| `tables.units[].move[0]` | 動法 `kind` 與 `params`；最高速讀 `maxSpeed`、`vMax`、`speed`，有哪個用哪個 |

角色排在分隊後面編號，角色代號就是它的分隊名稱。

**單位與方向**：收到的全部已經換好，核心不再換。角度弧度、順時針為正；位置 `[東, 上, 南]`；遮蔽區的 `drift` 是 `[東, 南]` 公尺／秒，往北漂就是第二個數為負，時間表才放的也一樣。檔案的寫法由 `engine/schema/` 組開場時換一次。只有帶入的 `worst` 例外：`carryIn()` 讀的是戰役檔原文，`heelDeg` 是度。

**命令裡要注意的**
| 格 | 意思 |
|---|---|
| `follow` 的 `slot` | 整數：帶頭那一隊的隊形裡第幾個位置，第一艘是 0。沒寫、或那個位置本來就是他們自己的，就接在最後一個後面 |
| `follow`、`escort` 指到別方 | 只用這一方情報裡的位置與走向；沒看到就去它開場的位置，跟在它後面 200 公尺 |
| `convoy` 的 `zigzag` | `{ periodSec, rad }`：每幾秒換邊、偏多少弧度；只寫 `true` 是 90 秒、30 度（預設值，4-3b 再調） |

**帶到下一段**：`carryIn()` 用到前段的「彈剩幾成」（`count.ammo`）要給 `full`，用到 `count.when` 要給 `holds`，段間進水要給 `settle`，沒給就丟例外。`worst`＝最好只到這樣：`zones`、`members`、`fires`、`heelDeg`、`ammo`、`fuel` 要 `fields` 也有帶那一格；`speedFrac`、`rudder`、`power` 隨時可以寫；`flood`、`trimDeg`、`hangar`、`parked`、`unstable` 還不能寫。

## 好幾段的鏈
```js
import { makeRoute } from './engine/core/index.js';
const route = makeRoute({ resolve, goalOf, swap, kinds });   // 四樣都是純函式或表，由組裝的人（1-9）從 engine/schema/ 拿來
route.nextStep(run, campaign);                               // nextStep、judge、settleChain、chainState、outlook、redo：和公開接口同名同簽名
```
| 零件 | 給什麼 |
|---|---|
| `resolve(run, campaign)` | 套好每一層補丁的戰役檔（兵器、無雙、變化、選過的、題目、難度、挑戰卡） |
| `goalOf(run, campaign)` | 最後一步那一段的任務，換好的：鏈有自己的用鏈的，沒有用這個角色的 |
| `swap(名字, campaign)`、`kinds` | 條件裡的 `@接點` `@規則` 換成內容；條件表（`docs/plans/08-conditions.json` 的「要守」） |

- **組開場**（`buildSetup`）：`goal` 放 `route.taskOf(run, campaign)`，`watch` 放 `route.watchList(run, campaign)`，`chainState` 放 `route.chainState(run, campaign)`，`carryIn()` 要的 `holds` 用 `route.holdsBefore(run, campaign)`。`rampage.usedSec` 用 `route.playedSec(前面的整場紀錄)`，不要自己加 `step`（要扣掉等彈落地的）。不要自己拼 `mid`、`ahead`、`names` 那幾格。只有一段的，`taskOf` 原樣給回 `goalOf`。
- **戰鬥中**：中間段沒有贏的條件，不發 `condition`；整條鏈的任務，任務條與條件事件連前面的段一起算；`endWhen`、時間表、段自己的任務只看這一段。
- **離開以後電腦怎麼開**：照這一隊的命令；沒有命令，而這一段還有沒做到的 `reach` `returned` `escape`，就往那裡開；都沒有就在原地繞。不開火、不自己離場，被打沉照樣算。
- **飛出場外是離場，不是沒了**：人和載具都還在，不扣命。鏈的後面還有步的（段、航程、選擇，像投完彈再飛一段航程回家），坐著飛出去等於按了「離開」；這一段就是最後一步的（含只有一段的），坐著飛出去照舊算玩家沒了。帶到下一段（`carryIn()`），玩家開過的、和這一段要開的那個角色照原本的傷與彈接著開；其他單位照實還是離場。真的被擊落的才照命的規則換一架新的。
- **合稱只在自己那一段有效**：整條路線問的條件用了兩段指不同隊的名字，要寫 `segment`；沒寫就丟例外，說出兩邊各是誰。只有一段寫、或各段寫得一樣的不用。合稱互相包含的，開場就丟例外。檢查工具用 `route.meanings(名字, run, campaign)` 先擋，超過一筆就是不一樣。
- **收場那一刻**：受了致命傷還沒沉的就算沉（玩家自己那艘也是，照 `onPlayerLost` 走）；帶到下一段已經是 `gone`，不會再算一次。已經到收場、只在等東西落地時才被打沉，不算玩家沒了。
- **等落地的時候全場停火**：中間段停手以後，兩邊都不再射、不再放新的進場（時間表叫的也在外面等），只讓已經射出去的落地，所以等的時候新來的打不沉要保住的。機槍與高射砲的彈不等，但還在飛的照樣算。這段時間記在 `BattleResult.waited`，不算進無雙的場長上限；時間表寫死的 `end` 也不再理會。只有一段的、最後一段的，到了 `endWhen` 或「看結算」出來以後按的，這兩條一樣（不停火）；提早按離開的不適用
- **跨段數的限制**：`close`、`strafe-chain`、`streak` 要在同一段裡做滿，不跨段湊；同一隊兩段都到同一個地方，`reach` 各算一次。

## 同時咬玩家的上限（CAP-14）
難度那一格的 `attackers`（飛機、船、火點、車各幾個）與 `arriveGapSec` 由核心擋：沒輪到的，對玩家那一個單位開火不會射出去；打別人、靠近都不受管。停火 8 秒就讓出來。步兵沒有上限。
電腦駕駛在 `think` 收到的 `skill.hold` 是 `true` 時就是還沒輪到，可以先在外圍繞；不理它也不會多打。

## 無雙（CAP-95）
- **總數開場就定**：要補進來的每一個都編進名冊、先不進場，條件數得到。`waves.js` 只決定什麼時候、從哪裡、哪幾個。第一批擺滿 `liveMax`。
- **加強只給玩家**：玩家那一架的 `create` 收到加強過的 `tables` 與 `boost`；敵人、友軍、快照、結果都看不到。連著射出去的彈多了，扣的還是原來的枚數。
  機槍與高射砲不吃 `salvo`；炸彈、飛彈不吃 `shellSpeed`。瞄準輔助放大鎖定的角度，最多 180 度。
- **換一架**：`onPlayerLost` 是 `next-unit`、`when: "now"`、`from: "@same"`。隔 `respawnSec` 秒在開場的地方重配一架，編號不變，自動坐回同一個座位。等的那幾秒 `player.unit` 是 `null`。
  追著上一架的彈和情報都丟掉；奉命打玩家的敵人不當成目標沒了。`BattleResult.units` 還是一筆，記最後那一架。
- **行為模組要配合的**：`create` 要能重叫一次；不要把「第一次進場」記在檔案層級。

## 每一支在做什麼
| 檔 | 內容 |
|---|---|
| `index.js`、`battle.js` | 入口；一步的十二個順序 |
| `clock.js` | 真實時間 → 幾步、倍率合併、算不完怎麼辦 |
| `roster.js`、`commands.js`、`shots.js` | 名冊與陣營、命令、彈的池子與命中配對 |
| `damage.js`、`credit.js`、`hold.js` | 一筆傷害分到哪幾區；`by`、`credit`、`cause` 怎麼定；搭載 |
| `conditions.js`、`timeline.js` | 45 種條件（還有 11 種在 `NOT_YET`，寫明等哪一件）、時間表的 14 種動作 |
| `end.js`、`route.js`、`carry.js` | 什麼時候收、怎麼判；走一條鏈（只有一段的）；帶到下一段 |
| `chain.js`、`tally.js`、`across.js` | 走一條鏈（幾段都行）：任務、累計、還贏不贏得了、重來、整條鏈的輸贏；一個條件數到多少、怎麼疊；戰鬥中連前面的段一起看 |
| `save.js`、`codec.js`、`replay.js` | 存檔、雜湊、照輸入紀錄重播 |
| `waves.js` | 無雙的分批進場（`BattleSetup.scale`）：打掉一批補一批、滿 40 秒照樣來、名額滿了待命、從哪邊來 |
| `boost.js` | 玩家加強：威力、爆炸範圍、彈速、裝填、一次幾枚、瞄準輔助。只改玩家手上那幾樣的複本，兵器表不動 |
| `crowd.js` | 同時咬玩家的有幾個：每一類的上限、兩群飛機隔幾秒（難度的 `attackers`、`arriveGapSec`） |
| `grid.js` | 子彈和單位配對用的分格；彈少、單位少時不用 |
| `slots.js`、`limits.json`、`rates.json` | 名額與硬保護（`grant()` 照戰役檔放寬、`trial()` 開場量每步幾毫秒、`openSlots()` 有餘裕就放大）；上限檔；每一件事隔幾步做 |

## 還沒做、碰到會丟例外的
段間浮沉與往後預跑（1-7a）、航程結算（CAP-08）、背景單位（CAP-17）、來襲走廊（CAP-11）、當場換到別的單位（`next-unit` 的 `from` 只做 `@same`）。開場時一次列出來，不會打到一半才壞。

## 量到的
滿名額（84 個假單位）每步約 0.1 毫秒，全部開打約 0.2 到 0.3，上限 4；配置每步不到 4 KB。雲端量的，假單位很輕，真的行為接上後要重量：`node --expose-gc --max-semi-space-size=256 engine/core/test/cost.mjs`。
