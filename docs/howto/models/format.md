# 模型資料的格式

欄位的正本是 `tools/models/lib/format.mjs`；寫錯會說是哪一格。這裡只講看欄位名看不出來的事。現成的範例：`tools/check/models/fixtures/packs/_fake/`。

## 座標
1 單位＝1 公尺，Y 朝上，船頭與機頭朝 −Z，右舷是 +X；船的水線是 Y＝0。角度在 `params.json`、`hull.json` 都用弧度，正的往左轉（從上面看逆時針）。
高度可以寫 `"deck"` 或 `"deck+1.5"`，由船形算出那裡的甲板高。

## `params.json`
- `stations`：船形，由艦艏往艦艉。`deck`、`wl` 是**半**寬；`flat` 是平底的半寬；`n` 越大船底越方。
- `blocks`：上層構造的方塊與圓柱。`lod: 1` 只在近的那一層、`2` 到中距離都有。
- `turrets`：會各自轉的砲塔。`mounts`：同型的小砲，一份網格擺很多個。兩者的 `part` 都是零件庫的代號。
- `zones`：命中分區的形狀。`frac: true` 表示數字是占船長、船寬、甲板高的比例。
- 接點的字首：`fire_`、`smoke_`、`blast_`、`leak_`（效果點）、`muzzle_`、`station_`（掛點；來源裡這一格叫 `hardpoints`）、`eye_`、`mark_`、`kit_`、`cut_`。
- `cuts`：可以斷開的位置，至少三個，和 `sink.src.json` 的同一組數字。

## `zones.src.json`
- `kind`：`turret aa magazine engine rudder bridge funnel hangar flightdeck catapult radar hull wing tail cockpit fuel track runway wall building`
- `effects`：`power rudder firecontrol flightdeck radar speed guns crew flood`，可以帶數字，例如 `{"speed": 0.5}`。
- `armorMm`：一個數，或 `{front, side, rear, top}`。
- `whenState`：狀態不同時的弱點。`chain` 不可以指到沒有的分區，也不可以繞一圈。
- `aimCells`：落點表。每一格要在水密艙中央，離隔壁 8 公尺以上；艙短的小船把 `aimScatterM` 縮到艙長的四分之一。沒寫就用那一段最大的艙的中央。
- `manual: true`：位置是手填的。要把當時的外形指紋寫進 `manualFingerprint`；外形變了指紋就變，會被擋下來請你重看。

## `sink.src.json`
分艙、重量、彈藥庫、開口由人填，剖面、容積、甲板高度圖由工具從模型量。猜的一律列在 `estimated`。
沒有專屬資料時用經典版的艦型檔：`fromClassic()` 轉進來、`toClassic()` 轉回去，六份試過一格不掉。

## 產生的檔
- `hull.json`、`sink.json` 的 `from` 記來源的雜湊。
- 產物清單 `index/<鑰匙>.json`：`layers.far`、`near`、`close[]`、`wreck` 各一個檔；`tex.half`、`tex.full` 以貼圖名字為鍵。模型檔裡只寫 `tex/<名字>.webp`，載入時照清單換成真的檔。
- 材質的 `extras.lib` 是共用材質的代號，`extras.from` 是經典版原來的材質名。
- 頂點顏色：R 接觸陰影、G 髒污、B 磨損。`flags.vertexPaint` 的例外（經典版拿它當漆色）。
- 切好的塊帶 `extras.piece: true`，平常不畫，解體時才換上去。
- `UV0` 平鋪、`UV1` 整個模型一張。
