# 感測（`engine/sense/`）

誰看到誰，記成「這一方的共同情報」：在哪、多準、多久沒看到、認到哪一級、以為是哪一邊；敵我同一套，電腦駕駛只拿得到這一份。

## 怎麼叫
```js
import { makeSense } from '../sense/index.js';
const core = makeCore({ behaviors, weapons, world, sense: makeSense(), engine, content });
```
沒有設定要給。看到哪了記在核心保管的 `intel.tracks`，存檔、還原、重播不用另外處理。

## 兵器表要寫什麼（`unit.json`，角度由 `engine/schema/` 換成弧度、順時針為正）
```json
"sensors": [{ "kind": "eye", "rangeM": 12000, "arc": 300 }, { "kind": "radar", "rangeM": 40000, "errM": 100, "errDeg": 1, "updateSec": 2 }],
"signature": { "eye": 0.4, "radar": 0.3, "sound": 0.5, "states": { "periscope": { "eye": 0.25 }, "surfaced": { "eye": 2 }, "fast": { "sound": 3 }, "firing": { "eye": 1.5 } } }
```
- 沒寫 `sensors` 就什麼都看不到。`signature` 沒寫的都當 1。
- **姿態**：行為模組在 `pose` 填 `body.poses`（名字自己取，和 `states` 對得上就好）；`firing`（開火 3 秒內）由核心記。升起桅桿、潛望鏡填 `body.aux.top`＝最高的地方離 `pos` 幾公尺。
- **會被認錯的**寫 `mistakenFor`：認到 `suspect` 時會被當成那一種，靠近認清楚才改正。
- 水裡的魚雷、天上的飛彈：`weapon.json` 的 `fuzeSpec.signature` 有寫才看得到。

## 看不看得到
看得到的距離＝`rangeM × signature × 姿態 × 海況 × 亮度`；再乘世界的 `sight()`（能見度、雲、雨、煙、地形，兩邊同一個答案）。

| 什麼 | 怎麼算 |
|---|---|
| 亮度 | 只有肉眼；看目標那一邊多亮（`World.light`），夜視好的乘 `nightFactor`，不會比白天遠 |
| 海況 | 只有肉眼、只有露出水面不到 6 公尺的船與潛艦：× (1 − 0.12 × 海況) |
| 停電 | 雷達、聲納不能用（`power: false` 的不受影響） |
| 聲納 | 兩邊都要在水裡；自己跑到 `selfNoiseKn` 就聽不到 |
| 發現 | 每秒累積 (看得到的距離 ÷ 距離 − 1) × 2，滿 1 就發現；看不到每秒退 0.5；再加 `reactSec` × 警戒的倍率 |

每個看的人 15 步看一次，錯開做。不擲骰子；亂數只用在位置的誤差。

## 情報的一筆（`Contact`，型別在 `public.d.ts`）
| 格 | 意思 |
|---|---|
| `level` | `unknown` → `suspect`（肉眼近到六成、或兩種感測器都看到）→ `confirmed`（肉眼近到三成） |
| `type` | `unknown` 只有類別（`air`、`ship`…，雷達、聲納是空字串）；`suspect` 以上是兵器代號，可能認錯；彈是武器類別 |
| `iff` | 這一方**以為**它是哪一邊。`unknown` 一律不明；`suspect` 照種類猜：這一場用那一種的（還沒進場的也數，等於開打前的簡報）都同一邊就當它是，兩邊都有就不明；`confirmed` 才是真的。認清楚過的，忘到一半不改口，全忘了才重來 |
| `pos`、`errM` | 估計的位置與最大誤差。誤差慢慢變，不會跳；`errM` 從估計的距離算，推不回真的。**高度沒有誤差**。肉眼預設差 5%，有測距儀的給 `errM`、`errRad` |
| `vel` | 真的速度，沒有誤差 |
| `ageSec` | 多久沒再看到。照最後的速度往前推，越來越不準；過一半降一級；肉眼 10、雷達 20、聲納 60 秒後刪掉 |
| `bearingOnly` | 被動聲納只有方位；距離一律寫聽得到的一半，不是真的。是哪一艘聽到的還沒寫（5-1e） |
| `threat` | 正往我方哪一個去、幾秒到（180 秒內；彈 150 公尺、單位 500 公尺以內經過才算） |

`friendlyId: "always"`：自己人與盟友一直是 `confirmed`、`friend`。`by-sensor`：照上面的規則看，沒認清楚以前是不明；自己和自己這一隊的例外，一直認得、位置準，在電腦拿到的清單裡編號是負的。

## 正看得到、跟丟了
- **正看得到只算肉眼**（`intel.who[編號].eye`），也就是畫面上真的有模型的。雷達、聲納的光點不算：玩家親手瞄拿到的是情報的位置，已經打癱的光點照樣選得到、打得到。
- **目標沒了，要這一方看著才知道**（`unit.knownGone`）。沒看到的，命令不會說 `target-gone`，`ifTargetGone` 也不會動。整場的輸贏與收場照真的算，不看電腦怎麼想。
- **跟丟只是暫時的，命令還在**（`engine/core/commands.js` 的 `lost()`）。先後是：①手上有別的、認得出是敵人的，先打它 ②去最後看到的地方看一眼；到不了的有時限（直直開過去的兩倍時間再加 60 秒），固定的不去 ③照預設命令走，原來那一份先放在一邊（`squad.aside`）；預設是離場、撤退的不照做 ④沒有預設命令的，去看看不出是誰的光點，也沒有就留在那裡。**不管做到哪一步，再認出同一個目標就接回來打。**
- 從來沒看到過的，先往它開場的位置去，路上有別的敵人也不改道；到了沒有，再照上面的先後。
- 認出過、後來忘到只剩光點的，還記得它是什麼（`intel.who[編號].was`），不會把別的船當成目標追過去。
- 玩家選的光點過期，就當作沒選；再出現是新的光點，要重新選。

## 給寫行為模組的人
- 躲魚雷：在情報裡找 `type === 'torpedo'` 而且 `threat.target` 是自己的。
- 打誰：寫 `fire: [{ weapon, contact: c.id }]`。只有以為是敵人、`suspect` 以上的射得出去（衝過來的除外），其他核心會擋，自己先不選比較好。看不到以後的那幾秒，彈朝情報裡推估的位置去。
- 位置只有估計的；要更準就靠近，或裝更好的感測器。

## 還沒做（接口都留好了）
飛著的彈看到的第一眼就是 `confirmed`。雷達寫 `updateSec` 時，兩次更新之間目標會跑掉，`errM`、`ageSec` 還沒算進去（5-1e）。夜裡的砲口閃光歸亮度，不要寫在 `states.firing.eye`，不然會和亮度乘兩次。

太陽方向 `sunCone`、剪影、砲口閃光照亮別人、識別燈、管制回報（5-1e）；雷達的雜訊 `clutter`；幾架算一群的 `count`；假陣地；反輻射與導引頭（1-6）。

## 測試、量測
`node --test engine/sense/test/sense.test.js`；最小的一場在 `test/kit.js`。**電腦有沒有偷看**看 `test/peek.test.js`：把真實位置、身分、死活、編號換掉，電腦與武器收到的每一格（整枚彈也算）要一樣；兩種 `friendlyId`、敵我兩方、玩家親手開火、存檔還原都跑。導引頭、選目標在 `test/seeker.test.js`。**跟丟與接回**在 `test/lost.test.js`、`engine/core/test/lost.test.js`；亂數的長版是 `node engine/sense/test/lost.mjs [幾種] [從第幾號]`。滿名額、接真的世界每步多久：`node --max-semi-space-size=256 engine/sense/test/cost.mjs`。
