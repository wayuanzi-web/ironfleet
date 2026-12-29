# 場景怎麼做（26）

一個場景分兩個資料夾，照同一個代號：

| 位置 | 放什麼 | 誰寫 |
|---|---|---|
| `packs/<包>/models/scene/<代號>/` | 來源：`refs.json`（出處與授權）、`spec.json`（等級）、`params.json`、`shape.json`、`layout.json`、`scatter.json`、`dem-*.bin`（高度檔裁下來的一塊） | 人改 |
| `packs/<包>/terrain/<代號>/` | `anchors.json`（接點） | 人改 |
| 同上 | `terrain.json`、`height.bin`、`ground.png` | 程式產生，不手改 |

`licenses.json` 也是程式寫的。模擬只讀 `terrain/` 那四個檔。

## 指令

```
node tools/new-scene.js --id example-1944 --pack pacific --needs needs.json --target 5 [--dem]
node tools/models/scene/cli.js build [代號…]            從來源重做產物，順便登記授權
node tools/models/scene/cli.js check [代號…]            交件前的全部檢查（和 npm run check:content 同一份）
node tools/models/scene/cli.js gallery [代號…] [--measure] [--shots]
node tools/models/scene/cli.js dem [代號…]              照 params.json 的 sources 重抓高度檔
node tools/models/scene/cli.js error [代號…]            重抓最細的高度檔，量做好的地形差幾公尺（要連網）
```

`gallery` 把展示頁放在 `out/26-scenes/`；`--measure` 用瀏覽器量一遍，和算的比；`--shots` 把固定角度的圖放在 `out/shots-scenes/`。兩個都要先 `npm ci`。

## 座標與角度

- 位置一律 `[東, 北]`，公尺，原點是 `params.json` 的 `origin`。高度 0 是平均海平面。
- 航向是度，0＝北，順時針。畫面上北＝−Z。
- 高度怎麼查：`height.bin` 分幾塊，從最細的一塊找起，格子內雙線性內插；離那一塊的邊不到 2 格時，慢慢換成外面那一塊的值。引擎要照同一個算法，程式在 `tools/models/scene/viewer/shared.js` 的 `height`。
- `height.bin` 是 int16（低位元組在前），乘 `scaleM`（0.05 公尺），第一列在最南。`ground.png` 是 8 位元索引圖，第一列在最北。

## 1. 需求表（tools/new-scene）

戰役需要什麼就寫什麼，不知道位置的寫個數與附近：

```json
{
 "schema": 1, "note": "資料出處，會抄進每一筆", "origin": [-9.1, 160.2], "radiusM": 600, "outerRadiusM": 3000, "seaM": -20,
 "islands": [{"id": "main", "at": [0, 0], "size": [420, 280], "hdg": 20, "landH": 3, "reef": {"w": 60, "m": -0.9, "edgeM": 60}}],
 "hills": [{"id": "hill", "at": [-90, 20], "r": 70, "topM": 25}],
 "buildings": [{"id": "hut-1", "at": [90, 20], "size": [10, 20, 5], "hdg": 15, "tag": "military"}],
 "anchors": {
  "beach_east": {"near": [200, 0], "within": 80},
  "gun_ridge": {"count": 6, "near": [-60, 20], "within": 90},
  "area_top": {"at": [-90, 20], "r": 20},
  "spawn_boat": {"near": [500, 0], "within": 60, "snap": "water"}
 }
}
```

- `at`、`line`、`poly` 是定死的位置；`near` 加 `within` 由工具挑（火點挑前方看得出去的，灘頭挑最近的岸線），`count` 個會編號並收進 `sets`（這裡是 `guns_ridge`）。
- 自動挑的全部寫進 `params.json` 的 `todo`，等圖來校正。有圖就照圖改 `anchors.json`，不要重跑產生器。
- 島可以用 `poly` 給岸線；`strokes`、`scatter`、`zones`、`sets`、`paths`、`vehicles` 照下面各節的格式原樣抄進去。
- 大場景另外可以寫 `sources`、`gridM`、`roundM`、`groundRules`、`groundM`、`todo`，格式同 `params.json`。
- 已經有 `refs.json` 就留著；其他檔有一個已經存在就全部不寫。

## 2. 高度（shape.json）

高度檔先鋪底，再照順序一筆一筆改。每一筆都要寫 `why` 與 `src`（沒有根據就寫「推定」）。

| do | 做什麼 | 主要的格 |
|---|---|---|
| `sea` | 整塊清成外海，拿掉現在才有的陸地 | `poly` |
| `shelf` | 淺灘、礁盤、等深線 | `poly`、`m`、`rimM`、`inM`、`edgeM` |
| `coast` | 一座島：岸線、沙灘、陸地、貼岸的礁 | `poly`、`beachM`、`beachH`、`landM`、`landH`、`reef`、`dem`（疊上高度檔） |
| `hill` | 一座丘 | `at`、`rx`、`ry`、`topM`、`hdg`、`flat` |
| `level` | 整平、墊高、挖低 | `poly`／`at`＋`r`／`line`＋`w`、`h`（火點平台寫 `"here"`）、`mode`、`blendM` |
| `rough` | 小起伏 | `ampM`、`scaleM`、`poly` |
| `paint` | 只改地面種類 | 範圍同 `level`、`ground` |

### 高度檔的來源（params.json 的 sources）

一筆是一塊，可以好幾塊，寫在前面的先用（細的放前面）：`at`、`stepM`、`nx`、`ny` 是範圍與格距，`ref` 指到 `refs.json` 的出處。

| 格 | 意思 |
|---|---|
| `from` | `cop`（Copernicus 30 公尺，全球，沒有水深；沒寫就是它）、`cudem-hawaii`（NOAA，約 3.4 公尺，陸地加水深） |
| `floorM` | 比這更深的都當這個深 |
| `roundM` | 離海平面 2 公尺以上的取到幾公尺；檔案會小很多 |
| `pondHa` | 比幾公頃小的水塘填成地。沿海低地的雜訊、現在才挖的砂石坑用這個清掉 |

`params.json` 的 `roundM: {combat, rest, outer}` 是同一件事，用在產物上。
大場景的格距（目標 5 級、半徑 12 公里）：交戰區 2、其餘 16、外圈 100；沒有交戰區的（半徑 25 公里）：其餘 64、外圈 250。

高度檔很粗（30 公尺一格），小島與丘一定要自己刻；戰後的填土、機場、削掉的丘要先用 `sea` 清掉。

## 3. 地面（params.json 的 groundRules）

由上往下，第一條符合的就定；條件有 `hM`、`slopeDeg`、`shoreM`，寫 `[最小, 最大]`，沒有上限寫 `null`。沒寫就用熱帶島嶼那一套（`tools/models/scene/lib/ground.js` 的 `RULES`，種類表是 `KINDS`）。

## 4. 擺放

- `layout.json`：建物一件一筆，`size` 是 `[寬, 深, 高]`，`part` 是零件代號，模型還沒做時畫成方塊。高從地面（或海底）量起，水裡的碼頭要加上水深。
- `scatter.json`：植被與碎物的規則，`per10k` 是一公頃幾棵。同一顆 `seed` 每次一樣；離火點、路線、跑道、建物太近的自動清掉。
- `collide`：`none` 只有外觀、`line` 細長的（樹）、`box` 擋路也擋視線。

## 5. 接點與六項比對

命名照 `tools/check/joints.js`。交件前 `cli.js check` 會比：

1. 名稱、位置、航向和主線相同（`frozen: true` 以後只准新增）
2. 戰役檔用到的都存在
3. 接點和地面對得上：灘頭離岸線 10 公尺內、火點站得平而且前方 50 公尺看得出去、跑道平又沒東西也沒有火點、水深對、海堤沒斷、碼頭面夠高
4. 高度前後差：交戰區 0.25、其餘 2、外圈 5 公尺；岸線 5 公尺
5. 出生點看火點，前後 98% 相同
6. 走得通：每條路線、每個灘頭到陸上的範圍；空中走廊離地至少 8 公尺

走廊的點寫三個數 `[東, 北, 高]` 就是空中走廊，高是離海平面；`up` 是離地面或水面。

1、4、5 只在主線那一份已經凍結時才比。車型寫在 `params.json` 的 `paths`（路線 → 車型），車型的坡度、涉水、吃水在 `lib/verify.js` 的 `VEHICLES`，都是預設值。

## 6. 預算

三種看法（貼地、飛越、高空）乘五檔畫質，沿固定路線一格一格算。超過只列出，不擋。數字在展示頁，也會印在 `gallery` 的輸出。檢查會擋的只有一種：算的和瀏覽器量的差超過 10%（`test/budget.test.js`，沒裝瀏覽器時跳過，每日全套會跑）。

## 升級一個場景

替身 → 正式只改來源檔再 `build`。接點列齊（含無雙 3 倍的備用位置）、檢查全過，就把 `anchors.json` 的 `frozen` 改成 `true`，戰役與程式就能照著用；推定的位置留在 `todo`。凍結以後要動接點或高度，走「改骨架單」；只新增接點可以直接做。
改了會讓產物不一樣的程式，把 `lib/build.js` 的 `TOOL` 加一，全部場景重做。
