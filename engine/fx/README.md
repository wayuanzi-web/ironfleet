# 爆炸與特效

收模擬的事件與快照，決定演哪一個效果、多大、多細，交給一批粒子和一批貼花畫出來，順便出聲、震動、給光。只讀模擬，不寫回；拿掉整套，模擬的結果一步都不變。

| 要做什麼 | 去哪裡 |
|---|---|
| 接進遊戲（1-9） | 下面「接上去」 |
| 讓一種兵器或武器演別的效果 | 兵器檔的 `fx` 那幾格寫編號；沒寫的照 `packs/common/fx/defaults.json` |
| 全部的爆炸一起變大變小 | `packs/common/fx/scale.json` 的 `all` |
| 改一個效果的樣子 | `packs/common/fx/編號/fx.json` 的 `parts`、`looks`，不用寫程式 |
| 改完重量用量 | `node tools/fx/cost.mjs --write` |
| 看一眼 | `node test/fx/shoot.mjs 資料夾 編號 秒數 sea|land day|night`，或 `node test/fx/demo/build.mjs` 打包展示頁 |

## 接上去
```js
import { makeFx, RECIPES } from '../fx/index.js';
const base = openBase({ …, sounds: { ...其他聲音, ...RECIPES } });
const fx = makeFx({
  scene: base.scene, table, defaults, scale,          // 三樣由 tools/fx/table.mjs 的 readFx() 讀出來一起打包
  fog: base.view.fog, shared: worldView.shared, light: worldView.light, lamps: base.lamps,
  unit: id => 兵器檔, hull: id => 船體檔, weapon: id => 武器檔,   // 查不到回 undefined，不會壞
  surface: (x, z) => 海面高, ground: (x, z) => 地面高, wind: (x, y, z, out) => 風,
  sound: base.sound, shake: (大小, 幾秒後, 幾秒) => base.camera.shake(大小, 幾秒後, 幾秒), buzz: 強弱 => 手機震動,
  calm: () => ({ flash: 設定裡「閃光少一點」 }), tier: limits.view.tiers[檔位].fx,   // 檔位是 auto 時用 unlimited
  world: () => ({ fires, slicks, wrecks }),           // 持續的火、油、船骸，見下面
  ledger: base.ledger, note: base.note,
});
// 每一格，照這個順序
const cam = base.look(f, rig);                        // 鏡頭先定，效果才知道遠近
fx.light(worldView.light); fx.onEvents(battle.drain(), snap); fx.frame({ snap, dt, alpha }, cam);
base.paint(f);
```
- **換一段、讀存檔、快轉跳過**：叫 `fx.clear()`。下一格會照現在的狀態把火、煙、油膜長回來。
- **`world`**：`Snapshot` 自己有 `world` 那一格時用快照的；還沒有以前由組裝的人用參數交進來。效果這裡不另外記一份。
- **畫質自動調整**：`fx.knob` 是一顆四小步的旋鈕，交給 `base.quality` 的那一串就會用；`fx.cost` 是現在用了多少。
- **遮蔽煙區 `areas`** 由 `engine/world/draw/` 畫，這裡不畫，免得疊兩層。
- 船的煙囪煙要改由這裡畫時，把外觀那邊的 `fleet.parts.smoke` 關掉，兩邊只留一個。
- 座位想自己點一個（預告、展示、教學）：`fx.play(編號, 位置, { dose, unit, sec })`，回傳的 `stop()` 可以提早收。

## 大小怎麼來
模擬交來炸藥、燃料、質量、深度，`director/size.js` 用立方根的算式換成火球、煙、水柱、焦痕幾公尺，倍數全部在 `scale.json`。效果檔只寫「和算式的標準大小比，大幾成」。史實無雙放大過的彈，畫面最多是那種彈原來的 2.5 倍。

## 規則
- 同一發彈炸到好幾個目標只演一次；一格最多開 64 個新的，多的併進最近的同一族，炸藥量加起來。
- 近、中、遠、輪廓四圈，越遠片數越少、每片越大。玩家親手打的一律近圈，而且有保留的名額，別人不能佔。
- 任何一秒內，整個畫面的大閃最多三次；這是安全，省畫質也不動它。「閃光少一點」降到 12%。
- 同一個事件的種子，每次演得一模一樣；用的是自己的亂數，不碰模擬的。
- 不管同時演幾個，粒子一次、貼花一次，全螢幕那一層要用才多一次。
- 聲音全部是配方，由底座的合成器當場算，沒有音檔。

## 檔案
`director/`：`gather` 事件變清單、`pick` 挑哪一個、`size` 算多大、`parts` 三十八種零件、`ration` 名額與閃光、`colors` 顏色。`draw/`：`pool` 粒子、`decals` 貼在海面地面的、`gpu` 著色器。`audio/recipes.js` 聲音。`rand.js` 自己的亂數。

加一種零件：寫進 `director/parts.js`，名字加進 `tools/check/fx/vocab.json`，兩邊不同測試會紅。加一個效果編號：手冊9 先登記，再加資料夾與名單。
