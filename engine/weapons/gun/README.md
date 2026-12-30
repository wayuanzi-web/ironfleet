# 機槍與機砲（`engine/weapons/gun/`）

彈從機頭或砲口出去以後怎麼飛：初速加上自己的速度、散布、重力、空氣阻力。命中由核心用線段掃，傷害走核心的傷害接口；這裡不知道射的是誰、打的是哪一方。

## 怎麼叫
```js
import { gun, lead } from './engine/weapons/gun/index.js';
const core = makeCore({ weapons: { gun }, ...別的零件 });   // 武器檔 class 是 "gun" 的都由它飛
```
| 支 | 做什麼 |
|---|---|
| `gun` | 核心要的那一種零件：`canFire`、`spawn`、`step`、`onHit` |
| `lead(at, mine, foe, speed, out)` | 提前點：現在要朝哪個方向射，才打得中等速走的目標。回飛幾秒，追不上是 −1。阻力不算 |
| `fall(s, k, world)` | 重力與阻力走一步；炸彈也用這一條 |
| `harm(w)` | 武器檔的傷害原樣交給核心 |

## 武器檔讀哪幾格
`speed`、`flight.lifeSec`（沒寫 1.7 秒）、`dispersion.deflFrac`／`rangeFrac`（左右、上下的散布，弧度，一個標準差）、`dragK`、`release.maxRangeM`、`damage`。多快射一發（`rpm`）與剩幾發由核心管。

## 叫之前要知道
- 固定在機頭的不用給 `aim`，朝機頭射。會轉的砲座給 `aim: [{ lead: true }]`（自己算提前點）或 `[{ dir }]`（直接給方向）。
- 逐座開砲的（`from.gun`：`at` 是砲口的世界座標）從砲口出去、距離從砲口量，有目標就自己算提前點，算不到就朝正前方。`errRad` 是那座砲的瞄準誤差，和武器檔的散布是兩回事，照平方和加在一起。沒有 `from.gun` 的照舊。
- `lead`、`fall` 有別的武器在用（主砲、高角砲），參數不要改。
- 目標只來自情報（`Mark`），所以提前點照情報的位置與速度算；情報往前推的部分不要再補一次。

## 五個問題
1. **聽得懂命令嗎**：不收命令，行為模組叫它射才射。
2. **有電腦駕駛嗎**：不適用；電腦與玩家射出來的同一種。
3. **有座位接口嗎**：不適用；座位的按鍵由行為模組換成 `fire`。
4. **知不知道哪一方是玩家**：不知道。
5. **敵我規則一樣嗎**：一樣。測試讓兩邊的砲座各打對方一次。

## 測試
`node --test engine/weapons/gun/test/*.test.js test/weapons/baseline.test.mjs`。後一個和經典版各跑 1,000 次比命中率、飛行時間、射程。
