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
| `part` | 換成零件庫那一份 |
| `include` | 從另一個模型借節點（瑞鶴借翔鶴） |

每一步都要有 `why`（為什麼）和 `expect`（那個節點當時的位置、外框、三角形數）。做不到的寫一支 `tools/models/patches/<代號>.mjs`。

## 經典版改了，怎麼換
再跑一次第 3 步，給新的提交編號。原檔的節點和 `expect` 差超過 5 公分或 2%，就停下來，把對不上的一次列完，**原檔與修補都不動**。看過差異、確認修補還對，跑 `npm run import:classic -- 代號 --accept`，再匯入一次。

## 工具會自動做的
材質名換成固定的八種（對照在 `names.json`）、兩組 UV 對調成新規格、砲塔補轉軸與砲口、沒有頂點顏色的補接觸陰影、貼圖拆出來、最後才壓縮。

## 踩過的坑
- 經典版的材質 `vc`、`gold` 是把漆色寫在頂點顏色，不能當磨損用。
- 切割要一刀切完就封一次；一次切兩刀，角落的缺口接不起來。
- 用平面切會多一些三角形：零戰切五塊從 13,572 變 15,394（多 13%）。要少，就挑面少的地方切。
