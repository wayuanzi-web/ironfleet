# 船
水面船的行為模組（1-7），和它底下的浮沉（`flood/`，1-7a）。

## 船怎麼動
```js
import { makeShip } from './engine/ship/index.js';
const core = makeCore({ behaviors: { surface: makeShip() }, … });   // 兵器表寫 move: [{ kind: 'surface', params }]
```
| 檔 | 做什麼 |
|---|---|
| `index.js` | 核心叫的那幾支；狀態是純資料，兵器表（`s.K`）不進存檔 |
| `helm.js` | 車與舵：舵要時間才打滿、慢的時候轉得慢、轉彎掉速、沒動力慢慢停、舵卡住就繞圈 |
| `course.js` | 每半秒想一次：照命令往哪、多快；看得到敵機就走之字；散開 |
| `keep.js` | 守隊形：縱隊跟前一艘的航跡，其他隊形照位置；圓陣的方位不跟著轉 |
| `avoid.js` | 快撞上就讓、看到衝著自己來的魚雷就轉成平行、前面水淺就繞 |
| `guns.js` | 每一座砲自己挑目標、自己數多久射一次 |
| `works.js` | 哪一區壞了少什麼：速度、動力、舵、射控 |

- 誰讓：同一隊的排後面的讓；其他照海上規矩（對頭都往右、追上的讓、右舷有船的讓）。不輪到自己讓的，剩 40 秒才動。
- 先轉 10–30 度，再減速，都不夠才急轉、倒車。算的時候用船真的轉得多快，不是當它一下就轉好。
- 之字全部的船看同一個時鐘換邊，所以整隊一起轉。`nerve.dodgeTorpedo: false` 的船不躲魚雷。
- 擱上去了倒車一分鐘；出不來就留在那裡，還能打。
- 只讀情報：別的船在哪、自己人在哪（`mates`）都是核心給的，不拿真的單位。

## 砲與防空
兵器表 `mounts` 寫「哪一種零件、哪一區」用什麼武器，位置與射界照船體檔的 `mounts`。同一種零件寫兩筆＝同一座砲有兩種彈，共用裝填。
- **挑誰**：先打最快到的，再打最近的、衝著自己來的；敵機、飛彈、敵船都算，不知道哪一架是玩家。
- **分火力**：一個目標最多分到正在打的砲的四分之一（目標不到四個就平分）；快撞上的飛彈放寬到一半。別的都打不到時才擠在一起。
- **準不準**：砲座的誤差 × 難度 `aimErr` × 射控（艦橋、指揮儀全壞是 1.6 倍）× 低空（武器檔 `lowAlt`）。直直飛來的飛彈比較好瞄。
- **間隔**：武器檔的射速、砲座的 `tubes`、`bundle` 算出來，再乘難度 `fireGap`。
- 那一區壓制或打壞、要電的沒電、船歪超過 25 度，就不響。

| 分區 `effects` | 打壞了 |
|---|---|
| `speed` | 乘它寫的數字，沒寫是 0.7 |
| `power` | 機艙（`engine`）壞一間剩一半（有寫 `speed` 的照它），全壞就沒動力也沒電；其他區寫 `power` 的，壞了就沒動力 |
| `rudder` | 舵卡住，正在轉的卡在那一邊的滿舵，直走的左右各半。水下在舵旁邊 10 公尺內炸開也算 |
| `firecontrol` | 打不準 |
| `guns` | 不用寫也一樣：砲座跟著自己那一區 |

## 浮沉
算一艘船中彈以後怎麼進水、傾斜、扶正、翻覆、斷裂、殉爆，直到沉或擱淺；模擬裡只有這一份。

## 怎麼叫
```js
import { makeFlood } from './engine/ship/flood/index.js';

const flood = makeFlood();                                  // 一場一份，每秒 20 小步
const s = flood.create(tables.sinks[兵器], group.more.sink); // 沉沒檔、依打法換的十二格；沒有沉沒檔就丟例外
flood.hole(s, { local: [-18, -3, 20], kind: 'underwater' }); // ［右、上（離設計水線）、後］公尺；areaM2 沒給照沉沒檔
flood.fire(s, { local: [0, 10, -20], by: 'bomb' });
flood.strike(s, { by: 'bomb', magazine: hull.mounts[砲塔].magazine });
if (flood.due(clock.step, 單位編號)) flood.step(s, flood.seabed(s, world, pos, hdg)); // 核心每 3 步輪一次，各船錯開；水深由世界給
const p = flood.pose(s, 重複用的物件);                         // heel 右舷向下為正、trim 船頭向上為正（弧度）、sink 公尺
for (const n of s.news.splice(0)) 發事件(n);                  // 讀走就清掉
```

| 函式 | 做什麼 |
|---|---|
| `create(sink, tuned, { initial, from })` | `initial`＝開場狀態（`flood`、`heelRad`、`trimRad`；也收 `…Deg`）；`from`＝上一段的 `wounds()` |
| `hole` | `kind`：`underwater`（魚雷，同一處再中會打穿內側隔壁）、`near`、`side`（照寫的高度）、`deck` |
| `fire` | 旁邊的火有多旺決定多久燒到彈藥庫，最快就是 `burnSec` 秒；`burnPumpSec` 秒內反注水減半 |
| `strike` | 打在砲塔上算一次；夠 `directHits` 次開始倒數。回傳打到哪一座彈藥庫 |
| `pose().state` | `ok` 完好、`afloat`、`dying` 沉沒中、`under` 看不見了、`aground` 擱淺（還能打）、`settled` 坐底、`capsized` 翻在淺水裡 |
| `save`、`restore(json, sink)`、`copy` | 純資料；還原要再給一次同一種船的沉沒檔 |
| `ahead`、`advance(a, 步數)`、`saveAhead`、`restoreAhead` | 複製一份往後跑 240 秒，看會不會沉、怎麼沉；分幾步跑答案都一樣 |
| `wounds`、`settle(單位 → { sink, tuned })` | 帶到下一段；`settle(…)` 做出核心 `carryIn` 要的那一支 |
| `drift(s)` | 開場的樣子靜止 60 秒漂幾度；3 度以上要在資料寫 `unstable` |

`s.news` 的種類：`cookoff-start`（`sec` 秒後爆，`why`：`direct`／`fire`）、`cookoff-cancel`、`cookoff`、`capsize`、`crack`、`break`、`submerge`、`power-off`、`bottom`。都不寫是誰打的，由叫的人補。

## 封住的空氣會漏，沉下去的一定看不見
- 斷開的殘段從斷的那一刻開始漏氣進水，先慢後快；多快看 `flood/data.js` 的 `AIR_SEC`（推估）。先沉到看不見的那一截停在原地不再算，等其他截；`pose().sink` 所以不會一直往下加。
- 整艘沒斷、翻過去還浮著的，進入沉沒中滿 `HULL_AIR_WAIT_SEC`（推估）還看得見才開始漏。碰到底的（`aground`、`settled`、`capsized`）不漏，照舊留著當障礙。
- 兩個數字戰役檔都不能改。
- 每秒 10、20、30 步都穩：步子太大時，斷口鉸鏈與海底那一段自己切細。

## 沒有專屬沉沒檔的次要船
```js
import { generic } from './engine/ship/flood/generic.js';
const sink = generic({ id: 'freighter', type: 'cargo', lengthM: 128, beamM: 17.8, draftM: 8.3, massT: 13500 }, { mainTarget: false, sinkWays: [] });
```
船種：`capital`、`carrier`、`destroyer`、`cargo`（`ammoT` 噸彈藥）、`tanker`。主要目標、有指定沉法的船會丟例外。

## 改沉沒資料以後
`npm run models -- sinkcheck 代號` 會叫 `flood/accept.mjs` 的 `run()`：固定的幾種打法各打一局，新舊並排。

## 要守的
- 畫面只讀 `pose()` 和 `news`，不寫回。`flood/record.js` 給錄沉沒演出的工具用（每秒 60 次、六個自由度），遊戲裡不叫。
- `flood/phys.js` 照經典版一行一行的排法，方便並排對；改它要先跑 `node --test test/ship/classic.test.mjs`，一個位元都不能差。
- 數字從資料來。要多一格能依打法換的，改 `flood/data.js` 的白名單，同時改格式表。

量到的耗時、和經典版不同的地方：`docs/HANDOFF-03.md`。測試在 `test/ship/`。
