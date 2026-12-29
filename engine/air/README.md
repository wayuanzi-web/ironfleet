# 定翼機的行為模組（`engine/air/`）

飛行力學、玩家的手感、自動拉起、電腦平飛與轉向；一架一包純資料，不碰畫面，不知道自己是哪一型、誰在開。

## 怎麼叫
```js
import { fixedWing } from './engine/air/index.js';
const core = makeCore({ behaviors: { 'fixed-wing': fixedWing }, ...別的零件 });   // 兵器表 move[0].kind 是 "fixed-wing" 的都由它飛
```
最小的一場在 `test/air.test.js` 的 `start()`；接上按鍵與畫面的在 `test/air/stage.js`、`test/air/demo/`。

## 檔案
| 檔 | 內容 |
|---|---|
| `index.js` | 接成核心要的樣子：`create`、`think`、`control`、`fromActions`、`guard`、`step`、`pose`、`keys` |
| `body.js` | 力學：升阻力、推力、轉彎與滾轉的上限、急轉加成；`move()`＝一份操縱量 |
| `assist/hand.js` | 搖桿、體感、指向圈 → 操縱量；街機與真實兩種手感 |
| `assist/stunt.js` | 特技：滾一圈；往下推著按是翻背拉下 |
| `pullup.js` | 自動拉起：照現在的速度與坡度算來不來得及 |
| `pilot.js` | 電腦：命令 → 航向、高度、速度 → 操縱量 |

## 參數從哪來
全部在兵器表：`move[0].params`（重量、翼面積、推力、阻力、最大 G、滾轉、巡航）、`assist`（手感表）、`ai.push`（電腦用多少急轉加成，0–1，預設 0）。一定要給的是 `massKg`、`areaM2`、`thrustMilN`、`thrustMaxN`、`maxG`、`rollRate`、`cruise`；其他沒寫用 `body.js` 的 `USUAL`、`hand.js` 的預設。加一型飛機只加兵器表。

## 座位拿得到的動作
`steer`（`stick` 簡易、`direct` 直接、`tilt` 體感、`circle` 指向圈）、`power.up`／`power.down`（油門 0–1）、`power.auto`、`power.strafe`、`brake.air`、`special:stunt`、`auto:level`。特技不能做的原因：`stunt-wait`、`stunt-slow`、`stunt-low`、`stunt-fast`。
畫面用的在 `aux`：`throttle`（推到哪）、`thrust`（引擎跟到哪，含急轉自動後燃）、`g`、`mach`、`alpha`、`brake`、`gear`、`flaps`、`pullup`。

## 叫之前要知道
- **玩家坐穩一秒後，手感每 1/120 秒重算一次**（操縱量的 `again`），和力學同一個節奏；第一秒核心在漸變，照核心給的。電腦每 1/60 秒算一次操縱量，力學一步 1/60 秒。
- 急轉加成寫在操縱量的 `push`，誰填誰有，力學不看是誰開的。玩家由手感表給，電腦由 `ai.push` 給。
- `auto:level` 一直開著也不會打斷做到一半的特技；特技中再按一次改平才會停。
- 附近敵機的追蹤輔助要情報的 `iff` 是 `enemy` 才作用；沒有這一格就當沒有敵機。
- 開場掛載的重量在 `create` 算一次（彈藥表的 `massKg`）；丟掉以後不會變輕，等 `set(s, 'stores', …)` 接上。
- `hurt` 是暫時的：不分部位，挨夠了就掉下去。

## 五個問題
1. **聽得懂命令嗎**：聽得懂核心給的目標（`goto`、`hold`、`patrol`、`follow`、`intercept`、`attack`、`withdraw`…換成的點、高度、速度）；飛過去、繞圈、爬升下降。怎麼打人不在這裡。
2. **有電腦駕駛嗎**：有，`pilot.js`。接手平飛、照命令轉向、過得了山；和玩家走同一套力學與自動拉起。
3. **有座位接口嗎**：有，`fromActions`；坐進去、離開，位置、速度、姿態、油門都連續。
4. **知不知道哪一方是玩家**：不知道。模組只分「有沒有人坐著」（算得比較密），不收陣營。
5. **不知道的話，敵我規則一樣嗎**：一樣。同樣的操縱量，誰填都轉得一樣快；測試有一條比這件事。

## 測試
`node --test engine/air/test/*.test.js test/air/*.test.mjs`。`replay` 是 13 段操作重播、`golden` 是 6 個性能數字、`touch` 是真的觸控事件（要瀏覽器）。
