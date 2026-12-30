# 航空母艦樣板：加一艘只填參數

給 22 用。樣板是 `tools/models/patches/ship/carrier.mjs`，填滿的範例是 `plans/hiyo-1944.mjs`（飛鷹）。產生器、座標、軍艦共用的格子看 [ship-kit.md](ship-kit.md)，這裡只寫航空母艦的。**不改建模程式，工具版本不會升。** 不綁哪一國，之後的航空母艦都用這一份，不另開一套。

## 加一艘
1. `spec.json`、`refs.json`、`checks.json`（`"class": "capital"`）、`unit.json` 照 ship-kit.md 的步驟準備。
2. 抄 `plans/hiyo-1944.mjs` 改數字，在 `make.mjs` 的 `CARRIERS` 加一行 `'<代號>': carrier`。測試 `tools/check/models/carrier-kit.test.mjs` 會自動多查這一艘。
3. `node tools/models/patches/ship/make.mjs <代號>` → `npm run models -- build <代號>` → `inspect <代號>` → 看圖 → `write <代號>`。

## 怎麼疊起來的
- 船身（`hull`）在機庫那一段只做到機庫地板，再往上的舷側另外立板，所以上層機庫是真的空間，升降機降下去看得到裡面。
- 下層機庫是實心的船身，只有分區與進水資料。要做內裝（7-m1）得先決定船身切到哪一層。
- 沉沒資料的剖面照 `lines` 直接算到上甲板，不從模型量（模型的船身少了一層）。

## 參數
| 格 | 意思 |
|---|---|
| `lines` | 船身：`[z, 上甲板半寬, 水線半寬, 龍骨高（正的＝在水線上）, 平底半寬, 船底多方]`，都是公尺。測試會查算出來的排水量和 `sink.massT` 差 3% 以內 |
| `upper` | 上甲板高 `y`，露空那一段的前後 `z0 z1` |
| `after` | 露空那一段船身的頂 `[z, y]`；機庫那一段要等於機庫地板 |
| `hangar` | `half` 半寬、`z0 z1`、`floor` 上層地板；有兩層再寫 `lower` 下層地板與 `height` |
| `flight` | 飛行甲板高 `y`、平的那一段 `z0 z1`、邊緣 `star`、`port`（見下）、`nose` 與 `tail` 往下彎的兩端 `[z, 往下多少, 右舷半寬, 左舷半寬（不寫就一樣）]`、`lines` 標線、`wires` 攔截索、`barriers` 阻攔網、`windbreak` 遮風柵 |
| `flight.star`、`flight.port` | 右舷、左舷的邊離中線多遠 `[z, 公尺]`，兩邊都寫正的。**只填 `star`，左舷就自動一樣**；兩邊都填，走道、砲座的地板、甲板下的樑、攔截索會各自跟著那一邊。兩張表的 z 不必相同 |
| `lifts` | 升降機 `{ z, w, l, r }`，`r` 是圓角。甲板自己留洞；轉軸是 `elev1` 起由前往後，`slide`，降到底剛好停在機庫地板 |
| `pillars` | 機庫前後、撐住飛行甲板兩端的柱子 `[z, 離中線幾成, 粗]` |
| `ha`、`aa`、`singles` | 高角砲、連裝機砲、單裝機砲。`x` 一律寫正的；不寫 `side` 就兩舷都有（代號加 `s`、`p`），`side: 1` 只在右舷、`-1` 只在左舷。預設長在舷側的突出台上；`on: 'deck'` 加 `foot` 是站在甲板或艦島上。`arc` 寫右舷那一座的，樣板自己鏡射 |
| `walks` | 舷側走道 `{ side: 'both'、1 或 -1, z0, z1, y, out }`，用吊架掛在飛行甲板下面 |
| `radioMasts` | 放倒的無線電桅，根部鉸鏈，轉軸 `mast1` 起 |
| `island` | 艦島，沒有就不寫。`side` 哪一舷；`levels` 由下往上，每層 `x0 x1 zf zb y0 y1`，`nose` 前面圓弧多深，`lip` 樓板外伸，`shield` 圍板（不寫就欄杆），`window` 有窗的那一層；`bulge` 是托住艦島的舷側凸出；`masts` 桅 |
| `funnel` | 一支一格。`kind: 'up'` 從艦島往上，`lean` 往外傾幾弧度。`kind: 'down'` 從舷側伸出去往下彎（`reach` 伸多遠、`bend` 彎幾弧度）：**還沒有船用過**，只有測試確認算得出來，第一艘用的要看圖調 |
| `directors`、`radars`、`lamps` | 射擊指揮（轉軸 `radar1` 起）、電探、探照燈；燈的第四格：`'wall'` 艦島側面的平台、`'side'` 舷側突出台、數字是底座從哪個高度長起 |
| `blocks` | 樣板沒有的零星形狀，直接寫方塊清單 |
| `zones.rooms` | 船身裡的分區 `{ id, z, side, parent }`；`fuel…`、`magazine…` 自動有起火、爆點，`fuel…` 再加左右漏油點 |
| `sink`、`breaches`、`drops`、`damage`、`aimCells` | 和 ship-kit.md 同一個意思 |

樣板自己加的分區：`bow`、`mid`、`stern`、`hangar`、`hangar-lower`、`lift-1` 起、`flightdeck`、`ha-…`、`aa-…`、`rudder`。升降機、煙囪口的火煙點也是自動的。

還做不到的：封閉艦艏、五角形升降機、舷側升降機。要用時加成選項，不要改到原本的樣子（改完跑 `make.mjs --check`，別艘要一格都沒變）。

## 容易踩到的
- 方塊（`box`）的 `at` 是**底面**中心，不是正中央。吊架、桅座寫錯會懸空，`inspect` 會擋。
- 高的牆要分幾層疊（`tower()`），不然接觸陰影會把整面牆拖黑；相鄰的艦島方塊留 2 公分，不要互相插進去。
- 舷側走道、突出台的高度比飛行甲板低 1.2 公尺以上，砲往內轉才不會打到甲板。砲放完要把射界掃一遍。
- 沉沒：鍋爐艙照實際幾座隔開，不要兩舷各一大間；水線以上的舷側通路從中間隔成兩段。飛鷹第一版沒這樣做，一枚魚雷就沉。
- 重量（`weights`）的重心要對得上浮心，不然船一被打醒就自己低頭；測試容許 0.25 度。
