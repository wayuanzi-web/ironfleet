# 炸彈（`engine/weapons/bomb/`）

離開飛機時帶著飛機的速度，之後只有重力和空氣阻力；風透過阻力推它。落點圈和真的那一顆用同一條算式。

## 怎麼叫
```js
import { bomb, impact } from './engine/weapons/bomb/index.js';
const core = makeCore({ weapons: { bomb }, ...別的零件 });
const at = [0, 0, 0], sec = impact(武器檔, 飛機的 body, world, at);   // 現在投會落在哪、幾秒；太久是 −1
```
| 檔 | 內容 |
|---|---|
| `index.js` | `bomb`（核心要的那一種零件）、`impact()`（落點圈） |
| `release.js` | 投放條件：`release()` 說哪一條沒過，`blocked()` 說投不投得下去，`limits()` 給原因要印的數字 |

## 不能投的原因
武器檔的 `release` 寫什麼就擋什麼：`release-low`（太低，離地算）、`release-high`、`release-fast`、`release-angle`。`onFail` 是 `blocked`（沒寫就是）投不下去；`dud` 投得下去，但不會爆。`stuck`、`wide` 還沒做，現在當作投得下去、照常爆。

## 叫之前要知道
- `dragK` 是 0 就完全不受風，因為風只透過阻力推它。
- 投放條件用射的時候的高度、速度、俯角；高度離地算，海面以下當 0。
- 目標不用給。落點只看飛機怎麼飛。

## 五個問題
1. **聽得懂命令嗎**：不收命令，行為模組叫它投才投。
2. **有電腦駕駛嗎**：不適用；電腦要算什麼時候投，用 `impact()`。
3. **有座位接口嗎**：不適用；原因代號與數字由行為模組填進按鍵。
4. **知不知道哪一方是玩家**：不知道。
5. **敵我規則一樣嗎**：一樣。測試讓兩邊的飛機各炸對方的船一次。

## 測試
`node --test engine/weapons/bomb/test/*.test.js test/weapons/bomb.test.mjs`。後一個用另外寫的四階積分核對落點：有風、無風的落點差最多差 0.05%。
