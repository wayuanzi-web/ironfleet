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
| `sense` | `step()` 更新一方的共同情報。正式的是 [engine/sense/](../sense/README.md) 的 `makeSense()`；沒給就誰都看不到誰 | 1-3b |
| `world` | `create()` 給世界接口十二支 | 1-6a |

- `think` 只拿到情報，沒有名冊、不知道哪一方是玩家。情報的編號不是單位編號，開火時寫 `contact`，由核心換成單位。核心會擋：不是敵人的、不知道是哪一邊的、還是 `unknown` 的不射，除非衝著我方來、20 秒內就到；寫 `target`（真的單位編號）的一律不射，那一格只給玩家親手的。
- 武器的 `canFire`、`spawn`、`step` 拿到的 `to` 是 `Mark`，內容一律來自情報，不是真的單位：`id`（情報編號）、`type`、`cls`（`ship`、`air`…，看不出來是空字串）、`body.pos`、`body.vel`、`errM`、`bearingOnly`，還有 `from`＝位置怎麼來的（`sight` 肉眼正看得到、`intel` 情報、`seeker` 自己的導引頭、`guess` 往前推的）。要打哪一舷，用 `body.vel` 的方向算。看得出型號時多兩格：`size`（那個型號的外框 `{ lo, hi }`，自己的座標；看錯了就是看錯的那一種）與 `hdg`（照情報的速度推的航向）；看不出來是 null。
- 會追的彈（`missile`，或 `guidance` 不是 `none`）飛的時候每 6 步更新 `to`：導引頭在視野內（`guidance.fovRad`，沒寫 1.2 弧度）又沒被擋住就看得到；看不到照射的那一方的情報，只認射的時候那一個編號；兩邊都沒有就是**跟丟**，之後一直是 `guess`，不會重新認出原來那一個。`semi`、`wire` 只靠情報，`coord` 不更新，`acoustic` 只聽得到水裡的。
- 武器拿到的彈是 `Round`，只有怎麼飛要用的：`id weapon cls by side part store born run prev`，和可以改的 `pos vel dies seek on`。射誰、多遠、什麼角度、離誰多近留在核心。`from`（誰射的）也只有 `id unit cls side index body`。只有 `onHit` 的 `to` 是真的碰到的那一個。
- 讀情報的全部在 `intel.js`：最近的敵人、命令說的那一隊是哪一筆、`by-sensor` 時自己這一隊的樣子。要新加「電腦看得到什麼」，加在這裡，並加進 `engine/sense/test/peek.test.js` 的總測試。
- 警戒（`squad.alert`）由核心管：看到不明的、8 公里內有爆炸升到 `suspicious`，看到敵人、挨打升到 `alert`；120 秒沒事退一級，警戒過的最低退到 `suspicious`。
- **自動鎖定**：玩家親手射的也可以寫 `fire: [{ weapon, contact }]`（情報編號），情報裡沒有那一筆就不射。`keys` 填 `out.contact`，過期時核心自己說 `no-target`。寫了 `contact` 就不看玩家點選的 `target`。
- **彈數**：行為模組有寫 `stores(s, ammo)` 的，開場、開火、丟掉、補彈以後各叫一次。
- **誘餌**（干擾彈）：武器檔寫 `class: "store"`、`guidance: { type: "none", decoyClass: "flare" }`，用 `fire` 丟，同一次丟的算一組。飛彈的 `guidance.decoyClass` 相同才吃這一套。每枚飛彈對每一組只擲一次（記在 `Shot.tried`，跟著存檔）；騙走以後 `step` 拿到的 `to` 就是那一枚誘餌，燒完是 `guess`，落空原因 `decoyed`。機率＝難度的 `decoy` ×（1 − `decoyResist`），雷達型遇到正橫飛的目標再 ×2.2，最多 0.9。誘餌不打人、不算開了幾槍、燒完不發事件。
- **近炸**：武器檔寫 `fuzeSpec: { proxM, armSec }`，由核心在離外殼最近的那一刻炸，掃到誰都算，射的人自己除外；模組不用管。`damage.radiusM` 要比 `proxM` 大才傷得到。傷到人就不發 `miss`；傷到的不是原本要打的那一個，`hit` 的 `data.meant` 是原本要打的。
- 不能用的原因要帶數字，`keys` 填 `out.args`；`too-close`、`too-far` 沒填的，核心拿武器表的最短、最遠補上。
- 「沒了」由行為模組把 `life` 改成 `dying` 或 `gone`；分區三態、傾斜、進水、沉法也是它填在 `pose` 的 `body`。核心只比對前後、發事件、記歸屬。
- **怎麼挨打、功勞算誰的、怎麼載別的單位、換座位：一頁說明與最小例子在 [DAMAGE.md](DAMAGE.md)。**
- 船進入沉沒中那一步，在 `pose` 填一次 `body.sink`（`SinkView`：`flood`＝浮沉模組 `save()` 的複本、`depth`、`verdict`、`at`），之後不要再填、也不要改裡面。`verdict` 要和 `body.sinkClass`、`body.also` 一樣；定案還沒出來就先不交，出來那一步再交，`at` 照寫進入沉沒中的時刻。核心不看內容，`life` 是 `dying` 時原樣帶到快照的 `UnitView.sink`，存檔也帶著。沒交，沉沒的演出就不演。
- `actions` 照座位檔的寫法列，一種一筆：`zone.next`、`special:deck`、`special:stunt`、`auto:level`。快照的 `player.keys` 就是這幾筆，加收場的鍵與換目標。
- `keys(狀態, 寫法, out)` 填那一筆：`why`（沒有或輪不到是 `none`）、`at`、`pick`、`next`、`on`。填 `out.store` 的，剩幾發、裝填、補彈還要幾秒由核心填；開關只填 `on` 就好，`next` 由核心補。填漏了用 `keys.js` 的 `lacks(player.keys, 動作清單)` 查，寫進行為模組自己的測試。
- `why("動作:參數")`、`act(動作, 參數)` 先找那一種；清單只寫動作的就問那個動作；清單只有別的參數就是 `none`。只寫動作問的是第一個輪得到的。
- 開始等結果（按了離開、贏了補完戰果、打到這一段自己的收場）就換電腦開：發 `seat-out`，不開火，不能再坐回去；收場鍵還按得到：沒按過離開的先按一次是離開，再按 `tmp.result` 是現在結算。等的時候飛出戰場算離場，不算玩家沒了。
- 自動駕駛：`act("auto", "level")` 照值設定，再送一次還是開著；`off` 關掉；玩家碰操縱就關。`route`、`helm` 由核心換成電腦照分隊的命令開；其他的核心把名字交給 `fromActions` 的 `auto`，操縱由行為模組算。`guns`、`aa`、`formation` 是分工，也用 `act("auto", …)` 交給電腦。

## 一個單位好幾十座砲、打飛著的彈
**逐座開砲**（`guns.js`）：開火那一筆多寫 `gun: { id, at, errRad, rounds }`。`at` 是砲口在自己座標的位置（右、上、後），`errRad` 是這座砲的瞄準誤差（難度由行為模組算進去），武器的 `canFire`、`spawn` 從 `from.gun` 拿到同一份，`at` 已經換成世界座標。
- 有寫 `gun` 的，多久射一次由行為模組自己逐座數；沒寫的照舊，整個單位每種武器共用一個冷卻，`from.gun` 是 `null`。
- `rounds`＝一枚代表幾發，沒寫是 1。武器檔的傷害一律寫一發的。

| 算什麼 | 一枚代表 8 發時算幾 |
|---|---|
| 彈數（`body.ammo`、剩幾發）、命令的 `rounds`（打幾發） | 8 |
| 傷害 `power`、破口 `holeM2` | 乘 8；著火是 8 發各一次機會 |
| 命中數、射幾枚、命中率、連殺、`fire` 與 `hit` 事件 | 1 |

彈只剩 5 發時那一枚就代表 5 發。玩家親手打的一律 1，所以玩家的命中率、連殺和「發」是同一個數。

**打飛著的彈**（`parry.js`）：武器檔 `fuzeSpec.hp` 有寫的打得掉，`gun`、`flak` 打得到它。
- 要先看得到：`fuzeSpec.signature` 有寫，感測才會替它開一筆情報（`type` 是 `missile`、`torpedo`…），開火寫那一筆的 `contact`，和打單位走同一條路，敵我一樣。
- 直接打中：子彈離它 1.5 公尺以內，扣 `power`。在空中炸開（`radiusM` 大於 0）：半徑內照距離遞減扣。不擲骰子。
- 打掉了：發 `intercepted`（誰打的），再發那一枚自己的 `miss`，`why` 是 `intercepted`。它不傷人、不波及。子彈打中飛彈不發 `hit`，不算命中數。
- 同一步先後照時刻：先撞到船就算打中。

**情報的位置是第幾步的**：`Contact.step`。看得到的每 15 步才更新，交給武器前照 `vel` 推到現在，最多推 2 秒；情報本身不改。

**自己這一隊在哪**：`think` 的分隊多一格 `mates`，還能動的每一個 `{ index, pos, hdg, speed, half }`（`half`＝半長），只有同一分隊的。`create` 多給 `id`（自己的單位編號），用來對 `threat.target`。

## 開場資料裡，核心自己多認的幾格
| 格 | 意思 |
|---|---|
| `tables.mode[玩法]` | `afterWinSec`（贏了以後的補刀秒數）、`passRule`、`highlight`、`second` |
| `groups[].more.loadout`、`.ammo` | 掛哪一套；直接寫幾發的蓋過它 |
| `groups[].more.initial`、`.carried[]` | 開場狀態；前段帶來的，每個單位一筆（`applyCarry()` 寫）。`carried[].cap` 是 `worst` 裡要看兵器表才換得出來的幾格（幾成速度、舵、電、彈的幾成），核心和 `initial` 取比較糟的，合成一份交給行為模組的 `create` |
| `groups[].more.aboard` | 開場就在哪一隊船上（`enter` 寫 `event`）；時間表叫它進場＝把它放出來 |
| `tables.units[].carries`、`.layout` | 載什麼、怎麼放；從哪裡出去。見 [DAMAGE.md](DAMAGE.md) |
| `groups[].more.hdgs` | 一串位置各自的航向；沒有的照 `hdg` |
| `groups[].more.formation` | `type` 與 `spacingM`：只給一個位置時怎麼排，和 `follow` 的 `slot` 站哪裡。七種都有，算法只有 `roster.js` 的 `station(隊形, 第幾個, 共幾個)`；圓陣給的位置是圓心、`spacingM` 是半徑，其他的是第 0 個的位置 |
| `tables.units[].zones` | 分區清單 `[{ zone, kind, … }]`，就是 `hull.json` 的那幾格。船、潛艦、固定目標有寫 `shape` 的，命中照形狀算。核心讀 `kind`：引擎、動力、砲塔、飛行甲板失去了幾個決定算不算「清掉」、條件數哪一種部位。沒有的話只看沉沒與擊落 |
| `tables.units[].size` | 外殼的方盒 `{ lo, hi }`，單位自己的座標（右、上、後），公尺。命中、最近距離、一趟的進出都用它；沒寫當成 10 公尺見方 |
| `tables.units[].loadouts`、`.mounts[]` | 掛載 `{ stores: [{ store, count }] }`；砲座 `weapon`（沒寫看 `part`）與 `rounds`，**`null` 或沒寫是用不完**：結果的 `ammo` 不列它，帶到下一段還是用不完 |
| `tables.units[].move[0]` | 動法 `kind` 與 `params`；最高速讀 `maxSpeed`、`vMax`、`speed`，有哪個用哪個 |

角色排在分隊後面編號，角色代號就是它的分隊名稱。

**單位與方向**：收到的全部已經換好，核心不再換。角度弧度、順時針為正；位置 `[東, 上, 南]`；遮蔽區的 `drift` 是 `[東, 南]` 公尺／秒，往北漂就是第二個數為負，時間表才放的也一樣。檔案的寫法由 `engine/schema/` 組開場時換一次。只有帶入的 `worst` 例外：`carryIn()` 讀的是戰役檔原文，`heelDeg` 是度。

**命令裡要注意的**
| 格 | 意思 |
|---|---|
| `follow` 的 `slot` | 整數：帶頭那一隊的隊形裡第幾個位置，第一艘是 0。沒寫的接在最後一個後面，好幾隊都沒寫就照分隊先後一隊接一隊往後排；寫了他們自己的位置，也算接在後面。自己排圓陣的不用寫：目的地是被跟的那些的正中間 |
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

## 每一支在做什麼
| 檔 | 內容 |
|---|---|
| `index.js`、`battle.js` | 入口；一步的十二個順序 |
| `clock.js` | 真實時間 → 幾步、倍率合併、算不完怎麼辦 |
| `roster.js`、`commands.js`、`shots.js` | 名冊與陣營、命令、彈的池子與命中配對 |
| `guns.js`、`parry.js` | 逐座開砲、一枚代表幾發、自己這一隊在哪；打飛著的彈 |
| `damage.js`、`credit.js`、`hold.js`、`alert.js` | 一筆傷害分到哪幾區；`by`、`credit`、`cause` 怎麼定；搭載；警戒 |
| `conditions.js`、`timeline.js` | 45 種條件（還有 11 種在 `NOT_YET`，寫明等哪一件）、時間表的 14 種動作 |
| `end.js`、`route.js`、`carry.js` | 什麼時候收、怎麼判；走一條鏈（只有一段的）；帶到下一段 |
| `chain.js`、`tally.js`、`across.js` | 走一條鏈（幾段都行）：任務、累計、還贏不贏得了、重來、整條鏈的輸贏；一個條件數到多少、怎麼疊；戰鬥中連前面的段一起看 |
| `save.js`、`codec.js`、`replay.js` | 存檔、雜湊、照輸入紀錄重播 |
| `slots.js`、`limits.json`、`rates.json` | 名額與硬保護；上限檔；每一件事隔幾步做 |

## 還沒做、碰到會丟例外的
段間浮沉與往後預跑（1-7a）、航程結算（CAP-08）、背景單位（CAP-17）、來襲走廊（CAP-11）、無雙的分批進場（CAP-95）與當場換一架（1-9）。開場時一次列出來，不會打到一半才壞。

## 量到的
滿名額（84 個假單位）每步約 0.1 毫秒，全部開打約 0.2 到 0.3，上限 4；配置每步不到 4 KB。雲端量的，假單位很輕，真的行為接上後要重量：`node --expose-gc --max-semi-space-size=256 engine/core/test/cost.mjs`。
防空全開打（12 艘各 40 座砲、每座每秒 0.55 枚，16 枚飛彈一直在天上，天上約一千枚彈）：每步平均約 0.85 毫秒、最慢的百分之一 1.65，其中打飛彈的那一塊約 0.2（雲端量的）；`node engine/core/test/parry-cost.mjs`。
