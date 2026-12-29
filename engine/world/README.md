# 世界：海、天、時刻、能見度、雲、雨、煙、地形
回答「這裡地面多高、浪多高、看不看得到、多亮、風往哪吹」，再把同一份資料畫出來。

分兩半，方向只有一個：**畫的那一半讀查詢的那一半，反過來不行。**

| 半邊 | 檔 | 規矩 |
|---|---|---|
| 查詢：給模擬 | `index.js` 與這一層的 `*.js` | 不碰畫面、時鐘、真亂數；沒有自己的狀態，所以存檔不用存它 |
| 畫：給畫面 | `draw/` | 只讀，不寫回；時間只吃交進來的秒數，倒著放也一樣 |

## 怎麼叫
```js
import { makeWorld } from './engine/world/index.js';
import { makeWorldView } from './engine/world/draw/index.js';

// 1. 一場配一份。純海面就不給 terrain
const kit = makeWorld({ terrain: { info: terrainJson, height: heightBin, png: groundPng } });
// 2. 交給核心當 parts.world；核心每一場自己叫 create({ setup, live, env, step })
const core = makeCore({ ...別的零件, world: kit });
// 3. 畫面
const view = makeWorldView({ kit, setup, rings: limits.view.sceneRings, tier: '畫質檔' });
scene.add(view.object);
view.frame(秒數, 主鏡頭, { env, areas: snapshot.areas, world: snapshot.world, worldRev: snapshot.worldRev }); // 每一格、畫之前；底座會自己帶
```
- `height` 是 `ArrayBuffer`；`png` 是 `ground.png` 的原檔（`ArrayBuffer` 或 `Uint8Array`），這裡自己解成每一格的號碼。只收場景工具產生的原檔，再轉檔或壓縮過的會說出來不收。手上已經有號碼的（測試、產生的場景）改給 `ground`：`Uint8Array`，第一列在最北。
- `World.ground(x, z)` 回種類的代號，就是 `terrain.json` 的 `ground[].id`；水面下一律回 `water`。
- `setup` 是組開場（`buildSetup`）換好的，**這裡不再換單位和方向**：`env.date`、`env.timeSec`（當天第幾秒）、`world.latLon`（弧度）、`world.anchors`（點是 `[東, 上, 南]`，場景的接點也在裡面）。時刻、日期、經緯度沒給或寫法不對，開場就丟例外，不猜。`terrain` 那幾個檔給原檔，裡面的［東, 北］由這裡自己讀；`anchors.json` 不用給，`setup` 裡已經有。
- 用底座下載場景：`openBase({ kinds: p => ({ terrain: terrainKind({ ...p, url: (id, file) => 網址 }) }) })`（`load.js`），再 `const kit = await seg.take('terrain', 代號)`。關掉那一層就釋放，兩個場景不會同時在。
- 接點：`const spot = kit.spots(setup)`，再 `spot(setup.world.anchors.名字)`。組開場換好的「上」是離地多高，這裡加上地面；`snap: 'water'` 加潮位；水面上空照水面算；走廊的點自己寫了高的照它。
- `kit.create()` 回傳公開接口的 `World` 十二支。座標：x 東、y 上、z 南；角度弧度，0 是北、順時針。
- 最小範例：`test/island.js` 的 `battle()` 與 `island()`，或 `world.test.js`。

## 查詢的規則
| 問什麼 | 怎麼算 |
|---|---|
| 浪 | 經典版的四列波，對平均水面。海況 4 就是經典版那片海；水淺於 8 公尺漸小，陸地 0 |
| 太陽月亮 | 日期、當地平均太陽時、經緯度。戰役檔寫了 `moon`，就照那個亮度，而且月亮一定在天上 |
| 亮度 | 白天 1；暗夜 0.08 ×（滿月晴空 2、火旁邊 3，取最大一個） |
| 風 | 1–5 層向量內插；`[高度, 從哪裡吹來, 風速]` |
| 雲 | 種子算出一張雲圖，隨開場時雲那個高度的風整片漂。雲量寫幾成就是幾成；`holes` 個圓洞半徑 800–1,400 公尺，在戰場中心附近 |
| 雨、煙、沙 | 從海面到 `topM` 的直圓柱，照 `blocks` 擋；邊緣 50 公尺由淡變濃；雨讓雷達剩六成 |
| 視線 | 兩端先排好再算，所以誰看誰答案都一樣。能見度以外看不到也鎖不到；雲擋肉眼與鎖定，不擋雷達；地形、建物、殘骸全擋 |
| 超出範圍 | 照最近的邊緣那一點 |

## 畫的那一半交什麼
| 名稱 | 內容 |
|---|---|
| `object` | 全部掛在這裡。`renderOrder` 是 −40 到 −19，單位用 0，才會被雲和煙擋對 |
| `light` | `{ sunDir, sunColor, sunPower, skyUp, skyDown, fog: { color, layers }, night }`，場景線性。`sunPower`、`skyUp`、`skyDown` 已除過 π |
| `light.fog` | 高度 y 的濃度＝兩層相加，每層 `density × exp(−y/topM)`；沿視線積分 |
| `shared` | 共用的著色器參數。自己寫材質、要同一份霧與雲影的，配 `draw/glsl.js` 的 `AIR`、`CLOUD` |
| `knob` | `ocean`，小 6 步：雲的解析度與海的細緻度輪流讓。看不看得穿不變 |
| `knobs` | 上面那一個，加場景的三個：`scene-near` 近圈縮回（4 小步）、`plants` 樹提早換粗（4）、`scene-mid` 近圈退成中圈（1）。給自動畫質用 |
| `ground.stat`、`things.stat` | 現在哪一種看法、每一圈幾格、三角形、繪製次數、還缺幾格；建物與樹各幾個 |
| `near()`、`shed(需要幾位元組)` | 是不是貼著地面看，而且有陸地在近圈裡；放掉離開很遠的近處細節 |
| `bytes()`、`restore()`、`dispose()` | 顯示卡記憶體估算；圖形環境中斷回來，地面整疊重算；收掉 |

- 雲、雨、煙先畫進自己的畫布，再疊回去：先疊顏色，再把看不穿的地方寫進深度。所以煙後面的船畫面上也真的不見。
- 需要 WebGL2 和半精度浮點畫布。
- 地面要別人畫就給 `land: false`。

## 地面怎麼畫
| 件 | 怎麼做 |
|---|---|
| 四圈 | 地面切成方格，每格 32×32 個小方塊；離鏡頭越遠小方塊越大，一層大一倍，1 到 512 公尺。圈界全部讀上限檔的 `view.sceneRings`（`draw/rings.js`） |
| 一圈一次 | 全部格子共用一片網格，高度和顏色放在一疊圖裡，一圈一次畫完：地面最多 4 次、碎浪 2 次、建物與樹 4 次 |
| 三種看法 | 離地 100、3,000 公尺換：貼地最細 2 公尺，飛越 8，高空 32。往回要多退一成五；圈界用 0.8 秒滑過去，不會一格跳掉 |
| 沒有縫 | 每一格往外慢慢變成粗一層的樣子，換層時剛好一樣；四邊再往下折一圈裙邊，還沒補好的時候也不露底 |
| 高度只有一份 | 每一格的高度叫的就是模擬那一支 `height`，含彈坑（`draw/tiles.js`）。畫面不寫回 |
| 彈坑 | `worldRev` 變了，只重算碰到的格子；有坑的地方貼地時用 1 公尺一格。圖的張數固定，打再多記憶體都不長 |
| 補格子 | 一格畫面最多補 4 格、約 2.5 毫秒；沒補到先用粗的頂著。載入頁叫 `frame(…, { full: true })`，看得到的一次算齊 |
| 碎浪 | 只在有水邊的格子上多畫一層，看真的水深與坡度：岸邊一道一道、沖上沙灘的一片薄水；平平的礁盤中間沒有浪 |
| 建物與樹 | 大小、位置讀場景檔，和碰撞同一份。這是還沒有專屬模型時的樣子；模型好了給 `skip: part => true`，那一種就讓別人畫 |
| 近處的細節 | 給 `details: { list, open }` 就會照「腳下 → 往前 20 秒 → 由近到遠」一塊一塊載（600 公尺一塊）；離開 1,500 公尺以外、記憶體不夠時才放（`regions.js`） |

- 最細的那一份：固定三檔只給一個。`frame(…, { finest: false })`＝給了兵器近景，場景近圈照中圈畫。誰拿由底座決定。
- 換圈界、名額：改上限檔的 `view.sceneRings`。換地面顏色：`draw/tiles.js` 的 `LOOKS`。換一疊放幾格：`draw/ground.js` 的 `POOL`。

## 看畫面、跑測試
- `node test/world/page.mjs out/world` 拍 17 張；第二個參數是名字的正規式，第三個是倍率。
- 地面：`node test/world/field.mjs out/field`，14 張，有假島也有真的場景；檢查在 `test/world/earth.test.mjs`。
- `node --test engine/world/*.test.js engine/world/draw/*.test.js`；要瀏覽器的在 `test/world/`，沒裝就跳過。
