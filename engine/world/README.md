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
const view = makeWorldView({ kit, setup });
scene.add(view.object);
view.frame(秒數, 主鏡頭, { env, areas: snapshot.areas }); // 每一格、畫之前
```
- `height` 是 `ArrayBuffer`；`png` 是 `ground.png` 的原檔（`ArrayBuffer` 或 `Uint8Array`），這裡自己解成每一格的號碼。只收場景工具產生的原檔，再轉檔或壓縮過的會說出來不收。手上已經有號碼的（測試、產生的場景）改給 `ground`：`Uint8Array`，第一列在最北。
- `World.ground(x, z)` 回種類的代號，就是 `terrain.json` 的 `ground[].id`；水面下一律回 `water`。
- `setup` 是組開場（`buildSetup`）換好的，**這裡不再換單位和方向**：`env.date`、`env.timeSec`（當天第幾秒）、`world.latLon`（弧度）、`world.anchors`（點是 `[東, 上, 南]`，場景的接點也在裡面）。時刻、日期、經緯度沒給或寫法不對，開場就丟例外，不猜。`terrain` 那幾個檔給原檔，裡面的［東, 北］由這裡自己讀；`anchors.json` 不用給，`setup` 裡已經有。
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
| `bytes()`、`restore()`、`dispose()` | 顯示卡記憶體估算；中斷回來不用做事；收掉 |

- 雲、雨、煙先畫進自己的畫布，再疊回去：先疊顏色，再把看不穿的地方寫進深度。所以煙後面的船畫面上也真的不見。
- 需要 WebGL2 和半精度浮點畫布。
- `land.js` 是先有得看的簡單畫法，1-6h 做好地面分圈就換掉；那時給 `land: false`。

## 看畫面、跑測試
- `node test/world/page.mjs out/world` 拍 17 張；第二個參數是名字的正規式，第三個是倍率。
- `node --test engine/world/*.test.js engine/world/draw/*.test.js`；要瀏覽器的在 `test/world/`，沒裝就跳過。
