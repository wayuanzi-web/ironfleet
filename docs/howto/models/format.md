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
- `dims`：`length` 一定要寫；`deckLib`、`deckColor` 是甲板的材質與底色（見 `materials.md`）。
- `dims.bottom`：船底漆，不寫就整個船殼一色。`{"color": "jp-hull-red", "to": 0.4}` 是高度 0.4 公尺以下塗船底紅（`to` 不寫＝水線 0）；要一條水線帶再加 `"line": {"color": "漆色代號", "to": 1.0}`，畫在船底漆上面到 1.0 公尺。顏色一律寫漆色表的代號，改了漆色表會自動重建。
  - 上半截照舊是船殼材質的灰。水面下的舵、支架也跟著上漆；裸金屬（螺旋槳、軸）不動。
  - 不會多一種材質，也不會多畫一次：三種顏色併成一張小色票，最遠層照樣一次畫完。
- `blocks`：上層構造的形狀清單，寫法見下一節。零件的 `shapes`、轉軸與分塊的 `shapes` 也是這幾種。
- `turrets`：會各自轉的砲塔。`mounts`：同型的小砲，一份網格擺很多個。兩者的 `part` 都是零件庫的代號。
- `zones`：命中分區的形狀。`frac: true` 表示數字是占船長、船寬、甲板高的比例。
- 接點的字首：`fire_`、`smoke_`、`blast_`、`leak_`（效果點）、`muzzle_`、`station_`（掛點；來源裡這一格叫 `hardpoints`）、`eye_`、`mark_`、`kit_`、`cut_`。
- `closeCuts`：近景切在哪，船的前後位置（公尺，由船頭往船尾）。戰艦、航母三段寫兩個數字，巡洋艦兩段寫一個，不寫就是整艘一份。匯入的船寫在 `patch.json`，做出來一樣，寫法看 [import.md](import.md)「近景分段」。
- `cuts`：可以斷開的位置，至少三個，和 `sink.src.json` 的同一組數字。

## 形狀清單（`blocks`、`shapes`）
每一筆有 `id`、`shape`、`mat`（材質名稱）、`lib`（共用材質）。`lod: 1` 只在近的那一層、`2` 到中距離都有。外形點都是 `[x, z]`，順時針或逆時針都可以。

| `shape` | 是什麼 | 要寫 | 可以加 |
|---|---|---|---|
| `box` | 方塊 | `at` 底面中心、`size` `[寬, 高, 長]` | `taper` 頂面縮幾成；`yaw`、`pitch`、`roll` 擺斜，弧度，繞 `at` 轉：向左、前端往上、右舷往上為正 |
| `cylinder` | 圓柱、圓錐 | `from`、`to`、`r` | `r1` 另一端的半徑、`seg` 幾邊 |
| `prism` | 任意外形往上拉（可以凹進去） | `pts` 至少三點、`y0`、`y1` | `round` 把角倒圓（公尺）、`seg` 每個角幾段；`shift` 頂面平移 `[x, z]`；`top` 頂面用另一個外形（點數相同，倒圓半徑可另寫 `topRound`）；`tops` 每一點各自的頂高，做斜頂 |
| `wall` | 沿折線立一道板 | `pts` 至少兩點、`t` 板厚、`y0`、`y1` | `closed` 圍成一圈；`round`、`seg`、`shift`、`tops` 同上 |
| `loft` | 沿長度變斷面：機翼、尾翼、浮筒、機身 | `rings` 由頭到尾一圈一圈的斷面，每一圈至少三個點 `[x, y, z]`。每圈點數一樣、同一個方向繞、從同一個位置起頭 | `mirror: true` 左右各一份；頭尾的那一圈可以只寫一點，收成尖的 |
| `deckhouse` | 甲板室 | `y0`、`y1`、`pts` 右舷外形，由前往後，左舷鏡射 | 樣板 `warship` 會加上舷窗、門、外伸的甲板與欄杆 |

例子：
```json
{"id": "funnel", "shape": "prism", "mat": "paint", "lib": "steel-hull", "y0": 7.85, "y1": 17.2, "pts": [[-1.75, -3.75], [1.75, -3.75], [1.75, 5.7], [-1.75, 5.7]], "round": 1.75, "seg": 10, "shift": [0, 1.7]}
{"id": "bridge-shield", "shape": "wall", "mat": "paint", "lib": "steel-hull", "y0": 17, "y1": 18.1, "t": 0.08, "pts": [[3.15, -18.7], [3.15, -27.45], [-3.15, -27.45], [-3.15, -18.7]], "round": 3.15, "seg": 12}
{"id": "breakwater", "shape": "box", "mat": "paint", "lib": "steel-hull", "at": [2.4, 6.1, -58], "size": [5.2, 0.9, 0.08], "yaw": 0.5, "pitch": 0.3}
```
第一個是長圓、往後斜的煙囪，第二個是圓頭的圍板，第三個是往後倒的防波板。

機翼不要拿 `prism` 一塊一塊拼：柱的底是平的，翼下緣會出現階梯。用 `loft`，一個翼站位一圈，上面、下面都照翼剖面：
```json
{"id": "wing", "shape": "loft", "mat": "paint", "lib": "paint-jp-air-green", "mirror": true, "rings": [
  [[0.3, 0, -1], [0.3, 0.12, -0.4], [0.3, 0.02, 1], [0.3, -0.08, -0.4]],
  [[5, 0.4, -0.6], [5, 0.46, -0.3], [5, 0.41, 0.5], [5, 0.36, -0.3]]
] }
```
夾角小於 40 度的相鄰面會算成圓滑的，前緣、後緣自然是硬邊。

## `params.json` 的 `hull`（樣板 `warship`）
只有 `camber`（甲板中線比舷側高多少）一定要寫；其他整格不寫就是沒有那個特徵。位置都是 z，公尺。

| 格 | 意思 |
|---|---|
| `bow` | 艏柱外飄。`zWL` 艏柱在水線的位置（不寫就由龍骨高算）；`dp` 外飄加成，往後到 `zf1` 歸零；`rt`、`re`、`ry0`、`ry` 水平圓角：從高度 `ry0` 起由 0 增到 `ry` 的半徑 `rt`；`sg`、`sl` 沿船長抹平多寬、離艏柱多遠才全開；`to` 上面這些做到哪裡為止；`stemTo` 找艏柱時最遠找到哪裡 |
| `bulb` | 球鼻。`z0`、`z1` 前後、`y` 中心高、`r` 半徑一定要寫；`nose` 前端圓頭多長；`up`、`down`、`wide` 往上、往下、左右拉幾倍；`neck` 接到艏柱的頸部 `[起, 轉折, 止, 接點高]`；`join` 從哪裡起和船殼併成一片 |
| `belt`、`bulge` | 裝甲帶的凹、防雷突出部的凸：範圍 `z0 z1 y0 y1` 與最深 `depth` |
| `foredeck` | 艏甲板的鋼板區：分界在舷側 `side`、中線 `center`，`half` 是分界線算到多寬，`to` 是最遠會切到哪裡 |
| `portholes` | 舷窗列 `[離舷側甲板多高（往下是負的）, 起, 止, 間距]`，左右對稱、跟著舷弧走，固定空掉約一成二。做在 `fine` 那一片：平常版是一片玻璃，近景有外框與眉板；遠距層不畫 |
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
| `masts[]` | `z`、`y0` 桅腳，`y1`、`zt` 桅頂；`scale` 橫桁、平台等尺寸的倍數（大和＝1）、`gaff` 斜桁 `[離頂幾公尺, 往上, 往後]`、`blackFrom` 這個高度以上塗黑、`radar13` 13 號電探：`true` 左右各一組，或寫一串離中線的距離（只要一組在正後方寫 `[0]`）、`r` 主柱底部半徑（不寫 0.55，頂桅與斜腳照比例）、`legZ` 兩支斜腳的腳在桅腳前面（負）或後面（正）幾公尺（不寫在前面）、`legX`、`legY` 腳離中線多遠、多高、`struts`＋`strutYard`＋`strutTies` 往後張開的斜桿、`boom` 吊桿的兩端 |
| `aft` | 日本戰艦的後部艦橋：`z`、`y0`、`y1`、測距儀長 `rf`。塔身粗細固定 |
| `bridge` | 艦橋。`make` 是做法，目前只有 `jp-tower`（日本的塔型艦橋） |

`jp-tower` 必填：
- `body`：塔身由下往上 `[y, 寬, 前緣 z, 後緣 z]`；同一個高度寫兩筆＝往內縮一階。
- `walkways`：每一圈走道的高度；`bridgeY`：第一艦橋窗台高。
- `cmdY`、`cmd`：頂部防空指揮所的高度、`[前緣 z, 後緣 z, 寬]`。
- `dir`、`hood`：射擊指揮所的底座與頂罩 `[y 底, y 頂, 前緣 z, 後緣 z, 寬]`；`rf`、`rfY`、`rfZ`：測距儀長、高、z；`wing`：兩翼全寬。

`jp-tower` 選填：`bands` 窗帶 `[窗台高, 窗高]`、`glaze` 真的切開的窗（寫法在 `lib/glass.py` 開頭）、`wingY`、`yard` 信號桁長、`radar22` 22 號電探 `[高, 上下兩組差]`、`tubs` 塔側機砲台 `[高, 離塔側, 半徑, z]`、`trunks` 側面風筒、`post` 前面走道的望遠鏡與探照燈；近景另有 `ladderZ`、`doors`、`cables`、`portY`、`portZ`。

箱形艦橋、美軍艦橋還沒有做法：先用 `blocks` 疊，要做成樣板時在 `lib/templates/` 另開 `bridge_*.py`，並在 `warship.py` 的 `BRIDGE` 登記。

## `params.json` 的 `bow`、`fittings`：艦首與甲板小零件（樣板 `warship`）

都是選填，不寫就沒有。單位是公尺，z 往艦艉為正；高度一律跟著甲板算，參數裡的 `dy`＝比甲板高多少。左右對稱的只寫右舷（`hatches`、`coils`、`skylights` 例外，照寫的位置放，不會自動對稱）。照抄 `packs/pacific/models/sea/yamato-1945/ship.json` 最快。

`bow` 是整組艦首：舷牆、錨鏈孔、錨、錨鏈、絞盤、旗桿、紋章。

| 格 | 意思 |
|---|---|
| `scale` | 整組大小，大和＝1。錨、鏈、絞盤的大小照這個縮；位置照樣寫實際的公尺。巡洋艦約 0.7（推估，照錨重或照片對） |
| `bulwark` | 舷牆：`h0`、`h1` 前後高，`xEnd` 到半寬多少為止，`chock…` 導纜口 |
| `hawse`、`bolster` | 錨鏈孔：`z`、`dy` 舷側開口，`deckZ`、`deckX` 甲板開口；`bolster` 是孔外的墊 |
| `anchor` | `out` 錨露出多少；`fluke` 是錨爪角度，單位**度** |
| `chain`、`stopperZ`、`gypsy`、`navel` | 錨鏈走的點 `[z, x]`、制鏈器、鏈輪 `[z, x, 半徑]`、鏈下艙的孔 `[z, x]` |
| `capstan`、`jack`、`bitts` | 絞盤 `[z, x]`、艦首旗桿、艦首繫纜樁 `[z, x, 種類]` |
| `crest`、`stemHole`、`bead`、`lash`、`cover`、`skylights`、`coils` | 紋章、艦首孔、舷邊壓條、固定索、蓋子、天窗、纜繩捲；沒有就不寫 |

`fittings` 是甲板上的小東西：`bitts` 繫纜樁、`chocks` 導纜器、`gangways` 舷梯都只寫 z；`vents` 通風筒 `[x, z]`；`hatches` 艙口 `[x, z, 寬, 長]`；`clutter` 雜件 `[pipe｜reel｜box, z]`；`rafts` 浮器 `[x, y, z, 疊幾層]`；`gunDirectors` `[x, y, z]`；`ladders` `[[下端], [上端]]`。`bittsClose`、`ventsClose` 只在 5 級近景出現。欄杆寫 `railTo`（到哪個 z 為止），沒寫 `railFrom` 就從艦首舷牆後面開始。

`wires` 是天線與揚索：`{ "from", "to", "sag" 下垂, "both" 左右各一條 }`。端點寫 `[x, y, z]`，或接到有名字的地方 `["mast0.top", dx, dy, dz]`：`jack` 艦首旗桿頂；`mast0.top`、`.yard`、`.gaff`、`.peak` 是第 0 根桅的上桁、信號桁、斜桁端、桅頂。折線寫在模型 `LOD0` 的 extras `wires`，由引擎畫成細線；近景另有實體。

還沒有的：會飄的旗（管線還不能放貼圖）；螺旋槳與舵（3-2p）。

## `detail/3.json`、`4.json`、`5.json`
- 一個零件一筆：`id`、`part`、`at`、`yaw`、`why`、`src`、`conf`。後三格不能空白。
- **較高的層寫同代號，就是把較低層那一個換成更細的**，不會兩個疊在一起。同一層撞名會擋。
- 第 3 級的零件遠距層也看得到；第 4 級只在平常版（`LOD0`）；**第 5 級只在近景**，平常版不變。
- 等級不夠的層不會畫，會提醒。

## 破口樣板 `breaches` 與會掉的零件 `drops`
船、飛機、車、岸砲都用同一種寫法。**自己做的寫在 `params.json`；匯入的寫在 `patch.json` 的 `anchors` 那一步**（差分寫在 `steps` 的 `anchors`），和 `zones`、`points` 並排。都是選填；沒寫，產生的檔就沒有這兩格。代號只用小寫英文、數字、底線。
```json
"breaches": {
  "mid_r": {"zone": "mid", "at": [20, 1, 0], "size": [9, 6], "look": "tear", "deepM": 3},
  "deck_aft": {"zone": "stern", "at": [5, "deck", 95], "size": [4, 4], "look": "peel", "when": 0.35}
},
"drops": {
  "mainmast": {"zone": "bridge", "pick": [{"x": [-3, 3], "y": [18, 45], "z": [26, 38]}], "pivot": [0, 18.4, 28], "fall": [1, 0, 0]},
  "canopy": {"zone": "cockpit", "nodes": ["canopy"]},
  "aa1": {"zone": "mid", "mounts": ["aa1"], "when": 0.7}
}
```
**破口**：那一區壞到一定程度時，在這個位置貼上破口。模型不用真的挖洞。

| 格 | 意思 | 沒寫 |
|---|---|---|
| `zone` | 哪一個命中分區 | 必填 |
| `at` | 大概的位置。工具自動貼到最近的外表面：船 2 公尺內、建物 1 公尺內、飛機和車 0.5 公尺內，更遠會停，並說最近的表面在哪 | 必填 |
| `size` | `[寬, 高]`，公尺 | 必填 |
| `dir` | 朝外的方向。薄的地方（機翼、舵、桅）要寫，不然分不出上面還是下面 | 從表面量 |
| `look` | `hole` 打穿的圓洞、`tear` 撕開的大口（魚雷、誘爆）、`peel` 往外翻開（甲板下面炸開）、`bullets` 一片彈孔 | `hole` |
| `when` | 那一區壞到幾成出現，0–1。三級受損是 0.35、0.7、1 | `0.7` |
| `deepM` | 真的看得進去，裡面有多深（公尺）。5 級至少三處 | 只有貼圖 |

**會掉的零件**：那一區壞到 `when` 時，從模型上拿下來、往下掉。要掉的是哪些東西，用下面四種寫，可以混著寫：

| 格 | 什麼時候用 |
|---|---|
| `nodes` | 本來就是自己一個節點的：砲塔 `T1`、方向舵 `rudL`、座艙罩 `canopy`、起落架、艙門。連底下的一起掉 |
| `mounts` | 小砲：擺放表的代號（`aa1`、`ha3`） |
| `pick` | 和別的東西併在一起的（桅、天線、測距儀、探照燈）：用方塊圈，**整塊都在方塊裡才算**，寫幾個方塊都可以。工具搬到自己的節點 `drop_<代號>`，三角形一個不多一個不少（說的是平常版與近景；遠距層是重做的，可能差一兩個）；近景用同一組方塊再做一次，對的是 `closeSteps` 做完以後的近景。有哪些塊用 `look <檔> --lumps <節點>` 看。只想從某個節點挑，加 `on: ["super"]` |
| `items` | 零件庫的零件：`detail/3.json`～`5.json` 的代號，匯入的也能用。桅上的雷達、探照燈要和桅寫在同一件（`pick` 圈桅、`items` 寫雷達），不然桅掉了、雷達留在半空。第 5 級的只在近景，要和 `pick`、或第 3、4 級的 `items` 寫成同一件。零件的等級比 `spec.json` 的 `level` 高，會停下來說 |

| 格 | 意思 | 沒寫 |
|---|---|---|
| `zone` | 哪一個分區壞了會掉 | 必填 |
| `when` | 壞到幾成掉，0–1 | `1` |
| `pivot`、`fall` | 先繞 `pivot` 往 `fall` 倒，再掉（桅杆）。兩個要一起寫 | 直接掉 |
| `floats` | 掉到水裡會浮 | 沉下去 |
| `kg` | 重量，有出處才寫 | 效果照大小算 |

會停下來的：沒有這一區；破口離分區前後太遠（寫錯區）、有一大半懸在外面；一塊都沒挑到；兩件挑到同一塊；寫了主體（`hull`、`super`、`airframe`…）；砲畫在船身裡拿不下來；被飛機斷開的切面切過；近景少了同一件。模型檢查另外看：**掉了以後，架在它上面的東西會不會懸空**。會的話，一起圈進去，或寫成同一區、不比它晚掉的另一件。
- 每多一件 `pick`、`items`，平常版多一個節點、多畫一到三次，只列出不擋。遠距層併成一片，掉了也看不出來。
- 切走零件以後外形指紋會變。有手填分區的，照提示把新指紋抄進 `manualFingerprint`。
- 差分要拿掉母檔的：`variant.json` 的 `remove` 寫 `"breach:mid_r"`、`"drop:mainmast"`。
- 用 `include` 借別艘船身的（瑞鶴借翔鶴）：借到的是**還沒拆**的船身，母檔寫了 `drops` 也不影響；要掉的自己寫一份，方塊照抄就圈得到同一塊。
- 進主線以後是接點：少一件、換區、換節點、位置大小差太多算約定變更；加一件、只改 `when`、`look`、`deepM`、`fall`、`floats`、`kg` 算小改。
- **沉沒資料不受影響**：`sink.json` 的船形、甲板高度圖和 `hull.json` 的 `outline`，都照零件還沒掉的樣子量，加了 `drops` 一個字都不會變。寫進 `items` 的細節零件平常在擺放表裡、本來就不算，搬出來以後也不算；整體大小與塗裝座標也一樣不變。

**產生的 `hull.json`**（引擎讀這裡，不讀模型裡的附加資料）
- `breaches.<代號>`：`zone`、`at`（表面上的點）、`dir`（朝外）、`size`、`look`、`when`，有的話加 `deepM`、`joint`（貼在會轉的東西上，跟著它轉；`at`、`dir` 是沒轉時的全船座標）、`drop`（貼在會掉的零件上，那一件掉了，破口也要一起收掉；工具量的，不用寫）。
- `drops.<代號>`：`zone`、`nodes`（要藏起來、另外拿去掉的節點，平常版和近景同名）、`mounts`（擺放表裡要拿掉的）、`at` 中心、`lo`、`hi` 外框、`when`，有的話加 `pivot`、`fall`、`floats`、`kg`。
- 只給畫面用。模擬不看；掉了幾件不影響勝負，也不用存檔，照分區壞到幾成就算得回來。

## `variant.json`
- `add` 用 `to` 說加到哪裡：`detail`（沒寫就是它）、`mounts`、`turrets`，欄位照那一種驗，`detail` 一樣要寫 `why`、`src`、`conf`。
- 差分自己的 `detail/` 要換掉母檔的零件，得寫在比它高的層；同一層要換，用 `replace`。
- 套完五個動作的骨架會照 `params.json` 的格式再驗一次。
- 母檔是從經典版匯入的：沒有骨架，不能寫 `params`，多了 `steps`、`closeSteps`。寫法在 [import.md](import.md) 的「匯入的船當母檔」。

## `zones.src.json`
- `kind`：`turret aa magazine engine rudder bridge funnel hangar flightdeck catapult radar hull wing tail cockpit fuel track runway wall building`
- `effects`：`power rudder firecontrol flightdeck radar speed guns crew flood`，可以帶數字，例如 `{"speed": 0.5}`。
- `suppress`（吃多少傷害會暫時失效）、`repairSec`（搶修要幾秒）：不寫或 `null`＝不會暫時失效、不能搶修。`0` 是另一個意思（一碰就失效、立刻修好），別拿來當「沒有」。
- `mat`：`steel wood concrete sand coral soil mud rock grass fuel`，不寫是 `steel`。
- `armorMm`：一個數，或 `{front, side, rear, top}`。
- `whenState`：狀態不同時的弱點。`chain` 不可以指到沒有的分區，也不可以繞一圈。
- `aimCells`：落點表。每一格要在水密艙中央，離隔壁 8 公尺以上；艙短的小船把 `aimScatterM` 縮到艙長的四分之一。沒寫就用那一段最大的艙的中央。
- `look`：這一型的材質微調，選填，照抄進 `hull.json`。只給畫面用，不影響沉沒資料，也不會讓沉沒驗收過期；改了算小改。見下一節。
- `manual: true`：位置是手填的。要把當時的外形指紋寫進 `manualFingerprint`；外形變了指紋就變，會被擋下來請你重看。

### 材質微調（`look`）
欄位和引擎 [`engine/base/look/body.js`](../../../engine/base/look/body.js) 的 `LookNotes` 一樣，全部可以不寫。公尺，船頭是 −z、水線是 0。

| 格 | 意思 | 沒寫 |
|---|---|---|
| `grime` | 鏽與髒污，0–1.5。貼圖已經畫好髒污的寫 0 | 1 |
| `seams` | 焊縫，0 以上。貼圖已經畫好的寫 0 | 1 |
| `deck` | 甲板鋪什麼：`wood`、`steel`、`linoleum`、`own`（貼圖已經畫好） | `own` |
| `deckTint` | 甲板再乘什麼顏色，`[紅, 綠, 藍]` | 不乘 |
| `windows` | 一段一段的艦橋窗 `[低, 高, 前, 後]`，**最多 4 段** | 沒有 |
| `windowPitch` | `[一格窗多寬, 窗框半寬]` | `[0.9, 0.07]` |
| `ports` | 一排一排的舷窗，**最多 3 排**：`z` `[前, 後]`、`y` 高度、`every` 隔多遠、`r` 半徑、`at` 把整排前後挪多少、`open` 寫 `true` 是有玻璃的，沒寫是封死的 | 沒有 |
| `steelEnds` | 鋪油氈的甲板，比「前」更前、比「後」更後的露出鋼板：`[前, 後]` | 整條都鋪 |
| `joint` | 船殼上那一條明顯的直接縫在哪個 z | 沒有 |
| `cable` | 舷側的電纜在甲板邊往下多少 | 沒有 |
| `soot` | 煙囪燻黑：`top` 燻得最黑的高度、`half` 離中線多寬以內、`z` `[前, 後]` | 沒有 |

段數、排數是畫面一次畫得下的上限，多寫的會不見，所以檢查會擋。

## `sink.src.json`
分艙、重量、彈藥庫、開口由人填，剖面、容積、甲板高度圖由工具從模型量。猜的一律列在 `estimated`。新加的沉沒情境（`cases`）若是推定的，推定寫在那個情境自己的說明裡，不寫進 `estimated`：`estimated` 有變算約定變更。
差分船自己沒寫就用母檔的（母檔的母檔也算）。母檔底下有好幾種船、看不出該用哪一份時會停下來，請你在自己的資料夾放一份。
沒有專屬資料時用經典版的艦型檔：`fromClassic()` 轉進來、`toClassic()` 轉回去，六份試過一格不掉。

## `clips.json`
有骨架的模型（人形）才有，由產生程式寫，不手改。公尺、**角度是度**（全部的模型檔裡只有它是度，照經典版的寫法）。
- `bones`：`id`、`parent`（第幾根，根是 -1，父骨要排在前面）、`rest`（靜止位置，整個人的座標，不是相對父骨）。
- `parts`：部位的 `id` 與 `color`（線性）。順序就是頂點屬性 `_PART` 的數字。
- `clips`：每個動作一串等間隔的格，`o` 是骨盆位移，`b` 是各骨的轉角 `[x, y, z]`，沒寫的骨不轉。第一格和最後一格之後相接，時間寫 0–1；一輪幾秒由用的人決定。
- 模型的頂點要帶 `_BONE`（兩根骨）、`_WEIGHT`（第二根的比重）、`_PART`。
- 怎麼擺：`tools/models/lib/rig.mjs` 的 `pose(clips, 動作, 時間)` 給出每根骨的蒙皮矩陣。順序是**先乘節點的世界矩陣得到公尺，再乘蒙皮矩陣**。
- 擋的情況：網格用到沒有的骨或部位、動作轉了沒有的骨、名字重複、網格有骨架卻沒有這個檔（反過來也擋）。
- `meta.json` 的 `rig` 是約定：骨、部位、動作**少一個或換順序都算約定變更**，加新的動作不算。
- 出貨時是產物清單的 `clips`，一個 json。

## 產生的檔
- `hull.json`、`sink.json` 的 `from` 記來源的雜湊。
- `meta.json` 的 `joints`：每個轉軸、接點的位置，可動零件與砲座另有長寬高 `size`（順著零件自己的軸量，公尺）。都從**最後出貨的平常版**讀回來量，經典版匯入的和自己做的走同一段。變更判定比的就是這些。
- `meta.json` 的 `sinkCheck.runs`：一個模型給好幾種船用時，每一筆多一格 `unit`。
- 近景 `layers.close[]`：自己做的模型由 `detail/5.json` 產生，和平常版同一副骨架，接點逐字相同（建的時候會比）。經典版用 `source-close.glb`。
- 近景一段一筆，由船頭往船尾：`{ file, bytes, tris, z0, z1 }`。沒分段是一筆，`z0`、`z1` 是 `null`。檔裡是 `CLOSE` → `SEG_A`（第一段）、`SEG_B`… → 零件；砲塔、接點的上一層當成 `CLOSE`。擺放表（`mounts`、`placed`、`wires`）與小砲原型每一段只帶自己的。
- 平常版的附加資料 `seg`（只有分段的船有）：不會動的網格，每一片寫 `[0, 第一段結尾, 第二段結尾, …]`，單位是索引。引擎載了某一段近景，就不畫平常版的那一段範圍；小砲看位置的 z 落在哪一段（`z0` ≤ z ＜ `z1`）；砲塔、倒塌分塊、會掉的零件看載進來的那一段有沒有同名的節點，有就藏平常版的。近景每一段的切口比 `z0`、`z1` 各多出 2 公分，蓋住接縫。照抄 `tools/models/lib/gallery/segments.js`。
- 沉沒時材質合併版 `layers.sinking[]`：登記 5 級的軍艦自動產生，不用寫什麼。一筆對一層：`{ of: "near"｜"close", file, bytes, tris, draws }`，`close` 是整艘一份、不分段。外觀、節點、接點、附加資料和那一層相同，只是網格換了掛法：
  - `hull` 船殼（剖面要用，自己一片）、`fine` 其他不會動的（每種材質一片）、`moving` 會動的與會倒、會掉的（砲塔、砲管、舵、`chunk_…`、`drop_…`，每種材質一片）。旗與會變形的砲衣照舊自己一片，小砲照擺放表擺。
  - `moving` 是蒙皮（glTF 的 `skin`），骨頭就是原來那些節點（`T1`、`T1g0`…）。換上那一刻把節點的角度照抄過去，砲塔就停在原來的方向。three.js 讀進來是 `SkinnedMesh`；要複製兩份來剖開，用 `SkeletonUtils.clone`。
  - 要藏一塊（砲塔炸飛、煙囪掉了）：把那根骨頭縮到 0，設 `visible = false` 沒有用。會變形的砲衣，換上那一刻變形值（`morphTargetInfluences`）也要抄。剖開時每片砲衣只在它那一半畫。
  - `draws` 是檔裡有幾片。雙面又透明的玻璃，three.js 每片會畫兩次，實際多一點。
  - 確定會沉時才載。還沒載到近景的手機用 `near` 那一份就好。
- 殘骸 `layers.wreckSegs[]`（選填，殘骸檔有寫分段才有）：一段一筆，由船頭往船尾，`{ seg, file, bytes, tris, z0, z1 }`。`seg` 和 `sink.json` 的 `segments` 同一組代號，中間的 `z0` 就是 `cuts` 的切面；對不起來，`check` 會提醒。貼圖和平常版共用。
  - **完整**：每一段都載，和整份的 `layers.wreck` 一模一樣。**瘦身**：只載斷口兩邊的，零件一個不少，少的是沒載的那幾段；那幾段沿用平常版加程式船艙。
  - **斷在哪一刀，就載那一刀兩邊的兩段**。斷兩刀以上，每一刀各載兩邊，重複的只載一次：大和斷在 −11 和 46 要載 `B3`、`C`、`D` 三段；前後彈藥庫都爆、斷在 −41.5 和 46，要載 `A`、`B1`、`C`、`D` 四段。照抄 `tools/models/lib/wreck.mjs` 的 `wreckLoad(清單, 斷掉的切面)`。
  - **沒有斷就一段都不載**：翻覆、平沉照平常版或沉沒時材質合併版演。引擎現在也是這樣，還沒有任何地方會去要殘骸。
  - 每個檔的根都是 `WRECK`。後段掛在鉸鏈上的（大和的 `D`），檔裡另有空的 `wreck_C` → `wreck_hingeCD`，只是為了位置，不是第二份 `C`。`templates`（破口樣板 `tpl_*`）每個檔都帶一份，用哪一份都一樣；碎塊照自己的位置分到各段。
  - 整份的 `layers.wreck` 先照留。引擎改讀分段、進了主線以後，再單獨一筆拿掉。
- `part_*` 是小砲與細節零件的原型，擺在哪看根節點附加資料的 `mounts`、`placed`。**原型節點自己帶著縮放與位移**（網格壓縮寫進去的），畫每一座時要整個乘上：`擺放的矩陣 × 原型節點的世界矩陣`。漏掉或抵銷掉，每一座都會變成 2 公尺左右、位置也偏。結果要放在沒有縮放的節點底下：自己掛著網格的節點（`LOD1`、`LOD2` 常是這樣）也帶縮放，掛在它底下會再被乘一次。砲畫在船身裡的船（`flags.bakedMounts`）沒有原型，不用擺。照抄 `gallery/main.js` 的 `load()`。
- 產物清單 `index/<鑰匙>.json`：`layers.far`、`near`、`close[]`、`wreck` 各一個檔，5 級軍艦多 `sinking[]`，殘骸有寫分段的多 `wreckSegs[]`；`tex.half`、`tex.full` 以貼圖名字為鍵。模型檔裡只寫 `tex/<名字>.webp`，載入時照清單換成真的檔。
- 材質的 `extras.lib` 是共用材質的代號，`extras.from` 是經典版原來的材質名。
- 頂點顏色：R 接觸陰影、G 髒污、B 磨損。`flags.vertexPaint` 的例外（經典版拿它當漆色）。
- 切好的塊帶 `extras.piece: true`，平常不畫，解體時才換上去。
- `UV0` 平鋪、`UV1` 整個模型一張。
