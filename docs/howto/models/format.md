# 模型資料的格式

欄位的正本是 `tools/models/lib/format.mjs`；寫錯會說是哪一格。這裡只講看欄位名看不出來的事。現成的範例：`tools/check/models/fixtures/packs/_fake/`。

## 座標
1 單位＝1 公尺，Y 朝上，船頭與機頭朝 −Z，右舷是 +X；船的水線是 Y＝0。

## 角度的單位
一條規則：**這些檔的角度都是弧度，向左（從上面看逆時針）為正；格子名字帶 `Deg` 的才是度。** 換成引擎用的方向由 `engine/schema/` 做，這裡不用換。

| 檔 | 格 | 單位 | 意思 |
|---|---|---|---|
| `params.json` | `turrets[].yaw`、`mounts[].yaw` | 弧度 | 平常朝哪裡；0＝朝船頭，向左為正 |
| `params.json` | `turrets[].arc`、`mounts[].arc` | 弧度 | 射界 `[最小, 最大]`，以 `yaw` 為 0 往兩邊算 |
| `params.json` | `joints[].min`、`max` | 弧度 | 可動零件的範圍，照自己的 `axis` 轉 |
| `params.json` | `joints[].rate` | 弧度／秒 | 轉多快 |
| `params.json`、`patch.json` 的 `joint`、`hull.json`、`meta.json` | 寫了 `slide: true` 的那一個的 `min`、`max`、`rate` | **公尺、公尺／秒** | 不是轉，是沿著 `axis` 滑（零戰座艙罩）；0＝模型裡的位置 |
| 零件 `params.json` | `shapes` 或 `recipe` | — | 網格從哪來，只寫一個：`shapes` 是方塊清單；`recipe` 是 Blender 做的，`make` 寫做法的名字，其他格是那個做法要的數字，砲管也由它做。見 [ship-script.md](ship-script.md) |
| 零件 `params.json` | `yaw.min`、`max`、`rate` | 弧度、弧度／秒 | 砲座左右轉 |
| 零件 `params.json` | `guns[].pitch.min`、`max`、`rate` | 弧度、弧度／秒 | 砲管上下，抬高為正 |
| `detail/*.json`、`variant.json` 的 `add` | `yaw` | 弧度 | 擺的方向，向左為正 |
| `patch.json` 的 `joint` | `min`、`max`、`rate` | 弧度、弧度／秒 | 同 `joints[]` |
| `zones.src.json` | `arcs.<砲座>` | 弧度 | 蓋過模型寫的射界，`[最小, 最大]` |
| `hull.json`（產生的） | `mounts[].yaw`、`mounts[].arc` | 弧度 | 同上 |
| `hull.json`（產生的） | `mounts[].elev` | 弧度 | 仰角 `[最小, 最大]`；只有沒有自己俯仰關節的小砲座才有，從零件抄 |
| `hull.json`（產生的） | `joints.*.min`、`max`、`base`、`rate` | 弧度、弧度／秒 | `base`＝平常朝哪裡 |
| `sink.src.json`、`sink.json` | `capsizeDeg` | **度** | 傾到幾度算翻 |
| `sink.src.json`、`sink.json` | `magazine.tiltDeg` | **度** | 傾到幾度彈藥庫會滑動引爆 |

`dir`、`up`、`axis` 是方向向量，沒有單位。
## 高度
高度可以寫 `"deck"` 或 `"deck+1.5"`，由船形算出那裡的甲板高。匯入的船從 `hull` 那一片量；沒有獨立船殼的（`flags.noHull`，陽炎）照原檔附加資料的甲板表 `layout.deck`。

## `params.json`
- `stations`：船形，由艦艏往艦艉。`deck`、`wl` 是**半**寬；`flat` 是平底的半寬；`n` 越大船底越方。
- `hull`：船殼的細部，樣板 `warship` 用（見下面）。
- `blocks`：上層構造的方塊、圓柱，與甲板室 `deckhouse`（`y0`、`y1`、`pts`：右舷外形 `[x, z]` 由前往後，左舷鏡射）。樣板 `warship` 會替甲板室加上舷窗、門、外伸的甲板與欄杆。`lod: 1` 只在近的那一層、`2` 到中距離都有。
- `turrets`：會各自轉的砲塔。`mounts`：同型的小砲，一份網格擺很多個。兩者的 `part` 都是零件庫的代號。
- `zones`：命中分區的形狀。`frac: true` 表示數字是占船長、船寬、甲板高的比例。
- 接點的字首：`fire_`、`smoke_`、`blast_`、`leak_`（效果點）、`muzzle_`、`station_`（掛點；來源裡這一格叫 `hardpoints`）、`eye_`、`mark_`、`kit_`、`cut_`。
- `closeCuts`：近景要分段的位置。分段是 1-11e 的工作，現在寫了只會提醒，近景仍是整艘一份。
- `cuts`：可以斷開的位置，至少三個，和 `sink.src.json` 的同一組數字。

## `params.json` 的 `hull`（樣板 `warship`）
只有 `camber`（甲板中線比舷側高多少）一定要寫；其他整格不寫就是沒有那個特徵。位置都是 z，公尺。

| 格 | 意思 |
|---|---|
| `bow` | 艏柱外飄。`zWL` 艏柱在水線的位置（不寫就由龍骨高算）；`dp` 外飄加成，往後到 `zf1` 歸零；`rt`、`re`、`ry0`、`ry` 水平圓角：從高度 `ry0` 起由 0 增到 `ry` 的半徑 `rt`；`sg`、`sl` 沿船長抹平多寬、離艏柱多遠才全開；`to` 上面這些做到哪裡為止；`stemTo` 找艏柱時最遠找到哪裡 |
| `bulb` | 球鼻。`z0`、`z1` 前後、`y` 中心高、`r` 半徑一定要寫；`nose` 前端圓頭多長；`up`、`down`、`wide` 往上、往下、左右拉幾倍；`neck` 接到艏柱的頸部 `[起, 轉折, 止, 接點高]`；`join` 從哪裡起和船殼併成一片 |
| `belt`、`bulge` | 裝甲帶的凹、防雷突出部的凸：範圍 `z0 z1 y0 y1` 與最深 `depth` |
| `foredeck` | 艏甲板的鋼板區：分界在舷側 `side`、中線 `center`，`half` 是分界線算到多寬，`to` 是最遠會切到哪裡 |
| `portholes` | 舷窗列 `[比甲板低多少, 起, 止, 間距]`。目前只有大和的腳本會畫 |
| `spacing` | 站距。`game` 平常版、`close` 近景：`bow` 由前往後 `[比這個 z 小, 幾公尺一站]`、`mid` 中間、`stern` `[比這個 z 大, 幾公尺一站]` |

艉形由最後幾個站位決定：越縮越窄是巡洋艦艉；最後一站留寬度就是平艉，會自動封口。

## `params.json` 的 `super`：上層構造（樣板 `warship`）
全部可以不寫。公尺，原點同船；左右對稱的只寫右舷。大和的 `params.json` 是完整的例子。

| 格 | 是什麼 |
|---|---|
| `plats` | 立柱撐起的平台：`y`、`pts`（右舷外形） |
| `searchlights` | 150 cm 探照燈：`x` 離中線、`z` 每一具的位置、`y` 不寫就放在第一個平台上 |
| `ladders` | 甲板室前後牆的直梯（近景）：`[第幾個甲板室（0 起）, x, 朝前 −1／朝後 1, z 微調]` |
| `directors` | 94 式高射裝置 `[x, y, z]` |
| `funnels[]` | `z` 底部中心、`y0`、`y1` 底與頂、`rake` 每高 1 公尺往後幾公尺、`w0 l0`／`w1 l1` 底部／頂部的寬與長、`flare` 基座外擴、`capSlope` 頂部前高後低、`whistleT` 汽笛在幾成高、`pipes` 蒸汽管的 x、`rearHood` 頂部後緣護罩（近景） |
| `masts[]` | `z`、`y0` 桅腳，`y1`、`zt` 桅頂；`scale` 橫桁、平台等尺寸的倍數（大和＝1）、`gaff` 斜桁 `[離頂幾公尺, 往上, 往後]`、`blackFrom` 這個高度以上塗黑、`radar13` 13 號電探、`struts`＋`strutYard`＋`strutTies` 往後張開的斜桿、`boom` 吊桿的兩端 |
| `aft` | 日本戰艦的後部艦橋：`z`、`y0`、`y1`、測距儀長 `rf`。塔身粗細固定 |
| `bridge` | 艦橋。`make` 是做法，目前只有 `jp-tower`（日本的塔型艦橋） |

`jp-tower` 必填：
- `body`：塔身由下往上 `[y, 寬, 前緣 z, 後緣 z]`；同一個高度寫兩筆＝往內縮一階。
- `walkways`：每一圈走道的高度；`bridgeY`：第一艦橋窗台高。
- `cmdY`、`cmd`：頂部防空指揮所的高度、`[前緣 z, 後緣 z, 寬]`。
- `dir`、`hood`：射擊指揮所的底座與頂罩 `[y 底, y 頂, 前緣 z, 後緣 z, 寬]`；`rf`、`rfY`、`rfZ`：測距儀長、高、z；`wing`：兩翼全寬。

`jp-tower` 選填：`bands` 窗帶 `[窗台高, 窗高]`、`glaze` 真的切開的窗（寫法在 `lib/glass.py` 開頭）、`wingY`、`yard` 信號桁長、`radar22` 22 號電探 `[高, 上下兩組差]`、`tubs` 塔側機砲台 `[高, 離塔側, 半徑, z]`、`trunks` 側面風筒、`post` 前面走道的望遠鏡與探照燈；近景另有 `ladderZ`、`doors`、`cables`、`portY`、`portZ`。

箱形艦橋、美軍艦橋還沒有做法：先用 `blocks` 疊，要做成樣板時在 `lib/templates/` 另開 `bridge_*.py`，並在 `warship.py` 的 `BRIDGE` 登記。

## `detail/3.json`、`4.json`、`5.json`
- 一個零件一筆：`id`、`part`、`at`、`yaw`、`why`、`src`、`conf`。後三格不能空白。
- **較高的層寫同代號，就是把較低層那一個換成更細的**，不會兩個疊在一起。同一層撞名會擋。
- 第 3 級的零件遠距層也看得到；第 4 級只在平常版（`LOD0`）；**第 5 級只在近景**，平常版不變。
- 等級不夠的層不會畫，會提醒。

## `variant.json`
- `add` 用 `to` 說加到哪裡：`detail`（沒寫就是它）、`mounts`、`turrets`，欄位照那一種驗，`detail` 一樣要寫 `why`、`src`、`conf`。
- 差分自己的 `detail/` 要換掉母檔的零件，得寫在比它高的層；同一層要換，用 `replace`。
- 套完五個動作的骨架會照 `params.json` 的格式再驗一次。

## `zones.src.json`
- `kind`：`turret aa magazine engine rudder bridge funnel hangar flightdeck catapult radar hull wing tail cockpit fuel track runway wall building`
- `effects`：`power rudder firecontrol flightdeck radar speed guns crew flood`，可以帶數字，例如 `{"speed": 0.5}`。
- `suppress`（吃多少傷害會暫時失效）、`repairSec`（搶修要幾秒）：不寫或 `null`＝不會暫時失效、不能搶修。`0` 是另一個意思（一碰就失效、立刻修好），別拿來當「沒有」。
- `mat`：`steel wood concrete sand coral soil mud rock grass fuel`，不寫是 `steel`。
- `armorMm`：一個數，或 `{front, side, rear, top}`。
- `whenState`：狀態不同時的弱點。`chain` 不可以指到沒有的分區，也不可以繞一圈。
- `aimCells`：落點表。每一格要在水密艙中央，離隔壁 8 公尺以上；艙短的小船把 `aimScatterM` 縮到艙長的四分之一。沒寫就用那一段最大的艙的中央。
- `manual: true`：位置是手填的。要把當時的外形指紋寫進 `manualFingerprint`；外形變了指紋就變，會被擋下來請你重看。

## `sink.src.json`
分艙、重量、彈藥庫、開口由人填，剖面、容積、甲板高度圖由工具從模型量。猜的一律列在 `estimated`。
差分船自己沒寫就用母檔的（母檔的母檔也算）。母檔底下有好幾種船、看不出該用哪一份時會停下來，請你在自己的資料夾放一份。
沒有專屬資料時用經典版的艦型檔：`fromClassic()` 轉進來、`toClassic()` 轉回去，六份試過一格不掉。

## 產生的檔
- `hull.json`、`sink.json` 的 `from` 記來源的雜湊。
- `meta.json` 的 `joints`：每個轉軸、接點的位置，可動零件與砲座另有長寬高 `size`（順著零件自己的軸量，公尺）。都從**最後出貨的平常版**讀回來量，經典版匯入的和自己做的走同一段。變更判定比的就是這些。
- `meta.json` 的 `sinkCheck.runs`：一個模型給好幾種船用時，每一筆多一格 `unit`。
- 近景 `layers.close[]`：自己做的模型由 `detail/5.json` 產生，和平常版同一副骨架，接點逐字相同（建的時候會比）。經典版用 `source-close.glb`。
- `part_*` 是小砲與細節零件的原型，擺在哪看根節點附加資料的 `mounts`、`placed`。**原型節點自己帶著縮放與位移**（網格壓縮寫進去的），畫每一座時要整個乘上：`擺放的矩陣 × 原型節點的世界矩陣`。漏掉或抵銷掉，每一座都會變成 2 公尺左右、位置也偏。結果要放在沒有縮放的節點底下：自己掛著網格的節點（`LOD1`、`LOD2` 常是這樣）也帶縮放，掛在它底下會再被乘一次。砲畫在船身裡的船（`flags.bakedMounts`）沒有原型，不用擺。照抄 `gallery/main.js` 的 `load()`。
- 產物清單 `index/<鑰匙>.json`：`layers.far`、`near`、`close[]`、`wreck` 各一個檔；`tex.half`、`tex.full` 以貼圖名字為鍵。模型檔裡只寫 `tex/<名字>.webp`，載入時照清單換成真的檔。
- 材質的 `extras.lib` 是共用材質的代號，`extras.from` 是經典版原來的材質名。
- 頂點顏色：R 接觸陰影、G 髒污、B 磨損。`flags.vertexPaint` 的例外（經典版拿它當漆色）。
- 切好的塊帶 `extras.piece: true`，平常不畫，解體時才換上去。
- `UV0` 平鋪、`UV1` 整個模型一張。
