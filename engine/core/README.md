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
- 武器的 `canFire`、`spawn`、`step` 拿到的 `to` 是 `Mark`：`{ id, type, body: { pos, vel } }`，照情報估計的，不是真的單位；玩家親手瞄的、正看得到時才是準的。會追的彈（`missile` 或有 `guidance`）飛的時候每 6 步更新：導引頭沒被擋住就看得到目標，擋住了照射的那一方的情報，都沒有就照最後的速度往前推。只有 `onHit` 的 `to` 是真的碰到的那一個。
- 讀情報的全部在 `intel.js`：最近的敵人、命令說的那一隊是哪一筆、`by-sensor` 時自己這一隊的樣子。要新加「電腦看得到什麼」，加在這裡，並加進 `engine/sense/test/peek.test.js` 的總測試。
- 警戒（`squad.alert`）由核心管：看到不明的、8 公里內有爆炸升到 `suspicious`，看到敵人、挨打升到 `alert`；120 秒沒事退一級，警戒過的最低退到 `suspicious`。
- 不能用的原因要帶數字，`keys` 填 `out.args`；`too-close`、`too-far` 沒填的，核心拿武器表的最短、最遠補上。
- 「沒了」由行為模組把 `life` 改成 `dying` 或 `gone`；分區三態、傾斜、進水、沉法也是它填在 `pose` 的 `body`。核心只比對前後、發事件、記歸屬。
- **怎麼挨打、功勞算誰的、怎麼載別的單位、換座位：一頁說明與最小例子在 [DAMAGE.md](DAMAGE.md)。**
- `keys` 填 `out.store`，剩幾發、裝填、補彈還要幾秒就由核心填。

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

## 每一支在做什麼
| 檔 | 內容 |
|---|---|
| `index.js`、`battle.js` | 入口；一步的十二個順序 |
| `clock.js` | 真實時間 → 幾步、倍率合併、算不完怎麼辦 |
| `roster.js`、`commands.js`、`shots.js` | 名冊與陣營、命令、彈的池子與命中配對 |
| `damage.js`、`credit.js`、`hold.js`、`alert.js` | 一筆傷害分到哪幾區；`by`、`credit`、`cause` 怎麼定；搭載；警戒 |
| `conditions.js`、`timeline.js` | 45 種條件（還有 11 種在 `NOT_YET`，寫明等哪一件）、時間表的 14 種動作 |
| `end.js`、`route.js`、`carry.js` | 什麼時候收、怎麼判；走一條鏈（只有一段的）；帶到下一段 |
| `save.js`、`codec.js`、`replay.js` | 存檔、雜湊、照輸入紀錄重播 |
| `slots.js`、`limits.json`、`rates.json` | 名額與硬保護；上限檔；每一件事隔幾步做 |

## 還沒做、碰到會丟例外的
好幾段的鏈怎麼收尾（0-5e）、動作帶參數（`special:stunt`、`auto:level`，等按鍵格）、段間浮沉與往後預跑（1-7a）、航程結算（CAP-08）、背景單位（CAP-17）、來襲走廊（CAP-11）、無雙的分批進場（CAP-95）與當場換一架（1-9）。開場時一次列出來，不會打到一半才壞。

## 量到的
滿名額（84 個假單位）每步約 0.1 毫秒，全部開打約 0.2 到 0.3，上限 4；配置每步不到 4 KB。雲端量的，假單位很輕，真的行為接上後要重量：`node --expose-gc --max-semi-space-size=256 engine/core/test/cost.mjs`。
