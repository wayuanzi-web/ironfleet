# 用 Blender 腳本建的船：怎麼改、怎麼確定沒改壞

經典版的大和不是手拉的，是一支 Python 腳本照參數檔算出來的。這裡把它搬進來，分成共用工具、樣板、零件庫、細節四種東西，讓別的船也能用。

## 先裝
`tools/models/lib/setup-blender.sh` 會印出一個 python 的路徑，設成 `MODELS_PYTHON`。沒有裝的話，`npm run check:models` 會略過重建那一條，其他照跑。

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
| `warship.py`、`templates/warship.mjs` | 讓管線（`npm run models -- build`）用同一份船殼樣板 |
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

船自己的資料在 `packs/<包>/models/sea/<代號>/`：`params.json`（標準格式：站位與船殼）、`ship.json`（還沒換成標準格式的部分，每拆一步就少一些）、`zones.json`（每一片屬於哪個損傷分區）、`wreck.json`（殘骸）。

- 要用到船形的模組（`shade.bake`、`textures.paint`、`wreck.build`）都收一個 `s`，要有哪些欄位寫在函式開頭。
- 程式註解提到的 `tools/cine/…`、`docs/audit_yamato.md`、`index.html` 是經典版的檔，這裡沒有。
- 亂數只有一個種子，**依呼叫順序取用**。把段落搬到別的檔時，呼叫的先後不可以變，不然後面的零件全部會微微移位（比對工具會抓到）。

## 做一艘新的軍艦（船殼）
1. `spec.json` 的 `template` 寫 `warship`，`params.json` 寫 `stations` 與 `hull`。每一格的意思在 [format.md](format.md)。
2. `npm run models -- build 代號`，再用 `gallery --shots 代號` 看圖。要先有 `MODELS_PYTHON`；GitHub 的機器用到時自己裝。
3. 站位先放 10–15 個，艦首與艦艉放密一點；側面、平面各拿線圖疊一次再加 `bow`、`bulb` 這些細部。
4. 船殼樣板做不出想要的形狀，回報 25，不要在自己的船裡另寫一份。上層構造寫 `blocks`，砲用零件庫。

零件的高度寫 `"deck"` 時，管線照站位直線內插；船殼是平滑曲線，站位放太疏會差幾公分。
