# 從經典版匯入模型

單向：經典版 → 這裡。原檔不改，要改的都寫在 `patch.json`，換新版時重套一次。先照手冊1「怎麼讀經典版」把它放到 repo 以外的暫存資料夾。

## 第一次
1. `npm run import:classic -- look <檔.glb>`：看有哪些節點、多大、幾個三角形、什麼材質。加 `--lumps <節點> [--near x,y,z,半徑]` 會列出那個節點裡互不相連的塊。
2. 建 `packs/<包>/models/<類>/<代號>/`，寫 `spec.json`（`origin: "classic"`，漆色烤在頂點顏色的加 `flags.vertexPaint`）、`refs.json`、`patch.json`。照抄範例：[大和](../../../tools/check/models/classic/yamato.patch.json)、[零戰](../../../tools/check/models/classic/zero.patch.json)。
3. `npm run import:classic -- 代號 --from <經典版資料夾> --commit <提交>`：抓原檔存成 `source.glb`（有近景、殘骸的存成 `source-close.glb`、`source-wreck.glb`），登記來源與提交編號。
4. 寫 `units/<代號>/` 的 `zones.src.json`（船再加 `sink.src.json`），跑 `npm run models -- write 代號`。

## 修補能做什麼
| `do` | 做什麼 |
|---|---|
| `rename`、`drop`、`extras` | 改名、拿掉、改附加資料 |
| `split` | 拆開。`by: "material"` 照材質；`by: "lump"` 整塊挑（先試這個，寫法看下面）；`by: "plane"` 用平面切，切口自動封起來 |
| `merge` | 併成一片 |
| `joint` | 補轉軸、範圍、速度。往後滑的（座艙罩）加 `"slide": true`：`axis` 是滑的方向，`min`、`max` 是公尺，0＝原檔的位置 |
| `unmount` | 從擺放表拿掉砲座：`"ids": ["ha1"]`。主砲切出來自己會轉以後，表裡那一筆就是重複的。其餘代號不變 |
| `anchors` | 補分區、火煙點、眼睛、掛點、切面 |
| `material` | 改材質 |
| `part` | 砲座換成零件庫那一份，寫法看下一節 |
| `include` | 從另一個模型借節點（瑞鶴借翔鶴）。遠距層不用借，自己用 `far` 做 |
| `far` | 遠距層照 `LOD0` 重做，寫法看下面 |
| `move` | 整個節點搬幾公尺：`"by": [0, 0, -0.5]`。只搬網格，接點不動；要搬其中一塊，先用 `split` 整塊挑出來 |

每一步都要有 `why`（為什麼）和 `expect`（那個節點當時的位置、外框、三角形數）。做不到的寫一支 `tools/models/patches/<代號>.mjs`；它在全部步驟套完以後才跑。

`steps` 外面可以寫 `groundY`：停在地面或甲板時，原點離地多高（公尺）。飛機要停在地上以前要寫。

### 整塊挑：`split` 的 `by: "lump"`
```json
{ "do": "split", "node": "LOD0_m", "by": "lump", "why": "艦首主砲",
  "into": { "T1": [ {"x": [-1.95, 1.95], "y": [7.6, 12], "z": [-49.2, -38.1]}, {"x": [-1.95, 1.95], "y": [7, 12], "z": [-43.2, -38.1]} ] } }
```
一片網格裡，沒有共用頂點的就是不同塊：砲塔、砲管、絞盤各是一塊。**整塊都在其中一個方塊裡**才挑；一個名字可以寫好幾個方塊，沒寫的方向不限。沒挑到的留在原來那個節點。不會切到別的東西，三角形一個都不多。要的東西和船身連成一塊時才用平面切。

### 遠距層重做：`far`
```json
{ "do": "far", "lods": [22000, 4400], "why": "經典版的最遠層減過頭" }
{ "do": "far", "lods": [5000, 1800], "one": true, "why": "會很多艘一起擺，最遠層要一次畫完" }
```
經典版的遠距層多半減過頭（翔鶴的船身只剩 5 個三角形）。匯入的模型都建議寫這一步，不用 `expect`；寫在第幾步都一樣，全部步驟做完才做，原檔的 `LOD1`、`LOD2`… 全部換掉，換過的砲也會跟著進去。
- `lods`：每一層幾個三角形，由多到少。試過可以用的：戰艦 `[22000, 4400]`、航母 `[16000, 4400]`、驅逐艦 `[5000, 1800]`、零戰 `[4500, 2000, 1000]`、F/A-18E `[10000, 3500, 2000]`。
- `one`：最遠一層只留一種材質，貼圖的顏色照位置取平均。驅逐艦、飛機、戰車這些會很多份一起擺的要寫。
- 做完跑 `npm run models -- inspect 代號`，每一層會列出側影和 `LOD0` 重疊幾成；不夠就加三角形。再跑 `npm run models -- gallery --shots 代號` 看 `-layers` 那一張：由上到下是每一層，同樣距離並排。
- 自己做的模型（`params.json` 的 `lods`）用同一套，不用另外寫。

## 換砲座：`part`
```json
{ "do": "part", "part": "aa25-type96", "swap": "aa25t", "why": "舊的三聯裝太粗" }
{ "do": "part", "part": "aa25-single", "mounts": [{ "id": "aa7" }], "why": "只換這一座" }
```
- **高度自動對**：零件庫的原點在座底，原檔的不一定（陽炎記的是耳軸）。沒寫 `at` 的，會在舊砲的範圍上下 0.5 公尺內找甲板，把新砲放上去；和原來差 5 公分內就不動。找不到甲板、找不到舊砲、零件自己的原點不在座底，都會停下來：看圖確認後替它寫 `at`，寫了就照寫的。近景用平常版的高度。
- `swap`：用到那一種舊原型的砲座全部換。`mounts`：只換指名的幾座；沒寫 `at`、`yaw`、`zone` 就留原來的。新的代號一定要寫 `at`，算新加一座。兩種可以同一步寫。
- 沒指名的砲座一座都不會動。沒有砲座在用的舊原型會自動拿掉。
- 經典版的砲座沒有代號，匯入後固定叫 `aa1`、`aa2`…（防空）和 `ha1`…（高角砲），照原檔的順序。
- 有 `source-close.glb` 的，近景跟著換。舊砲如果另外畫在別的節點，寫進 `nodes`（平常版）、`closeNodes`（近景），一起拿掉。
- **不會換的**：殘骸裡的砲是和船身烘成一片的，仍是舊砲（在 `spec.json` 寫 `flags.bakedParts`）；遠距層沒寫 `far` 的也是；自己有轉軸的主砲塔不能用這一步，要用 `drop` 加自己做的節點。
- 代號找不到、原型沒人用、和原檔撞名，都會停下來並列出現有的。

## 砲已經畫在船身裡的船（陽炎）
陽炎的平常版整艘只有一片網格，5 座機砲、2 座主砲的形狀都在那一片裡；原檔另外有一張表記它們在哪，經典版只拿來算開火的位置。照抄範例：[陽炎](../../../tools/check/models/classic/kagero.patch.json)。
1. `spec.json` 的 `flags` 寫 `bakedMounts`（砲畫在船身裡）、`noHull`（船殼沒有獨立一片）、`vertexPaint`、`bakedParts`。
2. 不用補砲的網格，**也不可以去借別艘的**：借了每座砲會疊成兩份。有寫 `bakedMounts` 時檢查會擋；沒寫又去借，檢查看不出來，所以先寫 `bakedMounts`。
3. 位置、朝向照原檔的表寫進 `hull.json`；射界寫在 `zones.src.json` 的 `arcs`。大小由工具從砲座周圍的網格量，砲變大一樣判成約定變更。
4. 那片網格匯入時會搬到 `LOD0` 下一層，叫 `LOD0_m`。加接點不用管它；要切就對著 `LOD0_m` 切，不是 `LOD0`。
5. 甲板高（`"deck"`、分區上緣、`hull.json` 的 `outline`、自動量的 `sink.json`）照原檔自帶的甲板表 `layout.deck`，不照最高的東西；不然會量到煙囪和天線。原檔沒有這張表會停下來，用 `extras` 對 `LOD0` 補，寫在 `set` 裡：`"set": {"layout": {"deck": [[前後位置, 甲板高], …]}}`。**`layout` 是整格換掉的**：原檔的 `layout` 本來就有別的東西（現代航母有 `deckY`、`island`）時，要連那些一起抄進去，不然就不見了。`sink.json` 的 `deckMap` 仍是每一格最高的一面，煙囪、桅杆都算，和其他船一樣。

還要動到砲的時候：
- **切成會轉的主砲**：`split`（`by: "lump"`）挑出 `T1` → `joint` 給轉軸 → `anchors` 的 `muzzles` 補砲口（寫了 `joint` 時，`at` 從轉軸算起，不是全船座標）→ `unmount` 拿掉重複的 `ha1`。
- **換成零件庫的**：一樣先切出舊砲，再用 `part`，把切出來的那一塊寫進 `nodes` 一起拿掉。沒切就換會停下來。砲座的墩子可以留著，新砲會坐在墩子上。
- 整串步驟的例子在 `tools/check/models/import2.test.mjs`「整塊挑」與「高度自動坐在甲板上」。用平面切的例子在 `gallery.test.mjs`「整艘一片網格的陽炎」，它會切到伸進來的絞盤。切完都要看圖。

檢查報「沒有原型 part_…」時，先打開圖看砲在不在，再決定是上面這一種，還是真的少了。**匯入的每一艘都要打開展示頁，和原檔並排看過**；0 項錯誤不代表畫面對。

## 近景：匯入的，或由平常版加細
有兩種來法，**寫法一樣**：在 `tools/models/patches/<代號>.mjs` 匯出 `close`。沒寫就不跑。

```js
import { meshOf } from '../lib/mesh.mjs';
import { shapes } from '../lib/geom.mjs';
export function close(d, { find, state, expect, from }) {
  const soups = [...shapes([{ shape: 'box', mat: 'paint', lib: 'steel-deck', at: [6, 15.5, -20], size: [1.4, 0.7, 3] }]).values()];
  find(d, 'CLOSE').addChild(d.createNode('ammo-cart').setMesh(meshOf(d, 'ammo-cart', soups)));
}
```
| `from` | 什麼時候 | `d` 是什麼 |
|---|---|---|
| `'import'` | 有 `source-close.glb`（大和） | 匯入的近景，零件已經換好 |
| `'copy'` | 沒有那個檔（翔鶴、瑞鶴） | 修補全部套完的平常版複製一份；用到零件庫的砲與零件，自動換成比較細的那一份 |

- 兩種的根節點都叫 `CLOSE`，砲塔、接點的名字和平常版相同。形狀清單的寫法見 [format.md](format.md)「形狀清單」。
- 新加的網格要有法線（`meshOf` 會做）；貼圖座標、接觸陰影自動補。漆色烤在頂點顏色的船（`vertexPaint`），新加的顏色用材質的底色，或自己寫 `COLOR_0`；不要拿原檔的 `paint` 來用，會是白的。
- 掛在 `CLOSE` 底下的，名字隨便取，出貨時照材質併進 `fine`。掛在會動的零件底下的（砲塔上的梯子）併進那個零件，跟著轉。不能掛在別的節點底下。
- **接點、轉軸不可以動**。做完會和平常版比，差一個就擋。
- 母檔有寫、差分沒寫時，差分也會跑母檔的。

### 匯入的近景：接點自動照平常版
有 `source-close.glb` 的船（大和），平常版的 `steps` 做完以後，分區、火煙點、切面、眼睛、砲口、轉軸、射界、砲座表一律從平常版抄到近景，**逐字相同，不用另外寫**。近景的網格留在原地。

近景自己的網格要切改時，在 `patch.json`（和 `steps` 同一層）寫 `closeSteps`，步驟和 `steps` 一樣：
```json
"closeSteps": [
  { "do": "split", "node": "hull", "by": "lump", "why": "舵與螺旋槳要會動", "into": { "rud1": [ {"x": [-1, 1], "y": [-9, -2], "z": [121.6, 127.4]} ] } },
  { "do": "split", "node": "fine", "by": "lump", "why": "這盞燈飄在半空", "into": { "lamp": [ {"y": [30, 32], "z": [-9, -7]} ] } },
  { "do": "move", "node": "lamp", "by": [0, -0.4, 0], "why": "放回平台上" }
]
```
- 平常版多了會動的零件，近景就要切出**同名**的一塊，轉軸自動照平常版；沒切會停下來，列出少了哪幾個。
- 近景的船身是一整片 `hull`：平常版 `steps` 切過的，近景要不要切看需要。拿掉懸空的小件：先 `split` 挑出來，再 `drop`。
- `closeSteps` 先做，接著才換砲、抄接點、跑 `close`、放細節零件。`expect` 先不寫，跑 `npm run import:classic -- 代號 --accept` 會填。
- 不能寫 `part`、`unmount`、`anchors`、`include`、`far`：換砲與接點寫在 `steps`，近景自動跟著做。

### 近景分段：`closeCuts`
```json
"closeCuts": [-42, 28]
```
寫在 `patch.json`（和 `steps` 同一層）；自己做的船寫在 `params.json`。數字是船的前後位置（公尺），由船頭往船尾。手機一次只載看得到的那一段，其他段用平常版補。
- **切在哪**：讓每一段大小差不多，避開砲塔下面。大和 `[-42, 28]`：三段是 1.7、2.3、2.1 MB（原來整艘 5.5 MB）；翔鶴型試過 `[-45, 35]`。`npm run models -- inspect 代號` 會列出每一段多大。
- 船身、上層這些不會動的用平面切開，兩邊共用同一條邊，看不到縫。砲塔、砲座、接點、旗、纜線整個算在一段，不會切開。
- 接點不變；建的時候把各段拼回來和平常版比。
- 平常版也在同一個地方切（只多切口的三角形，看起來一樣），才補得起來。
- 展示頁看只載一段的樣子：`window.gallery.set({ view: 'near', seg: 'B' })`。

## 細節零件：`detail/3.json`～`5.json`
匯入的船也能用，不必是差分。寫法和自己做的一樣（[format.md](format.md)），修補全部套完才放，`"deck"` 從切好的船殼量。
- 第 3、4 級平常版與近景都有；**第 5 級只在近景**，所以要先有近景：有 `source-close.glb`，或匯出 `close`（可以是空的函式）。都沒有會停下來。
- 較高的層寫同代號，近景用細的，平常版仍用原來那一個。

## 匯入的船當母檔：做年代版本
同一艘船的另一個年份，不複製原檔。新資料夾放三個檔：
1. `spec.json`：`"extends": "shokaku-1944-06"`、`"origin": "classic"`，`flags` 要有母檔的每一個（用同一個原檔），`parts` 寫這次用到的零件。
2. `refs.json`：這個年份自己的依據；`source.classic` 照母檔的抄。
3. `variant.json`：和母檔差在哪。

```json
{
  "remove": ["aa19", "zone:hangar"],
  "replace": { "aa3": "part:jp-25mm-triple" },
  "move": { "aa7": [0, 0, -3] },
  "add": [{ "to": "mounts", "id": "aa30", "part": "jp-25mm-triple", "at": [0, "deck", -112] }],
  "steps": [{ "do": "drop", "node": "…", "why": "…", "expect": {} }]
}
```
- 順序：母檔的 `patch.json` → `remove`、`replace`、`move`、`add` → `steps` → `tools/models/patches/<代號>.mjs`（有寫才跑）。
- 可以指名的：砲座（`aa1`、`ha1`…）、會轉的砲塔（`T1`…）、這次或上一層差分加的零件；`remove` 還可以寫 `zone:…`、`point:…`。代號寫錯會列出現有的砲座。
- `add` 的 `to`：`mounts` 砲座、`turrets` 會轉的砲塔，不寫就是細節零件。`detail/3.json`～`5.json` 也能用；第 5 級的只放近景，母檔沒有近景就寫在第 4 級。
- `steps` 和 `patch.json` 的步驟一樣，拿來改船身。`expect` 先不寫，跑一次會印出現在的值，看過圖再填進去。母檔改了，對不上就會停。
- 母檔有近景（大和）時，砲座與零件自動跟著換；`steps` 切改到網格的，近景要做什麼另外寫在 `closeSteps`，不用改就寫 `[]`。
- 砲畫在船身裡的（陽炎）：不能只寫 `remove`、`replace`、`move`，圖上的砲不會動。在 `steps` 用 `split` 切出來再換或拿掉。新加的砲不受限。
- 不能寫 `params`（沒有骨架參數）。`hullFrom` 不能指到匯入的船。差分最多疊兩層。
- **殘骸仍是母檔的樣子**：砲和船身烘成一片，加減的東西看不出來。遠距層也是，除非母檔寫了 `far`：那就照差分改過的樣子重做。差分的 `steps` 也可以自己寫一步 `far` 換面數。

瑞鶴那種「有自己的原檔、只是船身和翔鶴同一副」的，照舊在 `patch.json` 用 `include` 借節點。

## 程式算出來的模型（人形）
經典版的人不是模型檔，是一支程式每次現算的。做法一樣是固定提交編號、一行指令，只是中間多一支**產生程式**：
1. 產生程式放 `tools/models/make/<代號>.mjs`（內容包裡不可以放程式），匯出一個函式 `({ read, with }) → { doc, clips, note }`。`read('路徑')` 讀的是固定那個提交裡的檔；`doc` 是 glTF 文件，`clips` 是骨架與動作（格式見 [format.md](format.md#clipsjson)）。照抄 `crew.mjs`。
2. `patch.json` 的 `from` 寫 `{"file": "tools/crew/p2_body.js", "commit": "…", "make": "crew"}`，後面的指令和匯入一樣：`npm run import:classic -- 代號 --from <經典版資料夾>` 寫出 `source.glb`、`clips.json`，再跑 `npm run models -- write 代號`、`node tools/check/licenses.js add`。
3. `from.made` 是工具寫的，記產生當時的程式。之後改了產生程式卻沒重跑，檢查會擋。

**同一支程式做不同的人**：另開一個模型資料夾，在 `from.with` 寫要換什麼，不要複製程式。`crew` 收兩格：
- `colors`：`{"jacket": [0.6, 0.6, 0.55], "trousers": […]}`，部位名見 `clips.json` 的 `parts`，數字是線性的紅綠藍（0–1）。
- `drop`：不要的東西，`["helmet", "lifevest"]` 或 `"cap"`，三角形真的拿掉。

新的資料夾也要有自己的 `checks.json`（類別 `person`、最遠層側影的放行，照抄 `crew-sea`）。試過一次白色作業服、不戴鐵帽、不穿救生衣，展示頁看過。**看動作**：展示頁選了有動作的模型，會多一排「動作」，選一個、拉時間；驗收圖用 `{"clip": "run", "time": 0.6}`。

## 經典版改了，怎麼換
再跑一次第 3 步，給新的提交編號。原檔的節點和 `expect` 差超過 5 公分或 2%，就停下來，把對不上的一次列完，**原檔與修補都不動**。看過差異、確認修補還對，跑 `npm run import:classic -- 代號 --accept`，再匯入一次。`include` 的節點在別的模型裡，沒有 `expect`，會跳過。

## 工具會自動做的
材質名換成固定的八種（對照在 `names.json`）、兩組 UV 對調成新規格、砲塔補轉軸與砲口、沒有頂點顏色的補接觸陰影（整艘有、只有一兩片沒有的，補成不改變顏色的值）、近景裡掛著網格又有子節點的拆成兩層、整艘一片的網格往下搬一層、貼圖拆出來、最後才壓縮。

## 踩過的坑
- 經典版的材質 `vc`、`gold` 是把漆色寫在頂點顏色，不能當磨損用。
- 切割要一刀切完就封一次；一次切兩刀，角落的缺口接不起來。
- 用平面切會多一些三角形：零戰切五塊從 13,572 變 15,394（多 13%）。要少，就挑面少的地方切。
