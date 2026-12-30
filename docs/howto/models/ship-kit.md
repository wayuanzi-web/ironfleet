# 自製船樣板（日軍重巡、商船）：加一艘只填參數

給 22 用。程式在 `tools/models/patches/ship/`，一份參數（plan）算出四個來源檔：模型的 `params.json`、`detail/3.json`，單位的 `zones.src.json`、`sink.src.json`。船殼、煙囪、桅、艦艏仍由原本的船殼樣板（`template: warship`）做，這裡只是替它填表，**不改建模程式，所以工具版本不會升**。填滿的範例是 `plans/myoko-1942.mjs`。

## 加一艘（高雄型、最上型、利根型……）
1. `packs/<包>/models/sea/<代號>/` 要有 `spec.json`、`refs.json`、`checks.json`，`packs/<包>/units/<代號>/` 要有 `unit.json`（用 `tools/new-unit` 產生，抄妙高的零件清單）。
2. 抄 `plans/myoko-1942.mjs` 成 `plans/<代號>.mjs`，改數字；在 `make.mjs` 的 `TEMPLATES` 加一行 `'<代號>': cruiser`。
3. `node tools/models/patches/ship/make.mjs <代號>` 產生來源檔 → `npm run models -- build <代號>` → `inspect <代號>` → 看圖。
4. 沉沒資料的數字調好以後 `npm run models -- write <代號>`。

產生出來的檔不要手改；`make.mjs --check` 會比對，測試 `tools/check/models/ship-kit.test.mjs` 也會擋。

航空母艦用另一個樣板，看 [ship-carrier.md](ship-carrier.md)。驅逐艦看 [ship-destroyer.md](ship-destroyer.md)。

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
| `shelter` 的 `taper`、`sides`、`open` | 甲板前後端收窄成多少、哪幾段舷側有側板、哪幾段不要欄杆（砲與彈射器轉過去的地方） |
| `uptakes`、`bridges`、`foredeck`、`leakAft` | 煙道、探照燈過橋；艦艏鋼板區（工具的鋼甲板還沒有底色可選，先不要寫）；艉部漏油點離中線多遠 |
| `bridge` | `levels` 一層一層往上：高 `h`、半寬、前後、圓弧深 `deep`、`lip` 外伸平台、`window` 有窗的那一層；`control` 射擊指揮所、`wings`、`directors` |
| `ha`、`tubes`、`catapults` | 高角砲、魚雷管、彈射器，只寫右舷，左右各做一座。`arc` 是右舷那一座的，樣板自己鏡射。**魚雷管沒有的那幾座不寫就好** |
| `aa` | 機砲：`part`、位置、`yaw`、`arc`、`stand`（平台半徑、柱子粗細） |
| `funnels`、`masts`、`towers`、`after` | 煙囪、桅、探照燈塔、後部指揮所。`towers` 寫 `lamp` 就自己畫一座燈（樣板的大燈只放在沒寫 `lamp` 的塔上），`lip` 是平台外伸 |
| `planes`、`detail` | 作業甲板的軌道、轉車台、停放的水上機；小艇 |
| `bow`、`fittings`、`rail`、`bollards`、`vents`、`hatches` | 艦艏與甲板小東西。`rail.gaps` 是魚雷管往外轉的地方，那裡不做欄杆 |
| `shafts`、`rudder` | 軸、螺旋槳、舵 |
| `zones`、`damage`、`smokes`、`breaches`、`drops`、`aimCells` | 分區、耐久、起火冒煙的點、破口、會掉的零件、落點 |
| `sink` | 沉沒資料。`compartments` 的相通只寫一邊就好，樣板會補成互相登記；左右兩排離中線多遠也由樣板給（見下面） |
| `later` | 之後年代的差分要用的位置。樣板不讀，給做差分的人抄 |

小零件（20.3 公分連裝、有砲室的 10 公分連裝高角砲、25 公釐與 13 公釐連裝、折翼水偵、蓋帆布的內火艇）在 `parts.mjs`，同一個指令產生到零件庫。別的樣板要用方塊、欄杆、平台，從 `kit.mjs` 拿 `Shapes`。

## 容易踩到的
- **甲板室（`deckhouse`）自己會長出屋頂的欄杆**。放在另一層甲板底下時要用一般的柱（`prism`），不然欄杆會穿過上面那層甲板。
- 魚雷管往外轉會掃過舷邊：那一段不能有欄杆、柱子、斜撐。
- 沒有轉到底看不出來的碰撞很多。做完要把每一座砲、魚雷管、彈射器在射界裡掃一遍；`inspect` 只在登記 4 級以上才轉。
- 沉沒資料讓工具自己算左右艙的中心，右舷是 5.08、左舷是 −5.07，差 1 公分，結果右舷中雷會多破一道縱向隔壁、左舷不會。樣板直接給一樣的數字。
- 水線附近那一層甲板（`compartments` 的 `y1`）放太低，單枚魚雷就會從那一層漫開，十分鐘內翻掉。妙高放 1.8 公尺：單枚打在任何地方都不沉，最多側傾約 10 度。
- **重量要前後對得上浮心**。船在被打中以前是凍住的，「靜止不漂不歪」看不出頭重腳輕；一中彈就會低頭或翹起，單枚魚雷也會沉。`tools/check/models/ship-balance.test.mjs` 會先叫醒它再看，差多少就把 `sink.weights` 前後移。
- 重量排平以後靜水彎矩會變小，船體強度跟著變弱，一中雷就斷。用 `sink.knobs.kappa` 把強度補到「排水量 × 船長」的 3.5% 左右。
- 乾舷低的船要寫 `sink.levels`（算艙容的高度），甲板附近排密一點；不寫的話，水線以上到甲板之間的浮力會少算。
- 有側面圖就寫 `outline.json`（地標加出處，只放數字）。先量圖再填數字，比填完再搬快很多。
- 落點（`aimCells`）離每一道艙壁至少 8 公尺，所以要被瞄準的艙至少 16 公尺長。

## 商船（油船、貨船）
樣板是 `merchant.mjs`，填滿的範例是 `plans/genyo-1944.mjs`（川崎型艦隊油船）。步驟和重巡一樣，只是在 `make.mjs` 的 `MERCHANTS` 加一行 `'<代號>': merchant`；測試是 `tools/check/models/merchant-kit.test.mjs`。和重巡共用的斜梯、螺旋槳、沉沒資料整理在 `common.mjs`。船身、砲、煙囪、分區、破口、沉沒的格子和上面同名同意思，下面只列不同的。

| 格 | 意思 |
|---|---|
| `sheer` ＋ `raised` | `sheer` 是主甲板高；`raised` 是艏樓、舯樓、艉樓 `{ z0, z1, h }`，那一段船身加高 `h` |
| `slopes` | 樓端舷側的斜板 `[樓的端面 z, 降到主甲板的 z]` |
| `houses` | 一棟一棟的甲板室，每棟 `levels` 由下往上。`plate` 是那一層的頂板，`shield` 有寫就圍防彈板、沒寫就圍欄杆；`deep` 前面圓弧；`window` 有窗的那一層 |
| `posts` | 桅與吊桿柱。`x: 0` 一根、否則左右一對加橫樑。`booms` 是吊桿：`heel` 根部離甲板、`dir` −1 往前、`swing` 往外轉、`inward` 往內轉、`lift` 吊索掛的高度 |
| `catwalks`、`boats`、`wings`、`topside` | 步橋、救生艇與吊艇柱、舷側小平台、羅經與信號燈 |
| `cargo` | 貨油甲板：艙口 `hatches`、油管 `pipes`、`runs`、橫接頭 `manifolds`、軟管、捲筒、泵室。**沒有這一格就是貨船** |
| `holds` | 貨艙口（圍板、帆布、壓條） |
| `screw`、`rudder` | 單軸不寫 `x`；`rudder.sole` 是托住舵的底樑從哪裡開始 |
| `zones.tanks`、`zones.pump` | 每個油艙一個分區，樣板自己加起火、冒煙、爆點與左右漏油點 |
| `sink.compartments` 的 `share`、`xM` | 油艙分中、右、左三排時，各占整個寬度幾成、離中線多遠；艙容樣板自己算 |

做貨船（2A 型）：拿掉 `cargo` 與 `zones.tanks`，`holds` 排幾個艙口，`posts` 每兩個艙口之間一組。吊桿要比油船多。做 1TL 型：船身線形與艙壁照 `genyo-1944` 改長寬吃水，上面換成飛行甲板。

- 油艙是滿的，破了只是油和海水對換，所以 `perm` 只算兩成五；貨艙照貨物算。空載的水線、排水量要另外寫一份 plan，不要只改 `draft`。
- 油艙的 `magazines` 寫 `kind: 'fuel'`、`turret: null`；油艙殉爆就從那裡斷成兩截。
- 吊桿平時要收在自己那一側；往內轉太多，左右兩根會交叉，或掃到步橋的欄杆。
- 船尾裝機的船單枚打在機艙會坐低 1.5 公尺但不沉。
