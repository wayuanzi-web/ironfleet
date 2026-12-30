# 用 Blender 腳本建的船：怎麼改、怎麼確定沒改壞

經典版的大和不是手拉的，是一支 Python 腳本照參數檔算出來的。這裡把它搬進來，分成共用工具、樣板、零件庫、細節四種東西，讓別的船也能用。

## 先裝
`tools/models/lib/setup-blender.sh` 會印出一個 python 的路徑，設成 `MODELS_PYTHON`。沒設的話，管線用到時會自己裝到暫存區（約 20 秒，只裝一次）；`npm run check:models` 在自己的機器會略過要 Blender 的測試，其他照跑。

## 改完一定要比
```
node tools/models/ship-compare.mjs packs/pacific/models/sea/yamato-1945 out/ship
```
三個檔（平常版 `game`、近景 `close`、殘骸 `wreck`）同時重建，約一分半鐘。和 `tools/models/baseline/<代號>.json` 比每一片網格的三角形數、外框、內容、材質，每個節點的位置與附加資料；差在哪裡會寫出名字。

| 想做的 | 怎麼下 |
|---|---|
| 只比一種 | 後面加 `game`、`close` 或 `wreck` |
| 看圖 | `--shots <改之前那一份輸出>`：各拍 8 個角度、寫出差多少，圖存在輸出資料夾 |
| 外形真的要改 | 確認過圖以後加 `--save` 重存基準。基準要單獨一筆合併，不可以和搬程式放在一起 |

- 搬程式、拆檔案：平常版與近景要「逐位元相同」。
- 殘骸只有六片斷口碎片（`wreck_*_tear`）每次重建都略有不同，經典版原來的腳本就這樣（同一份跑四次，四次不同）。只有這六片放寬到比三角形數與材質，寫在基準的 `soft`，其他的不放寬。
- Blender 做完會當掉（代碼 139），檔案已經寫好，不算錯。
- 經典版的 `.glb` 是壓縮過的。工具會照同樣的方法壓一次，平常版與近景壓完和經典版放出來的檔逐位元相同。這是在對話線的機器量的；GitHub 的機器會差幾百個位元組，所以 CI 不比位元組。

## 程式放哪裡（都在 `tools/models/lib/`）
| 檔 | 管什麼 |
|---|---|
| `ship.py` | 入口：照順序把一艘船組起來。還沒拆完的段落暫時留在這裡 |
| `templates/ship_hull.py` | 船殼樣板：外飄、球鼻、裝甲帶、鋼板區。只看參數，不寫任何一艘船的數字 |
| `templates/ship_super.py` | 上層構造樣板：甲板室、平台、探照燈、煙囪、桅 |
| `templates/bridge_jp.py` | 日本戰艦的塔型艦橋、後部艦橋、高射裝置 |
| `templates/bow_jp.py` | 艦首：舷牆、錨鏈孔、錨、錨鏈、絞盤、旗桿、紋章 |
| `templates/ship_deck.py` | 甲板小零件、欄杆、浮器、斜梯、纜線、螺旋槳與舵 |
| `templates/flags.py` | 會飄的旗（要貼圖，目前只有大和的腳本能用） |
| `warship.py`、`templates/warship.mjs` | 讓管線（`npm run models -- build`）用同一份船殼與上層構造 |
| `parts/jp_guns.py`、`parts/jp_turret.py` | 零件庫：日軍 25 mm 機砲、12.7 cm 高角砲；三聯裝砲塔。名字登記在 `parts/__init__.py` |
| `parts/jp_deck.py`、`jp_boats.py`、`jp_radar.py`、`jp_plane.py` | 零件庫：彈射器與起重機與轉車台、小艇、電探天線、停放的水上機 |
| `part.py`、`recipe.mjs` | 讓管線用同一份零件程式。做過的記在暫存區，做法沒變就不重跑 |
| `session.py` | 這一次在做哪艘船、哪一種檔。一個程序只做一艘，所以大家直接讀它 |
| `materials.py` | 材質與每公尺鋪幾格 |
| `textures.py` | 近景平鋪貼圖（`tiles`，和船形無關）、整張甲板與舷側（`paint`，照船形畫） |
| `shade.py` | 接觸陰影：乘進頂點色，甲板另烘一張給貼圖 |
| `geom.py` | 基本形狀：方塊、圓柱、放樣、旋轉、收成網格 |
| `lod.py` | 合併、遠距版減面、擺放小砲 |
| `export.py` | 存檔、量三角形、寫報告 |
| `wreck.py` | 斷成三段的殘骸。斷在哪、怎麼倒寫在船的 `wreck.json` |
| `glass.py` | 艦橋窗玻璃 |
| `audit.py` | 找浮空的零件（`ship.py` 的第三個參數給 `audit` 或 `audit-close`） |

船自己的資料在 `packs/<包>/models/sea/<代號>/`：`params.json`（標準格式：站位、船殼、上層構造）、`ship.json`（還沒換成標準格式的部分，每拆一步就少一些）、`zones.json`（每一片屬於哪個損傷分區）、`wreck.json`（殘骸）。

- 要用到船形的模組（`shade.bake`、`textures.paint`、`wreck.build`）都收一個 `s`，要有哪些欄位寫在函式開頭。
- 程式註解提到的 `tools/cine/…`、`docs/audit_yamato.md`、`index.html` 是經典版的檔，這裡沒有。
- 亂數只有一個種子，**依呼叫順序取用**。把段落搬到別的檔時，呼叫的先後不可以變，不然後面的零件全部會微微移位（比對工具會抓到）。

## 做一艘新的軍艦
1. `spec.json` 的 `template` 寫 `warship`，`params.json` 寫 `stations` 與 `hull`。每一格的意思在 [format.md](format.md)。
2. `npm run models -- build 代號`，再用 `gallery --shots 代號` 看圖。Blender 用到時自己裝。
3. 站位先放 10–15 個，艦首與艦艉放密一點；側面、平面各拿線圖疊一次再加 `bow`、`bulb` 這些細部。
4. 船殼樣板做不出想要的形狀，回報 25，不要在自己的船裡另寫一份。
5. 上層構造：甲板室寫 `blocks`，艦橋、煙囪、桅寫 `super`（格式在 [format.md](format.md)），砲用零件庫。

## 用零件庫的砲
資料在 `packs/pacific/models/parts/<代號>/`，每個都有平常版與近景兩份。在船的 `params.json` 引用代號就好，`spec.json` 的 `parts` 也要列。

| 代號 | 是什麼 | 寫在 |
|---|---|---|
| `jp-46cm-triple`、`jp-155mm-triple` | 三聯裝砲塔，三根砲管各自俯仰 | `turrets` |
| `jp-127mm-twin`、`jp-127mm-twin-open` | 12.7 cm 連裝高角砲：有防盾、露天 | `mounts` |
| `jp-25mm-triple`、`-s`、`-t`、`-open` | 25 mm 三聯裝：圓形防彈圍（直徑 5 公尺）、箱形防盾、背較高的箱形防盾、只有砲（船上自己有圍，或放不下 5 公尺圓圍的地方） | `mounts` |
| `jp-25mm-single` | 25 mm 單裝，一圈沙包 | `mounts` |

放在甲板上、不是砲的零件：

| 代號 | 是什麼 | 寫在 |
|---|---|---|
| `jp-catapult`、`jp-catapult-19m` | 彈射器：大和的高台座、巡洋艦的低台座。射出端朝 +z | 會轉的寫 `turrets`，代號 `cat1`；不轉的寫細節 |
| `jp-stern-crane`、`jp-crane-12m` | 揚收起重機，吊臂朝 −z | 會轉的寫 `turrets`，代號 `crane1`；不轉的寫細節 |
| `jp-turntable`、`jp-e13a` | 轉車台、停放的零式水偵（機首朝 −z，原點是浮筒底） | 細節 |
| `jp-launch-11m`、`jp-launch-9m`、`jp-cutter-9m`、`jp-cutter-9m-covered` | 內火艇、カッター，連艇架 | 細節 |
| `jp-radar-21`、`jp-radar-22`、`jp-radar-13` | 電探天線。掛在桅上的 13 號直接用桅的 `radar13` | 細節 |

「細節」＝船的 `detail/3.json` 到 `5.json`，一列一個，格式在 [format.md](format.md)。艇的長寬深、有沒有艙罩、帆布、艇架都是數字，要別的尺寸就複製資料夾改 `recipe`。

- 零件要用自己的顏色（例如飛機不是船的灰）：在 `packs/<包>/materials/` 加一個材質，`base` 寫漆色表的代號，再在零件的 `recipe.look` 寫「程式裡的顏色 → 材質」。漆色表那一色改了，用到的會自己重建。
- 砲塔的原點在旋轉部底面，往下帶 0.6 公尺砲座。背負式的高砲座，在 `blocks` 加一個圓柱接到甲板；要改零件自己的長度，寫 `recipe.barbH`。
- 做法相同、只差尺寸的砲塔（例如別的三聯裝）：複製一個零件資料夾，改 `recipe.shape` 的數字與 `guns`，不必寫程式。砲位和做出來的對不上，建置會停下來講是哪一根、差多少。
- 形狀真的不同（例如連裝砲塔）：在 `lib/parts/` 加一個函式、登記名字。新顏色要同時加進 `part.py` 的 `COLORS` 與 `recipe.mjs` 的 `LOOK`。
- 砲衣在 0 度的樣子跟著砲管轉。大和的檔有四個隨仰角變形的砲衣，管線自己做的船還沒有。

零件的高度寫 `"deck"` 時，管線照站位直線內插；船殼是平滑曲線，站位放太疏會差幾公分。
