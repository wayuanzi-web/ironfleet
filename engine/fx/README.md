# 爆炸與特效

收模擬的事件與快照，決定演哪一個效果、多大、多細，交給一批粒子和一批貼花畫出來，順便出聲、震動、給光。只讀模擬，不寫回；拿掉整套，模擬的結果一步都不變。

| 要做什麼 | 去哪裡 |
|---|---|
| 接進遊戲（1-9） | 下面「接上去」 |
| 讓一種兵器或武器演別的效果 | 兵器檔的 `fx` 那幾格寫編號；沒寫的照 `packs/common/fx/defaults.json` |
| 全部的爆炸一起變大變小 | `packs/common/fx/scale.json` 的 `all` |
| 改一個效果的樣子 | `packs/common/fx/編號/fx.json` 的 `parts`、`looks`，不用寫程式 |
| 改完重量用量 | `node tools/fx/cost.mjs --write` |
| 看一眼 | `node test/fx/shoot.mjs 資料夾 編號 秒數 sea|land day|dusk|night 1|-1 倍數`（後兩格：風從哪邊吹、鏡頭拉遠幾倍），或 `node test/fx/demo/build.mjs` 打包展示頁 |

## 接上去
```js
import { makeFx, RECIPES } from '../fx/index.js';
const base = openBase({ …, sounds: { ...其他聲音, ...RECIPES } });
const fx = makeFx({
  scene: base.scene, table, defaults, scale,          // 三樣由 tools/fx/table.mjs 的 readFx() 讀出來一起打包
  fog: base.view.fog, shared: worldView.shared, gl: base.view.renderer, light: worldView.light, lamps: base.lamps,   // 有 shared 和 gl 才有互動海面
  unit: id => 兵器檔, hull: id => 船體檔, weapon: id => 武器檔,   // 查不到回 undefined，不會壞
  surface: (x, z) => 海面高, ground: (x, z) => 地面高, wind: (x, y, z, out) => 風,
  sound: base.sound, shake: (大小, 幾秒後, 幾秒) => base.camera.shake(大小, 幾秒後, 幾秒), buzz: 強弱 => 手機震動,
  calm: () => ({ flash: 設定裡「閃光少一點」, shake: 設定裡「晃動少一點」 }),   // 晃動少＝熱浪關掉
  tier: limits.view.tiers[檔位].fx,   // 檔位是 auto 時用 unlimited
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
- 不管同時演幾個，粒子、貼花、碎片、水柱、震波各一次；熱浪、全螢幕那一層要用才各多一次；互動海面畫一次，每走一步再多一次（一格通常一步）。
- 聲音全部是配方，由底座的合成器當場算，沒有音檔。

## 檔案
`director/`：`gather` 事件變清單、`pick` 挑哪一個、`size` 算多大、`parts` 零件總表（只負責收集）、`ration` 名額與閃光、`colors` 顏色。`parts/`：零件本身，一類一個檔——`fire` 閃與火、`smoke` 煙與塵、`light` 光斑與熱浪、`water` 水、`solid` 碎片與土、`kit` 共用的小函式。`draw/`：`gpu` 只把下面幾樣接在一起；`pool` 粒子的資料與排先後、`bits` 粒子畫法、`bake` 載入時算好的團塊明暗圖、`shade/hot` 煙火的著色、`shade/wet` 水與碎片的著色、`decals`＋`marks` 貼在海面地面的、`heat` 熱浪、`glass` 全螢幕那一層、`solids`＋`solidgpu` 碎片・水柱柱身・震波薄殼。`sea/`：互動海面，`steps` 排每一步推哪裡（純計算）、`index` 顯示卡上的水面。`audio/recipes.js` 聲音。`rand.js` 自己的亂數。

## 粒子怎麼畫
- 一片出生時寫一次（`birth()` 那 32 個數字，放在一張資料貼圖），之後位置、大小、濃淡、冷熱都由顯示卡照「現在第幾秒」算；每一格只送一串編號，由遠到近。所以 4,000 片也只畫一次，停住、快轉、跳格都不會走樣。
- 公式有三份要一致：`pool.js` 的 `where()` 與 `see()`、`bits.js` 的頂點著色器。改一份就三份一起改，`test/fx/batch-browser.test.mjs` 會比。
- 煙與火球是同一種片：`heat` 高的時候表面先冷成黑煙、縫裡還紅，冷掉就是煙。煙吃太陽、天光、海面反光，還有最近的四處火。
- `stick` 填 `FLOOR.soft`：靠近海面地面的地方淡掉，不會切出一條直線。`puff()` 已經幫你填好。
- 在 `onBeforeRender` 裡自己送貼圖以前，要先 `renderer.state.activeTexture(TEXTURE0)`；不切會送進別張貼圖，而且多半看不出來。

## 水怎麼畫
- **五種深度五種樣子**：`size.js` 的 `plume()` 照炸藥與深度分成 thin 很淺（一根細高的柱子）、crown 淺（往外翻的水冠）、feather 中（先鼓一個圓丘，隔一個氣泡週期才衝出一叢羽毛）、patch 深（只白一片、湧泡）、deep 很深（幾乎看不到）。後三種水面上看不到火與煙，也沒有閃光。
- **柱身**是有厚度的網格（`solids.js` 的 tower），外圍一股一股的水與柱腳水花是粒子，頂端與塌下來的霧是 `KIND.mist`。高度照 `plume().heightM`，從畫面量到的差在一成內（`test/fx/water.test.mjs`）。
- **碎片**（chip）出生時把整趟算好：拋物線、碰到地面或水面的那一刻、彈一下、停在哪。落點的水花與塵就排在那一刻。鋼的沉、木頭浮。

## 互動海面
整場只有一塊，跟著最要緊的那一下走；浪自己往外走、互相穿過，碰到邊上就吸掉。顯示卡算，固定每秒 60 步，畫面快慢都走一樣的步。只給畫面看，模擬不讀它。

```js
// 零件裡：c.sea({ … })；效果以外（沉沒的水面）：fx.water?.push({ … }, 鏡頭位置)
{ t, x, z,          // 模擬的秒數、世界座標公尺
  x2, z2,           // 有給就是一條線（船身、航跡），沒給是一點
  R, lift,          // 半徑；把水面頂多高，負的是往下吸
  foam, milk, dur,  // 白沫、水下氣泡的乳青色 0–1；分幾秒做完
  floor, seed,      // 平均水面多高（預設 0）；花樣
  hand,             // 玩家親手打的：搶得到那一塊
  join,             // 那裡已經開著才推，不為它另外開一塊
  keepSec, mark }   // 至少留幾秒；被別處搶走時改用哪一片貼花接著演
```
- 回傳有沒有收下。**沒收下的要自己用貼花代替**：太小、太遠、別的地方更要緊，或這一檔沒有互動海面。
- 沉沒這種連續的：每隔 0.1–0.3 秒推一次、`dur` 填同樣長；第一下帶 `hand` 與 `keepSec` 把那一塊佔住，後面的都帶 `join`。
- 一塊多大由第一下的 `R` 決定（一格＝`R`÷3.2，最小 0.5、最大 2.4 公尺），無上限檔 256 格，最大約 600 公尺見方；大船要第一下就給大的 `R`。
- 各檔：無上限 256 格算、256 格畫；精緻 256／122；標準 192／86；省電檔沒有，`fx.water` 是 null。倍數在 `scale.json` 的 `sea`。
- 水面的凹處只用明暗表現，不會真的比原來的海低：它是蓋在海上面的一層。

加一種零件：寫進 `parts/` 裡那一類的檔（新的一類就開新檔，在 `director/parts.js` 加一行），名字加進 `tools/check/fx/vocab.json`，兩邊不同測試會紅。加一個效果編號：手冊9 先登記，再加資料夾與名單。
