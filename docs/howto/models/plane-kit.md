# 螺旋槳機樣板：加一架只填參數

給 21 用。程式在 `tools/models/patches/plane/`，一份參數（plan）就算出整架：機身、翼、舵面、引擎、螺旋槳、起落架、座艙、後座、塗裝貼圖、切塊、`LOD0`～`LOD3`。零戰五二型（`patches/a6m5/plan.mjs`）是填滿的範例，九九艦爆（`patches/d3a1/plan.mjs`）是只填必要格的範例。

## 加一架
1. 量圖，把數字寫進 `patches/某型/plan.mjs`：`export const PLAN = ready({ … })`。**先對側影與俯視，再填細部**；只對側面，機翼會差二、三十公分。
2. 寫 `patches/某型.mjs`，三行：
   ```js
   import { make } from './plane/make.mjs';
   import { PLAN } from './某型/plan.mjs';
   export default (d) => make(d, PLAN);
   ```
3. 經典版有原檔的，照 [import.md](import.md) 寫 `patch.json`。**沒有原檔的**，先做一份空白原檔：
   `node tools/models/patches/plane/seed.mjs tools/models/patches/某型/plan.mjs packs/pacific/models/air/某型/source.glb`。印出來的 `expect` 貼進 `patch.json` 的 `anchors` 步驟；`from` 寫 `{"file": "tools/models/patches/plane/seed.mjs", "commit": "自製"}`；`spec.json` 的 `origin` 寫 `own`；`source.glb` 登記在旁邊的 `licenses.json`（本專案自製）。
4. 分區、槍口、掛點、眼睛、切面寫在 `patch.json`。`cuts` 的位置要和 plan 的 `cuts` 一樣。
5. `npm run models -- build 某型`、`inspect 某型`，再開展示頁看圖。

遠距層由 `plane/far.mjs` 自動做：`gear…`、`door…`、`prop…` 開頭的關節，和 `drops` 裡有 `pick` 的零件，每一層都各自一個節點，遠看也能收、能轉、能掉（規則見 [format.md](format.md) 的 `of`）。減面丟掉的大塊（艙門蓋板）和伸在最外面的小片（浮筒尾端的水舵）會自動補回來。減面後變薄、變暗的細長零件，用 `distant` 的 `keep` 圈起來照原樣留。不用樣板的飛機也能直接叫 `distant`，F/A-18E 就是。

螺旋槳轉快了自動換成模糊的轉盤（`parts.mjs` 的 `blurDisc()`，格式見 [format.md](format.md) 的 `blur`）：槳葉是 `prop` 底下的 `propBlade_m`，轉盤是 `propDisc_m`，每一層都有，不用另外寫。顏色跟著 `prop.ink`，濃淡在 `materials.mjs` 的 `disc`（一片的）與 `blurDisc()`（疊幾片）。葉尖色帶照 `prop.tips` 自動轉成一圈（`blurTips()`）。

最遠一層的標誌、色帶、座艙罩會自動切清楚（`make.mjs` 的 `FINE`）；標誌很淡、切了反而髒的那一架，在參數寫 `far: { …, fine: null }` 關掉。

**不改 `plane/`。** 缺零件先用下面的「換掉一個零件」；兩架以上都要的，再加進樣板，並確認零戰五二型的成品沒變。改了 `plane/`，用它的飛機全部會重建。

## 參數
座標：公尺，Y 朝上，機頭朝 −Z，右翼 +X，推力線是 y＝0。表都是由小到大的 `[[位置, 值]…]`，中間用平滑曲線接。沒寫的格由 `plane/fill.mjs` 照零戰的比例補，補出來的是**推估**，5 級要自己量。

### 一定要填
| 格 | 意思 |
|---|---|
| `id`、`nose`、`tail` | 代號；機鼻（槳轂尖）與機尾的 z |
| `cuts` | 切塊：`nose`、`tail` 是 z，`wing` 是 x。加 `outer`（外翼從哪裡斷）就變七塊 |
| `top`、`bottom` | 機身側影的上緣、下緣 `[z, y]`。不含座艙罩與垂尾 |
| `half`、`wide` | 半寬 `[z, x]`；最寬的地方多高 `[z, y]` |
| `canopy` | `front` 風擋前緣、`arch` 風擋後框、`slide` 滑罩的後緣、`end` 尾端；`top`、`half`、`sill` 是頂、半寬、底框。`aft` 是後面固定的幾段 `[[前, 後]…]` |
| `cockpit` | 開口 `z0`～`z1`、開口邊緣高 `sill`、`at` 是整組座艙相對零戰搬多少 `[0, y, z]`。`sight`：`reflector` 反射式、`tube` 管式。雙座加 `rear: {z, gun: [x, y, z]}` |
| `cowl` | 引擎罩：`z0`、`z1`、進氣口半徑 `inlet`、`rows` 是 `[z, 上半徑, 下半徑]` |
| `prop` | `at`、半徑 `r`、`blades`、漆色 `ink`（正面）。有槳帽另寫 `spinner: [[z, 半徑]…]`。可以另寫 `back` 背面的漆色、`spin` 槳帽的漆色、`tips` 葉尖色帶 `[[離葉尖多遠, 到多遠, 漆色]…]`（不寫就是一道黃） |
| `stubs` | 排氣管 `[從水平往上幾弧度, 大小]`，每邊一列 |
| `wing` | `span` 半翼展、`le`、`te` 前後緣、`ail` 副翼的範圍。其他看下一張表 |
| `stab`、`fin` | 平尾、垂尾：前後緣、`hinge` 舵軸的 z、`elev` 升降舵範圍、`horn` 方向舵上段往前凸的角 `[y, z]`、`foot` 方向舵底、`top` |
| `gear`、`tailWheel` | `kind: 'in'` 往內收：`well` 收起時輪心 `[x, z]`、`lay` 收起時怎麼躺。`kind: 'fixed'` 固定：`leg {chord, thick}`、輪罩 `pant {long, half, high, fore, tail}`。`tailWheel.fixed` 不收 |
| `livery` | 塗裝，見下面 |

### 主翼
| 格 | 意思 |
|---|---|
| `le`、`te` | 兩種寫法：`[中線上的 z, 每公尺往後多少]` 是直線，翼尖用 `tipFrom`、`tipMid`、`tipPow` 收圓；`[[展向, z]…]` 是表，橢圓翼用這個 |
| `y0`、`dihedral` 或 `rise` | 高度與上反；`rise: [[展向, y]…]` 給中段平、外段翹，或倒海鷗翼 |
| `thick`、`twist`、`camber` | 厚度比 `[根, 尖]`、扭轉（度）、彎度 |
| `mount` | `low` 下單翼，機腹與翼下接成一片；`mid` 中單翼，直接插進機身 |
| `flap` | `kind: 'split'` 分裂式（上表面不動）、`'plain'` 整片往下轉；`at` 範圍、`max` 角度 |
| `fold` | 折翼：`x` 折線、`max` 角度。折線外的副翼、襟翼會跟著折；折線不能落在副翼中間。`deep` 往裡挖多深（公尺）、`hinges` 鉸鏈在弦長的幾成：寫了就看得到減重孔、鉸鏈、插銷與推桿；不寫是一片平的肋板 |
| `brake` | 減速板：`x` 範圍、`back` 離前緣多遠、`drop` 離翼下多遠、`chord` |

### 有才寫
`guns.nose`（`long` 是槍管往後多長；`cowl.grooveBack` 讓罩上的槍溝通到後緣）、`guns.wing`（可以是一串）、`scoop` 進氣口、`hook` 尾鉤、`slots` 機尾的收納槽、`tank` 副油箱、`bombArm` 炸彈擺架、`mast` 天線、`pitot`、`lights`、`engine {cyl, rows, k}`（單排汽缸數、幾排、大小；零戰是 7、2、1）。

折翼的飛機切五塊，不能再寫 `cuts.outer`：折線以外已經是單獨的關節。七塊是給多引擎機的。

### 斷面
斷開以後才看得到的切口由 `plane/breaks.mjs` 照 `cuts`、`cowl`、`engine` 自己算，不用另外填：翼根、後機身兩側、機首後面的引擎附件與引擎架、防火牆。`breaks`（翼樑 `spars`、減重孔 `holes`、管線 `pipes` 的 z）不寫就照弦長排。
- 近看用細版，遠層的塊用粗版（`sections(…, true)`）。加東西時兩版都要看圖，粗版不能超過細版的兩成（測試會擋）。
- 斷面不能伸過折線，也不能落進會掉的零件的 `pick` 方塊：整塊都在方塊裡的話，建模會停下來說「被斷開的切面切過」。水偵的浮筒方塊因此從 y −0.4 收到 −0.5，挑到的東西沒有變。
- 撕邊、燒痕、斷管在 `plane/tears.mjs`，和 F/A-18E 共用。

### 塗裝
- `top`、`bottom`、`cowl` 寫漆色名（`plane/materials.mjs` 的 `INK`），要別的顏色在 `ink` 加，例如 `ink: { blue: [53, 59, 63] }`。輪艙與輪蓋內面預設和內側同色，要別的寫 `ink.well`。**顏色只從 `packs/pacific/liveries/palette.json` 拿。**
- `edge` 上下兩色的分界 `[z, y]`；`mark.kind`：`disc` 紅圓（`rim` 白邊）、`star` 藍圓白星（`core` 中間紅心）。位置與大小寫在 `wing.mark`、`fus.mark`。
- `ribs`、`frames`、`stringers` 是接縫與鉚釘的位置，不寫就照間距排。
- 圖樣清單 `wing.upper`、`wing.lower`、`fus.left`、`fus.right`、`fus.both`、`fin.signs`…：`hatch` 檢修蓋、`cap` 油箱口蓋、`line`、`band` 色帶、`dot`、`text`、`plate`。左右的文字方向自動相反。z 可以寫 `{ te: -0.5 }`，從後緣算起。
- 貼圖怎麼分格由程式自動排（一張 4096×2048）。要固定位置才寫 `atlas`。

### 換掉一個零件
`make(d, PLAN, { cowl: 我的機首 })`：樣板做不出來的，換成那一型自己的函式，放在 `patches/某型/`。可以換 `cowl engine prop stubs trim gear rearGear bombArm canopy cockpit outside rearGun`。用 `plane/kit.mjs` 的切、封口、管、旋轉體來做，收零件叫 `A.air`、`A.pair`、`A.joint`。

## 做不到的
| 缺 | 哪些會遇到 | 怎麼辦 |
|---|---|---|
| 液冷機首 | P-40、P-51、彗星 | 換 `cowl`、`engine`；由 P-40B 那一件定樣板 |
| 往後收、轉 90 度收、收進機身的主輪 | F4F、F6F、F4U、SB2C | 換 `gear`，翼下的輪艙也要自己挖 |
| 動力砲塔、機腹艙門、三人座 | TBF、九七艦攻的第三個位子 | 還沒有；`cockpit.rear` 只有一個 |
| 富勒式、開縫襟翼 | 多數美軍艦載機 | 先用 `plain`，外形差在放下時 |
| 雙引擎、四引擎 | 一式陸攻、B-25、B-17 | 另外的樣板；七塊的切法與斷面可以共用 |

## 檢查
- `node --test tools/check/models/plane-kit.test.mjs`：九九艦爆骨架、七塊、折翼、參數寫錯的訊息。
- `node --test tools/check/models/a6m5.test.mjs`：零戰五二型。
- 改 `plane/` 以前先 `build a6m5` 留一份 `out/`，改完再建一次比對：零件、貼圖的雜湊要一樣。
