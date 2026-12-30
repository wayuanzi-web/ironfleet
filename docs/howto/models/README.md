# 模型管線：怎麼做一個模型、改一個模型

給 21、22、23、24、26 用。格式的正本是程式 `tools/models/lib/format.mjs`，看不懂再翻 [format.md](format.md)。

## 三分鐘開始
```
npm ci --ignore-scripts            # 第一次
npm run models -- build 代號        # 建一個模型，沒變就用快取
npm run models -- write 代號        # 建好，並把 hull.json、sink.json、meta.json 寫回來源旁邊（要一起提交）
npm run models -- gallery --shots 代號   # 展示頁 out/25-gallery/，截圖 out/shots-models/
npm run models -- inspect 代號      # 看成品：哪裡懸空、哪裡穿過去、這一級還缺什麼
npm run check:models               # 交件前跑：測試＋規則＋重建比對＋變更把關
```
沒有模型可以看時，加 `--fake` 用測試的假船。展示頁要用小伺服器開（例如 `npx http-server out/25-gallery`），直接點檔案打不開。

用 Blender 腳本建的船（大和）看 [ship-script.md](ship-script.md)。螺旋槳機用樣板、只填參數，看 [plane-kit.md](plane-kit.md)。 日軍重巡（妙高型起）也是只填參數，看 [ship-kit.md](ship-kit.md)。 航空母艦（飛鷹起）看 [ship-carrier.md](ship-carrier.md)。 驅逐艦（秋月型起）看 [ship-destroyer.md](ship-destroyer.md)。

## 檔案放哪裡
| 要寫的 | 放哪 | 內容 |
|---|---|---|
| `spec.json` | `packs/<包>/models/<類>/<代號>/` | 等級、來源（自己做／經典版）、用到的零件與材質、母檔、改名、鎖版 |
| `params.json` | 同上 | 外形、可動零件、砲座、分區與所有接點、切面 |
| `detail/3.json`、`4.json`、`5.json` | 同上 | 各級加上去的細節零件，每一個都寫「是什麼、依據、可信度」。第 5 級的只出現在近景 |
| `variant.json` | 同上 | 差分：借母檔，只寫不同的地方 |
| `patch.json`、`source*.glb` | 同上 | 經典版匯入的修補清單與原檔，見 [import.md](import.md) |
| `refs.json` | 同上 | 作者、授權、年份、參考資料 |
| `zones.src.json`、`sink.src.json` | `packs/<包>/units/<代號>/` | 分區的耐久與後果；船的分艙、重量、彈藥庫 |
| `hull.json`、`sink.json`、`meta.json` | 產生的 | **不手改**，跑 `write` |

只有資料、沒有模型的兵器會擋。例外是測試用的假包：資料夾名稱 `_` 開頭，**而且** `pack.json` 寫 `"fake": true`，兩個都要。

`.glb` 成品、貼圖、截圖不進主線。`source*.glb` 是來源，才放主線。

## 改一處，處處更新
- 每個模型有一把**建置鑰匙**（來源＋零件＋材質代號＋母檔＋工具版本）。只有鑰匙變了的才重建。兵器的代號、資料夾、分區、沉沒來源、檢查程式變了，也不用舊的快取。
- `npm run models -- affected part:<包>.<代號>` 列出誰用到它。
- 改共用材質的貼圖、改漆色：模型不必重建。

## 三種變更（工具判，不是人說）
| 種類 | 什麼情況 | 會怎樣 |
|---|---|---|
| 外觀 | 接點與模擬資料完全相同 | 不擋，附前後對照圖 |
| 小改 | 位置或大小差在容許值內（10 公分，或那個零件長度的 1%，取小的），或多了新接點；`sink.json` 的 `cases`（沉沒情境）只有新增 | 不擋，列出來 |
| 約定 | 改名、拿掉、移動或**變大變小**超過容許值、轉向超過容許值、改耐久或後果、動到沉沒資料；**整個模型或整份兵器資料不見了** | **擋**，列出是哪幾艘、哪幾場 |

約定變更要放行，三件都要做到：
1. 還寫著舊名字（或還指著被刪掉的模型、兵器）的資料都改好，訊息會列出在哪一格。改名在 `spec.json` 寫 `renames: {"舊名": "新名"}`；搬到別的包在 `pack.json` 寫 `moved`，就不算刪掉。
2. 動到沉沒資料的，跑 `npm run models -- sinkcheck 代號`，用到它的每一場、每一種兵器、無雙關與開都重跑，寫進 `meta.json` 的 `sinkCheck`。沉沒物理（1-7）接上以前這一步跑不了，所以**動到沉沒資料的改動現在一律擋**。登記過以後，只改分區的耐久或裝甲、只加沉沒情境也算過期，要重跑；過期的主控簽了也不放行。
3. 主控看過比對結果，在合併請求內文寫一行 `主控看過：C-xxxxxxxx`。代碼由這次的改動算出來，再改就要重看。

規則（節點名稱、材質、船殼封閉、彈藥庫要有爆點…）的結果和模型一起存在快取裡，用快取時照樣會報；`write` 寫完也會說哪一條沒過。

## 鎖版
`spec.json` 寫 `libPin: "0.1.6"`，那個模型就一直用那一版工具建（從 git 歷史拿）。代價：共用的修改到不了它。`npm run models -- pins` 列出誰被鎖著；每次檢查的表最下面也會列。

## 改建模工具本身
改到會影響成品的程式（`key.mjs` 的 `CODE` 那一串），要跑 `npm run models -- version` 升版，全部模型會重建。忘了升會被擋。換 `sharp`、`meshoptimizer`、`@gltf-transform/*` 的版本也一樣，產物會變。

## 自動流程做什麼（`check.yml` 的 `models`）
重建 → 檢查 → 建展示頁 → 受影響的模型拍圖（8 個角度、近景、三級受損、改前改後）→ 圖放 `shots` 分支的 `models-pr<編號>/`，表貼在合併請求。看圖：
```
git fetch --depth 1 origin shots && git archive FETCH_HEAD models-pr12 | tar x -C <暫存資料夾>
```
合併後，主線有 `check:publish` 而且掃過，才把產物放上公開網站的 `assets/` 和 `preview/25-gallery/`；只新增，不覆寫、不刪。

## 節點與材質名稱
只准用 `tools/models/lib/names.json` 上的。要加名字：加進那個檔，只加不改。
- 會轉的節點自己不掛網格，網格掛在下一層的 `<名字>_m`。掛在自己身上，壓縮時轉軸會跑掉。
- 船殼一定要是獨立、封閉的 `hull`，沉沒剖切才切得到。

## 成品的檢查
懸空零件、飛機斷開後懸空、可動件、遠距層、線圖、接點、共用的砲、規格、大量擺放、等級登記，寫在 [inspect.md](inspect.md)。做的時候跑 `npm run models -- inspect 代號`。
