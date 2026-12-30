# 爆炸與特效

收模擬的事件與快照，決定演哪一個效果、多大、多細，交給一批粒子和一批貼花畫出來，順便出聲、震動、給光。只讀模擬，不寫回；拿掉整套，模擬的結果一步都不變。

| 要做什麼 | 去哪裡 |
|---|---|
| 接進遊戲（1-9） | 下面「接上去」 |
| 讓一種兵器或武器演別的效果 | 兵器檔的 `fx` 那幾格寫編號；沒寫的照 `packs/common/fx/defaults.json` |
| 全部的爆炸一起變大變小 | `packs/common/fx/scale.json` 的 `all` |
| 改一個效果的樣子 | `packs/common/fx/編號/fx.json` 的 `parts`、`looks`，不用寫程式 |
| 改完重量用量 | `node tools/fx/cost.mjs --write` |
| 看飛機、對空、砲口、尾跡的連續圖 | `node test/fx/air.mjs 資料夾 [場面] [day\|dusk\|night] [倍數]`，場面名在檔頭 |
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
  sound: base.sound, shake: (大小, 幾秒後, 幾秒) => base.camera.shake(大小, 幾秒後, 幾秒), buzz: 毫秒 => navigator.vibrate?.(毫秒),
  calm: () => ({ flash: 設定裡「閃光少一點」, shake: 設定裡「晃動少一點」, buzz: 設定裡「手機震動」 }),   // 晃動少＝熱浪關掉
  marks: () => 這一場要不要命中提示音,                // 沒交＝要
  tier: limits.view.tiers[檔位].fx,                   // 檔位是 auto 時用 unlimited
  world: () => ({ fires, slicks, wrecks }),           // 持續的火、油、船骸，見下面
  ledger: base.ledger, note: base.note,
  sheet: async 檔名 => (await fetch(`packs/common/fx/tex/${檔名}`)).arrayBuffer(),   // 火球的圖；和 gl 兩樣都有才用，少一樣就全用團塊，不會壞
});
// 每一格，照這個順序
const cam = base.look(f, rig);                        // 鏡頭先定，效果才知道遠近
fx.light(worldView.light); fx.onEvents(battle.drain(), snap); fx.frame({ snap, dt, alpha }, cam);
base.paint(f);
```
- **載入頁**：`while (fx.warm()) await 下一格`，先把聲音一份一份算好，第一次爆炸才不會卡一下。
- **「晃動少一點」要交兩邊**：這裡關熱浪；鏡頭降到一成由底座做，`openBase({ calm })` 交的就是這一格。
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

## 聲音與震動
- **全部是配方**，由底座的合成器當場算，沒有音檔。數字（音速、多悶、幾公尺算近、震幾毫秒）在 `scale.json` 的 `hear`。
- **一個爆炸最多四層**：裂、體、屑、尾。300 公尺內四層都有；到 2 公里剩體、尾和變弱的裂；再遠主要剩尾。哪一種爆炸疊哪幾層寫在 `recipes.js` 的 `SETS`；多大聲、多悶由 `layers.js` 照距離算。
- **照音速晚到**：聲音與震動一起在 `ears.js` 排隊，走到鏡頭那一刻才交給底座，所以同一格到，鏡頭在動也對。自己坐的那一台被打中立刻晃。
- **水下**：聽水下的爆炸是「喀、咚」兩聲，隔的時間就是氣泡脹縮一次；聽水面上的只剩很悶的一聲。
- **名額**：照上限檔的 `voices`（32／24／16／8），玩家打的先拿。遠的太多、名額不夠時，能量加起來併成一聲「遠方隆隆聲」。一整串炸彈每顆都有體，尾只留一條。
- **命中提示音**：事件有 `hand` 就在收到的那一格響，不等爆炸聲；打中、打穿、打不穿、沒爆各一種，近失不響。它走音效那一軌。
- **警告響時壓低**由底座做，這裡不用管。
- 只聽聲音的試聽頁：`test/fx/demo/sound.html`。加一種聲音：配方寫進 `recipes.js`，名字加進 `SOUNDS` 與 `tools/check/fx/vocab.json`。

## 檔案
`director/`：`gather` 事件變清單、`pick` 挑哪一個、`size` 算多大、`parts` 零件總表（只負責收集）、`ration` 名額與閃光、`colors` 顏色。`parts/`：零件本身，一類一個檔——`fire` 閃與火、`smoke` 煙與塵、`light` 光斑與熱浪、`water` 水、`solid` 碎片與土、`air` 飛機解體與墜海、對空、砲口、尾跡、`hit` 彈頭爆炸與命中、`kit` 共用的小函式。`draw/`：`gpu` 只把下面幾樣接在一起；`pool` 粒子的資料與排先後、`bits` 粒子畫法、`bake` 載入時算好的團塊明暗圖、`shade/hot` 煙火的著色、`sheets` 火球貼圖序列的下載與位子、`roll`＋`shade/roll` 它的公式與著色、`shade/wet` 水與碎片的著色、`decals`＋`marks` 貼在海面地面的、`heat` 熱浪、`glass` 全螢幕那一層、`solids`＋`solidgpu` 碎片・水柱柱身・震波薄殼。`sea/`：互動海面，`steps` 排每一步推哪裡（純計算）、`index` 顯示卡上的水面。`audio/`：`recipes` 每一種聲音的配方、`layers` 這個距離聽到哪幾層、`ears` 排隊晚到、名額、合併、提示音、震動。`rand.js` 自己的亂數。

## 粒子怎麼畫
- 一片出生時寫一次（`birth()` 那 32 個數字，放在一張資料貼圖），之後位置、大小、濃淡、冷熱都由顯示卡照「現在第幾秒」算；每一格只送一串編號，由遠到近。所以 4,000 片也只畫一次，停住、快轉、跳格都不會走樣。
- 公式有三份要一致：`pool.js` 的 `where()` 與 `see()`、`bits.js` 的頂點著色器。改一份就三份一起改，`test/fx/batch-browser.test.mjs` 會比。
- 煙與火球是同一種片：`heat` 高的時候表面先冷成黑煙、縫裡還紅，冷掉就是煙。煙吃太陽、天光、海面反光，還有最近的四處火。
- `stick` 填 `FLOOR.soft`：靠近海面地面的地方淡掉，不會切出一條直線。`puff()` 已經幫你填好。
- 在 `onBeforeRender` 裡自己送貼圖以前，要先 `renderer.state.activeTexture(TEXTURE0)`；不切會送進別張貼圖，而且多半看不出來。

## 火球的貼圖序列
近圈、中圈的球形火球不是一團一團湊的，是先在電腦上把真的流體算好、從六個方向打光拍成 64 格，遊戲裡播那一段。三種：`he` 高爆（很快轉黑煙）、`fuel` 燃料（往上翻、燒得久）、`powder` 殉爆（又亮又大、往上衝）。

- **換哪一種**：效果的 `drive.by` 是 `powder` 用殉爆、燃料的用燃料、其餘高爆；要指定就在零件寫 `{ "p": "ball", "kind": "powder" }`。有方向的（`along: "dir"`，像砲口）、遠圈、圖還沒到的時候照舊用團塊。
- **零件裡自己要用**：`const r = c.roll('powder')`，拿到 null 就畫團塊；拿到就 `roll(c, 'powder', r, 秒數, 半徑, { t, x, y, z, vx, vy, vz })`（`parts/fire.js`）。一顆＝一個粒子，從最亮一路演到冷煙，`smoke` 零件會自己等它冷了才慢慢接上。
- **顏色與光**：圖裡只有「多熱、多厚、四個方向各多亮、往哪裡動」，沒有顏色；太陽、天光、旁邊的火都是當場打的，所以白天、黃昏、夜裡用同一份。
- **記憶體**：開場就把三層位子要好，之後只填內容，不會再增加。細節 2 以上用原尺寸（52 MB），1 以上用一半（13 MB），其餘四分之一（3 MB）。
- **重算**：改 `tools/fx/fireball/kinds.json` 以後 `node tools/fx/fireball/bake.mjs he --n 192 --pack packs/common/fx/tex`（四個執行緒約 4 分鐘；先用 `--n 96` 看樣子），再用 `node tools/check/licenses.js add packs/common/fx/tex/licenses.json 檔案 …` 重新登記。同一份設定算出來一個位元都不差。
- **和團塊並排看**：`node test/fx/versus.mjs 輸出.jpg blast.he,blast.fuel 0.1,0.4,1 sea|land|ship|air day|dusk|night`。

## 水怎麼畫
- **五種深度五種樣子**：`size.js` 的 `plume()` 照炸藥與深度分成 thin 很淺（一根細高的柱子）、crown 淺（往外翻的水冠）、feather 中（先鼓一個圓丘，隔一個氣泡週期才衝出一叢羽毛）、patch 深（只白一片、湧泡）、deep 很深（幾乎看不到）。後三種水面上看不到火與煙，也沒有閃光。
- **柱身**是有厚度的網格（`solids.js` 的 tower），外圍一股一股的水與柱腳水花是粒子，頂端與塌下來的霧是 `KIND.mist`。高度照 `plume().heightM`，從畫面量到的差在一成內（`test/fx/water.test.mjs`）。
- **碎片**（chip）出生時把整趟算好：拋物線、碰到地面或水面的那一刻、彈一下、停在哪。落點的水花與塵就排在那一刻。鋼的沉、木頭浮。

## 彈頭爆炸與命中
- **打穿改演艙裡面**：模擬回報 `result: 'pen'`、`medium: 'skin'`、有炸藥、打的是船或潛艦，就當成 `medium: 'inside'`（`gather.js`）。模擬自己回報 `inside` 的照它的。
- **火從哪裡出來**：`gather.js` 的 `openings(hull, at, kg)` 找打中的地方附近張開的口，最多三處（用船體檔 `points` 的 `fire_`、`smoke_`、`blast_`，彈藥庫的不算）。零件裡讀 `c.vents(t)`；另一舷在哪讀 `c.across(t)`，不是打在船上就沒有。
- **跟著船走**：打在單位上的都帶著 `local`，煙、破口、火跟著那一艘走；同一秒打在不同地方的不併成一個。
- **「沒用」的訊號**：彈開 `deflect`、打不穿 `splat`、沒爆 `carcass` 不放火也不放黑煙。玩家親手打的那一下，零件裡 `c.px` 是「畫面高的四百分之一在那裡是幾公尺」，用它當最小尺寸，遠看只加長不加粗；別人打的 `c.px` 是 0。
- **打過看得出來**：`scum` 泡沫與髒水、`breath` 水線上的破口冒汽與煙，魚雷打中後留幾十秒。
- **一條火柱不要一節一節**：同一條上的團塊高低平均分、大小不一、往尖端變小；貼圖序列的頭幾格是一團死白，接在火舌後面要用 `in` 慢慢浮出來。
- 拍圖：`node test/fx/hits.mjs 資料夾 [場面] [day|night] [拉遠幾倍] [other]`；`same-.*` 是同一顆彈的五種結果。

## 艦上的火與殉爆
- **火從哪裡冒**：船體檔 `points` 的火點；沒有就用分區中央，埋在船身裡的抬到甲板面。火勢到第 3 級以上，再加開著的破口與甲板上幾處（`gather.js` 的 `spread()`），這幾處演 `more` 那個樣子，比較省。沉到水下的不冒，熄掉那一刻冒一陣白汽。
- **前兆** `fire.precook`：倒數 `sec` 秒，煙越來越濃、由黑轉黃褐，火舌從縫裡直噴，最後一秒暗一下。收到 `cookoff-cancel` 用 6 秒退回去；收到 `source: 'cookoff'` 的爆炸立刻讓位。零件裡讀 `c.until`（預定幾秒爆）、`c.hot`（1＝照演，往 0 退）。
- **殉爆** `blast.magazine`：`parts/grand.js` 的 `column` 火柱、`stem` 柱身、`cap` 蕈狀雲頂與整根煙柱（粗細只看 `girth()`，要改粗細改這一格），都放在 `hold` 那一格名額，不會被碎片擠掉。
- **會掉的零件**：`drops` 的 `when` 到了就演一次 `debris.steel` 的 `drop`；`fallen(hull, zones)` 回傳現在已經掉了哪幾件。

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

## 飛機解體與墜海
- **散成幾塊**照兵器檔 `breakParts` 有幾樣；沒寫的，單引擎與噴射機 5 塊、多引擎螺旋槳機 7 塊（翼再分內外）。塊的外形是程式產生的（`draw/wreckshape.js`），長寬照 `hull.json` 縮放；整趟怎麼飛在出生時算好（`draw/wrecks.js`），同時最多 8 架，全部只畫一次（`draw/wreckgpu.js`）。
- **機身那一塊跟著模擬的那一架走**，模擬說沒了，墜海、墜地的效果接手。`fx.broken(單位編號)` 是真的時候，**接的人要把原來那一架的模型收起來**，不然會看到兩架。
- **墜海照入水角度**：陡是又高又窄的水柱、幾乎沒有火；中等往前倒、往前潑；淺的（往下的分量不到全速的 36%）擦著海面犁過去，兩側水幕，機體打滑散開。海面的火照角度和剩油決定多大，從一點火苗慢慢長起來。
- **沒有火的樣子不要照亮周圍**：效果檔最外層的 `lightSec` 是「照亮幾秒」，每一種樣子可以自己寫 `lightSec` 蓋過去；沒有火的寫 0（墜海就是），不然夜裡水柱會像自己發亮。
- **機身的煙三級**照那一區剩多少耐久：輕的一縷灰、重的一條粗黑、快不行的黑煙夾火星；著火的另有貼著機身拉長的火。
- **拖在後面的煙要接成一條**：用 `air.js` 的 `wisp()`。團塊起始半徑不小於兩團間距的 1.35 倍，團塊之間塞一片同色軟霧。零件標 `trail: true`，飛得快就噴得密。

加一種零件：寫進 `parts/` 裡那一類的檔（新的一類就開新檔，在 `director/parts.js` 加一行），名字加進 `tools/check/fx/vocab.json`，兩邊不同測試會紅。加一個效果編號：手冊9 先登記，再加資料夾與名單。
