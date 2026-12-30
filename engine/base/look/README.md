# engine/base/look：外觀

烤漆、金屬、玻璃、鏽與焊縫、甲板接觸陰影、旗、天線、尾流、煙囪煙、三級受損。規則全寫在**材質名稱**上，不認得任何一型；受損只讀快照，不寫回。

## 怎麼接
```js
import { openBase } from '../index.js';
import { makeLook } from './index.js';
const look = makeLook({
  body: id => hull[id],      // 這一型的 hull.json：分區、甲板、尺寸
  lib: id => shared[id],     // 共用材質：配方（color）加貼圖清單（tex）
  notes: id => undefined,    // 這一型的外觀設定，蓋過 hull.json 的 look
  wind: () => ({ x, y, z }), // 公尺／秒，旗與煙跟著它
});
const base = openBase({ ..., look });
```
清單要併進 `flags.vertexPaint`，不然頂點上了漆的模型會變白。沒給 `body` 也畫得出來，少的是靠位置才知道的東西（分區受損、甲板陰影、尾流、煙）。

## 名字 → 樣子
`materials.js` 一張表。模型檔的材質只用八種名字：`hull deck paint metal glass rubber canvas emissive`；附加資料 `from`（原本叫什麼）認得的再蓋一次。有甲板資料的走 `ship`，其他走 `other`。不認得的當漆面，並在 `note('look-name')` 列出來。要換全場的漆面，改這張表一格。

**一型自己的設定**（`LookNotes`，在 `body.js`）：`grime` 鏽、`seams` 焊縫、`deck` 鋪什麼、`deckTint`、`windows`、`ports` 舷窗、`steelEnds`、`joint`、`cable`、`soot`。全部可以不寫。

## 受損
- 畫面上的程度＝那一個分區掉了幾成（`1 − hpFrac`，`destroyed` 算 1）。三級的門檻是 .35、.7、1：掉漆露鏽 → 大片燒黑 → 破洞；`fire` 讓燒黑的地方悶著紅光。
- 每一台在一張共用的圖裡有自己一格（`marks.js`，128 格、一秒最多重畫十次），所以幾台都是同一次繪製。格子用完的退成整台一起變髒。
- 這裡只畫貼在表面上的。火焰、爆炸、水花由特效線做；會掉的零件見下一節。

## 會掉的零件
`hull.json` 的 `drops` 寫了什麼時候掉、掉哪幾個節點（`nodes`）與小砲（`mounts`）。`shed.js` 每一格照快照裡那一區壞到幾成現算，問的是特效線同一個 `fallen()`，所以效果開始演的那一格，船上那一件就不畫了。
- **不記「掉過沒有」**：時間倒回會再出現；讀存檔以後第一格就對，存檔不用多記東西。
- 節點掉了，掛在它底下的一起不畫。平常層、近景、換層溶接、影子、小窗、沉沒中的切開版與沉沒版都一樣。天線有一頭綁在那一件的外框裡，也跟著不見。
- 別的畫法要用：`look.off(id, 單位)` 回傳現在不畫的名字（沒有就是 `null`），交給 `herd.put()` 的最後一格。
- 遠距層併成一片，掉了也看不出來。掉下來的那一塊由特效畫成鋼板，不是原來那個零件。

## 尾流與煙
全場的船一起畫，白沫一次、煙一次，最多 64 艘（近的先）。`makeLook({ parts: { smoke: false } })` 或執行時改 `look.fleet.parts` 就讓給別人畫。海面的浪從 `world.shared` 拿，沒有就當平的。

## 三檔
預設全開。執行時改 `look.level(0–2)`，不重編著色器。

| | 省（0） | 標準（1） | 精緻、不限、自動（2） |
|---|---|---|---|
| 漆色、整體明暗、受損、旗、尾流 | 有 | 有 | 有 |
| 鏽、焊縫、舷窗、甲板木紋的細節 | 關 | 有 | 有 |
| 頂點上的接觸陰影與髒污 | 關 | 有 | 有 |
| 蒙皮接縫與漆面凹凸 | 關 | 有 | 有 |
| 清漆那一層反光（開場時決定） | 關 | 有 | 有 |
| 艦橋大窗透明（開場時決定） | 不透明的深色 | 有 | 有 |
| 每艘的煙 | 16 團 | 16 團 | 26 團 |
| 影子、貼圖尺寸 | 底座的畫質表管 | 同左 | 同左 |

## 檔案
`index.js` 入口｜`materials.js` 材質表｜`dress.js` 把一片材質換上樣子｜`glsl.js` 表面細節｜`body.js` 身體資料與甲板陰影｜`marks.js` 每一台的受損｜`fleet.js` 尾流與煙｜`wires.js` 天線｜`env.js` 反射｜`curve.js` 色調曲線｜`noise.js` 共用雜訊

## 坑
- 開了 `look`，全場的色調曲線一起換（`curve.js`），天與海也跟著變；不要就給 `curve: false`。
- `look.fleet`、`look.env` 要等 `openBase` 開好才有。
- 甲板陰影每一型一張、約 0.3 MB，留到底座關掉。
- 頂點要在傳上顯示卡以前讀，所以量甲板的事放在 `shape()`，不能放到畫的時候。

## 測試
`node --test test/base/look.test.mjs test/base/look-browser.test.mjs`
