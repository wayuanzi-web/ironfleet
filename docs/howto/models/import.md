# 從經典版匯入模型

單向：經典版 → 這裡。原檔不改，要改的都寫在 `patch.json`，換新版時重套一次。先照手冊1「怎麼讀經典版」把它放到 repo 以外的暫存資料夾。

## 第一次
1. `npm run import:classic -- look <檔.glb>`：看有哪些節點、多大、幾個三角形、什麼材質。
2. 建 `packs/<包>/models/<類>/<代號>/`，寫 `spec.json`（`origin: "classic"`，漆色烤在頂點顏色的加 `flags.vertexPaint`）、`refs.json`、`patch.json`。照抄範例：[大和](../../../tools/check/models/classic/yamato.patch.json)、[零戰](../../../tools/check/models/classic/zero.patch.json)。
3. `npm run import:classic -- 代號 --from <經典版資料夾> --commit <提交>`：抓原檔存成 `source.glb`（有近景、殘骸的存成 `source-close.glb`、`source-wreck.glb`），登記來源與提交編號。
4. 寫 `units/<代號>/` 的 `zones.src.json`（船再加 `sink.src.json`），跑 `npm run models -- write 代號`。

## 修補能做什麼
| `do` | 做什麼 |
|---|---|
| `rename`、`drop`、`extras` | 改名、拿掉、改附加資料 |
| `split` | 拆開。`by: "material"` 照材質；`by: "plane"` 用平面切，切口自動封起來 |
| `merge` | 併成一片 |
| `joint` | 補轉軸、範圍、速度 |
| `anchors` | 補分區、火煙點、眼睛、掛點、切面 |
| `material` | 改材質 |
| `part` | 砲座換成零件庫那一份，寫法看下一節 |
| `include` | 從另一個模型借節點（瑞鶴借翔鶴） |

每一步都要有 `why`（為什麼）和 `expect`（那個節點當時的位置、外框、三角形數）。做不到的寫一支 `tools/models/patches/<代號>.mjs`。

## 換砲座：`part`
```json
{ "do": "part", "part": "aa25-type96", "swap": "aa25t", "why": "舊的三聯裝太粗" }
{ "do": "part", "part": "aa25-single", "mounts": [{ "id": "aa7" }], "why": "只換這一座" }
```
- `swap`：用到那一種舊原型的砲座全部換。`mounts`：只換指名的幾座；沒寫 `at`、`yaw`、`zone` 就留原來的。新的代號一定要寫 `at`，算新加一座。兩種可以同一步寫。
- 沒指名的砲座一座都不會動。沒有砲座在用的舊原型會自動拿掉。
- 經典版的砲座沒有代號，匯入後固定叫 `aa1`、`aa2`…（防空）和 `ha1`…（高角砲），照原檔的順序。
- 有 `source-close.glb` 的，近景跟著換。舊砲如果另外畫在別的節點，寫進 `nodes`（平常版）、`closeNodes`（近景），一起拿掉。
- **不會換的**：遠距層與殘骸裡的砲是和船身烘成一片的，仍是舊砲（在 `spec.json` 寫 `flags.bakedParts`）；自己有轉軸的主砲塔不能用這一步，要用 `drop` 加自己做的節點。
- 代號找不到、原型沒人用、和原檔撞名，都會停下來並列出現有的。

## 砲已經畫在船身裡的船（陽炎）
陽炎的平常版整艘只有一片網格，5 座機砲、2 座主砲的形狀都在那一片裡；原檔另外有一張表記它們在哪，經典版只拿來算開火的位置。照抄範例：[陽炎](../../../tools/check/models/classic/kagero.patch.json)。
1. `spec.json` 的 `flags` 寫 `bakedMounts`（砲畫在船身裡）、`noHull`（船殼沒有獨立一片）、`vertexPaint`、`bakedParts`。
2. 不用補砲的網格，**也不可以去借別艘的**：借了每座砲會疊成兩份。有寫 `bakedMounts` 時檢查會擋；沒寫又去借，檢查看不出來，所以先寫 `bakedMounts`。
3. 位置、朝向照原檔的表寫進 `hull.json`；射界寫在 `zones.src.json` 的 `arcs`。大小由工具從砲座周圍的網格量，砲變大一樣判成約定變更。
4. 那片網格匯入時會搬到 `LOD0` 下一層，叫 `LOD0_m`。加接點不用管它；要切就對著 `LOD0_m` 切，不是 `LOD0`。

5. 甲板高（`"deck"`、分區上緣、`hull.json` 的 `outline`、自動量的 `sink.json`）照原檔自帶的甲板表 `layout.deck`，不照最高的東西；不然會量到煙囪和天線。原檔沒有這張表會停下來，用 `extras` 對 `LOD0` 補：`{"layout": {"deck": [[前後位置, 甲板高], …]}}`。`sink.json` 的 `deckMap` 仍是每一格最高的一面，煙囪、桅杆都算，和其他船一樣。

還要動到砲的時候：
- **切成會轉的主砲**：`split`（`by: "plane"`）切出 `T1`，其餘的 `merge` 併回一片，再對 `T1` 做 `joint`。一個方塊要寫七塊：砲那一塊，加上它下、上、前、後、左、右。
- **換成零件庫的**：一樣先切出舊砲，再用 `part`，把切出來的那一塊寫進 `nodes` 一起拿掉。沒切就換會停下來。
- 整串步驟的例子在 `tools/check/models/gallery.test.mjs`「整艘一片網格的陽炎」。方塊是照平面切的，會切到伸進來的欄杆、絞盤，切完要看圖。

檢查報「沒有原型 part_…」時，先打開圖看砲在不在，再決定是上面這一種，還是真的少了。**匯入的每一艘都要打開展示頁，和原檔並排看過**；0 項錯誤不代表畫面對。

## 匯入的船不能當母檔
`spec.json` 的 `extends`、`hullFrom` 都要指到自己做的骨架。指到匯入的船會停下來（由 1-4a 補）。瑞鶴那種「大半和翔鶴一樣」的，現在用 `include` 借節點，不要用 `extends`。

## 經典版改了，怎麼換
再跑一次第 3 步，給新的提交編號。原檔的節點和 `expect` 差超過 5 公分或 2%，就停下來，把對不上的一次列完，**原檔與修補都不動**。看過差異、確認修補還對，跑 `npm run import:classic -- 代號 --accept`，再匯入一次。

## 工具會自動做的
材質名換成固定的八種（對照在 `names.json`）、兩組 UV 對調成新規格、砲塔補轉軸與砲口、沒有頂點顏色的補接觸陰影（整艘有、只有一兩片沒有的，補成不改變顏色的值）、近景裡掛著網格又有子節點的拆成兩層、整艘一片的網格往下搬一層、貼圖拆出來、最後才壓縮。

## 踩過的坑
- 經典版的材質 `vc`、`gold` 是把漆色寫在頂點顏色，不能當磨損用。
- 切割要一刀切完就封一次；一次切兩刀，角落的缺口接不起來。
- 用平面切會多一些三角形：零戰切五塊從 13,572 變 15,394（多 13%）。要少，就挑面少的地方切。
