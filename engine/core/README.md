# 戰場核心（`engine/core/`）

一場交戰從開到收：時鐘、單位名冊、陣營、命令、座位、會變的世界、條件、時間表、收場、存檔與重播；不碰畫面，在沒有瀏覽器的地方也能跑。

## 怎麼叫
```js
import { makeCore, limits } from './engine/core/index.js';
const core = makeCore({ behaviors, weapons, world, sense, engine: '0.1.0', content: '內容包的雜湊' });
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
- `keys` 填 `out.store`，剩幾發、裝填、補彈還要幾秒就由核心填。

## 開場資料裡，核心自己多認的幾格
| 格 | 意思 |
|---|---|
| `tables.mode[玩法]` | `afterWinSec`（贏了以後的補刀秒數）、`passRule`、`highlight`、`second` |
| `groups[].more.loadout`、`.ammo` | 掛哪一套；直接寫幾發的蓋過它 |
| `groups[].more.initial`、`.carried[]` | 開場狀態；前段帶來的，每個單位一筆（`applyCarry()` 寫） |

角色排在分隊後面編號，角色代號就是它的分隊名稱。

## 每一支在做什麼
| 檔 | 內容 |
|---|---|
| `index.js`、`battle.js` | 入口；一步的十二個順序 |
| `clock.js` | 真實時間 → 幾步、倍率合併、算不完怎麼辦 |
| `roster.js`、`commands.js`、`shots.js` | 名冊與陣營、命令、彈的池子與命中配對 |
| `conditions.js`、`timeline.js` | 45 種條件（還有 11 種在 `NOT_YET`，寫明等哪一件）、時間表的 14 種動作 |
| `end.js`、`route.js`、`carry.js` | 什麼時候收、怎麼判；走一條鏈（只有一段的）；帶到下一段 |
| `save.js`、`codec.js`、`replay.js` | 存檔、雜湊、照輸入紀錄重播 |
| `slots.js`、`limits.json`、`rates.json` | 名額與硬保護；上限檔；每一件事隔幾步做 |

## 還沒做、碰到會丟例外的
好幾段的鏈怎麼收尾（0-5e）、段間浮沉與往後預跑（1-7a）、航程結算（CAP-08）、搭載（1-3b）、背景單位（CAP-17）、來襲走廊（CAP-11）、無雙的分批進場（CAP-95）與當場換一架（1-9）。開場時一次列出來，不會打到一半才壞。

## 量到的
滿名額（84 個假單位）每步約 0.1 毫秒，全部開打約 0.2 到 0.3，上限 4；配置每步不到 1 KB，上限 4。雲端量的，假單位很輕，真的行為接上後要重量：`node --expose-gc --max-semi-space-size=256 engine/core/test/cost.mjs`。
