# 驅逐艦樣板：加一艘只填參數

給 22 用。樣板是 `tools/models/patches/ship/destroyer.mjs`，填滿的範例是 `plans/akizuki-1945.mjs`；同型艦只換幾樣的範例是 `plans/suzutsuki-1945.mjs`。產生器、座標、和別的軍艦共用的格子看 [ship-kit.md](ship-kit.md)，這裡只寫驅逐艦的。**不改建模程式，工具版本不會升。**

## 加一艘
1. `spec.json`、`refs.json`、`checks.json`（`"class": "escort"`）、`outline.json`、`unit.json` 照 ship-kit.md 的步驟準備。
2. 抄 `plans/akizuki-1945.mjs` 改數字，在 `make.mjs` 的 `DESTROYERS` 加一行 `'<代號>': destroyer`。測試 `tools/check/models/destroyer-kit.test.mjs` 會自動多查這一艘。
3. `node tools/models/patches/ship/make.mjs <代號>` → `npm run models -- build <代號>` → `inspect <代號>` → 看圖 → `write <代號>`。

**同型艦或年代差分**：`import BASE`，`{ ...BASE, id, 只寫不同的格 }`。船身、主砲、進水艙沒寫就完全一樣，測試有查。每一艘有自己的 `refs.json`，只寫自己不同的地方。

## 參數（和重巡樣板不同的）
| 格 | 意思 |
|---|---|
| `lines` | 船身，都是公尺：`[z, 甲板半寬, 水線半寬, 龍骨高, 平底半寬, 船底多方]`。測試查算出來的排水量和 `sink.massT` 差 3% 以內 |
| `break`、`sheer.fore`、`sheer.main` | 艏樓在哪一段降到主甲板 `[z0, z1]`，前後兩段甲板各自的高度 |
| `gunPart`、`guns` | 主砲。`round: [半徑, 頂]` 是下面圓的砲座，`house: [半寬, 前, 後, 頂, 圓弧深]` 是下面的甲板室，都不寫就直接站在甲板上；`y` 是座圈頂 |
| `bridge` | `levels` 由下往上；`square: true` 是方角艦橋，不寫是圓弧前緣。`wings` 瞭望台、`director` 射擊指揮儀（轉軸 `radar1`）、`glasses` 望遠鏡 |
| `houses` | 甲板室一棟一筆：`half zf zb y1`，`y0` 不寫就從甲板長起；`rail` 圍欄杆、`shield` 圍防彈板；`pts` 自己給外形 |
| `aaPart`、`aa` | 三聯裝機砲：`x` 不寫就在中線；`post` 立柱、`block` 箱形塔 `[寬, 長]`、`on: 'deck'` 站在甲板。零件自己有圍板就寫 `bare: true` |
| `singlePart`、`singles` | 單裝機砲 `[x, z, 高（null＝甲板）, 分區]`，左右各一 |
| `tubePart`、`tubes` | 魚雷管，在中線上兩舷都能打。兩座以上分區自動變 `tubes-1`、`tubes-2` |
| `bowls`、`pipes` | 碗形進氣口 `[x, z, 半徑, 高]`、直的通風筒 `[x, z, 半徑, y0, y1]` |
| `boats`、`lamps`、`lockers`、`blocks`、`reels`、`ladders` | 小艇與艇柱、探照燈、彈藥箱、零星方塊、纜車、艏樓斷面的梯子 |
| `funnels` | 前一支放第一個；頂上的黑罩自己跟著煙囪的斜度 |
| `detail` | 零件庫的東西直接擺：電探、爆雷投射機、爆雷架與滑軌 |
| `zones`、`points`、`damage`、`breaches`、`drops`、`sink` | 和 ship-kit.md 同一個意思；`zones.rooms` 是船身裡的，`zones.boxes` 是上面的 |

零件在 `dd-parts.mjs`：10 公分密閉連裝砲塔、爆雷投射機、爆雷架、爆雷滑軌、7 公尺小艇、7.5 公尺內火艇。

## 容易踩到的
- **水線下的那幾站，水線半寬要大於 0**（艦艏最少 0.05），不然船身有縫，寫入會擋。
- 小船的落點 `aimScatterM` 用 2，落點離艙壁至少 4 公尺。
- 缶室、輪機艙兩舷要有油艙，不然中魚雷完全不傾斜。
- 最後一座主砲的砲管和甲板室屋頂差不多高，射界太大會掃進去；測試有查。
- 轉到側面時砲塔比座圈大，砲座的甲板室要做寬，不然會切到欄杆。
- 會掉的桅要把掛在上面的電探一起寫進 `items`，煙囪的汽笛要有托架，不然桅掉了電探浮在半空。
- 線圖疊合：整條外形可以在瀏覽器裡用畫布量，不用存圖。每一直排找最上面的深色點，濾掉窄於 0.9 公尺的，再簡化成折線；桅杆另外描成細條。照片有斜，左右舷各量一張平均。
