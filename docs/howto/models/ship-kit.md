# 日軍重巡樣板：加一艘只填參數

給 22 用。程式在 `tools/models/patches/ship/`，一份參數（plan）算出四個來源檔：模型的 `params.json`、`detail/3.json`，單位的 `zones.src.json`、`sink.src.json`。船殼、煙囪、桅、艦艏仍由原本的船殼樣板（`template: warship`）做，這裡只是替它填表，**不改建模程式，所以工具版本不會升**。填滿的範例是 `plans/myoko-1942.mjs`。

## 加一艘（高雄型、最上型、利根型……）
1. `packs/<包>/models/sea/<代號>/` 要有 `spec.json`、`refs.json`、`checks.json`，`packs/<包>/units/<代號>/` 要有 `unit.json`（用 `tools/new-unit` 產生，抄妙高的零件清單）。
2. 抄 `plans/myoko-1942.mjs` 成 `plans/<代號>.mjs`，改數字；在 `make.mjs` 的 `TEMPLATES` 加一行 `'<代號>': cruiser`。
3. `node tools/models/patches/ship/make.mjs <代號>` 產生來源檔 → `npm run models -- build <代號>` → `inspect <代號>` → 看圖。
4. 沉沒資料的數字調好以後 `npm run models -- write <代號>`。

產生出來的檔不要手改；`make.mjs --check` 會比對，測試 `tools/check/models/ship-kit.test.mjs` 也會擋。

## 參數
座標：公尺，x 右舷、y 上（0 是水線）、z 往艦艉，船中央是 0。角度是弧度，向左為正。

| 格 | 意思 |
|---|---|
| `length`、`beam`、`draft`、`hull {deck, wl}` | 全長、最大寬、吃水；船身甲板與水線的半寬（不含凸出部） |
| `lines` | 船身線形，不寫就用樣板的 `LINES`。每列 `[艦艏起幾成, 甲板半寬比, 水線半寬比, 龍骨深比, 平底半寬, 船底多方]` |
| `sheer` | 甲板高 `[艦艏起幾成, y]`。所有 `'deck'` 都從這裡算 |
| `bulge` | 防雷凸出部 `z0 z1 y0 y1 depth`。沒有就不寫 |
| `guns` | 主砲，幾座都可以：`z`、座圈頂 `y`、`faces`（1 朝艦艏、−1 朝艦艉）、`arc`、`magazine`；`house` 是砲座底下的甲板室 `[半寬, 前, 後, 頂]` |
| `shelter` | 遮蔽甲板兼飛機作業甲板：高 `y`、前後 `z0 z1`、半寬、前端半寬 `nose`、`bulges` 往外凸的砲位、`houses` 下面的甲板室、`casings` 魚雷管之間的中央機室、`posts` 柱子 |
| `bridge` | `levels` 一層一層往上：高 `h`、半寬、前後、圓弧深 `deep`、`lip` 外伸平台、`window` 有窗的那一層；`control` 射擊指揮所、`wings`、`directors` |
| `ha`、`tubes`、`catapults` | 高角砲、魚雷管、彈射器，只寫右舷，左右各做一座。`arc` 是右舷那一座的，樣板自己鏡射。**魚雷管沒有的那幾座不寫就好** |
| `aa` | 機砲：`part`、位置、`yaw`、`arc`、`stand`（平台半徑、柱子粗細） |
| `funnels`、`masts`、`towers`、`after` | 煙囪、桅、探照燈塔、後部指揮所 |
| `planes`、`detail` | 作業甲板的軌道、轉車台、停放的水上機；小艇 |
| `bow`、`fittings`、`rail`、`bollards`、`vents`、`hatches` | 艦艏與甲板小東西。`rail.gaps` 是魚雷管往外轉的地方，那裡不做欄杆 |
| `shafts`、`rudder` | 軸、螺旋槳、舵 |
| `zones`、`damage`、`smokes`、`breaches`、`drops`、`aimCells` | 分區、耐久、起火冒煙的點、破口、會掉的零件、落點 |
| `sink` | 沉沒資料。`compartments` 的相通只寫一邊就好，樣板會補成互相登記；左右兩排離中線多遠也由樣板給（見下面） |
| `later` | 之後年代的差分要用的位置。樣板不讀，給做差分的人抄 |

小零件（20.3 公分連裝、25 公釐與 13 公釐連裝、折翼水偵、蓋帆布的內火艇）在 `parts.mjs`，同一個指令產生到零件庫。別的樣板要用方塊、欄杆、平台，從 `kit.mjs` 拿 `Shapes`。

## 容易踩到的
- **甲板室（`deckhouse`）自己會長出屋頂的欄杆**。放在另一層甲板底下時要用一般的柱（`prism`），不然欄杆會穿過上面那層甲板。
- 魚雷管往外轉會掃過舷邊：那一段不能有欄杆、柱子、斜撐。
- 沒有轉到底看不出來的碰撞很多。做完要把每一座砲、魚雷管、彈射器在射界裡掃一遍；`inspect` 只在登記 4 級以上才轉。
- 沉沒資料讓工具自己算左右艙的中心，右舷是 5.08、左舷是 −5.07，差 1 公分，結果右舷中雷會多破一道縱向隔壁、左舷不會。樣板直接給一樣的數字。
- 水線附近那一層甲板（`compartments` 的 `y1`）放太低，單枚魚雷就會從那一層漫開，十分鐘內翻掉。妙高放 1.8 公尺：單枚打在任何地方都不沉，最多側傾約 10 度。
- 落點（`aimCells`）離每一道艙壁至少 8 公尺，所以要被瞄準的艙至少 16 公尺長。
