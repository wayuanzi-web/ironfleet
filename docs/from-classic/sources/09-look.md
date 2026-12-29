# 從經典版搬來的東西（09 材質與船體細件，1-6d）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫、D 搬數值。全部來自 `index.html`。

| 新檔 | 經典版的哪一段 | 方式 |
|---|---|---|
| `engine/base/look/curve.js` | `CINE` 的色調曲線 | B：算式照抄，曝光改成配現在的光 |
| `engine/base/look/materials.js` | `skinMat` 與各艦的材質設定 | D：金屬度、粗糙度、清漆、反射的數字 |
| `engine/base/look/glsl.js` 的船殼、甲板、上層結構 | 三艘船各自的著色器（`shipLook`、`DDK`、`FLT`） | C：合成一套；每一型不同的地方改成外面給的設定 |
| `engine/base/look/glsl.js` 的旗 | `FLAG` | B |
| `engine/base/look/glsl.js` 的蒙皮接縫 | `panelNormal` | C：原本先算一張法線圖，改成畫的時候算，省一張貼圖 |
| `engine/base/look/fleet.js` 的白沫 | `foamGeo`、`foamMesh` | B：一艘一次繪製改成全部的船一次 |
| `engine/base/look/fleet.js` 的煙 | `SMK` | B：同上；雜訊換成自己的 |
| `engine/base/look/wires.js` | 天線那一段 | C：改成會自己轉向鏡頭的細帶子，顏色與變淡的距離照抄 |
| `engine/base/look/env.js` | 反射用的小天空 | C |

這次新寫的：每一台自己的受損（`marks.js`）與三級受損的樣子、甲板接觸陰影（`body.js` 從模型量）、共用雜訊、三檔。

沒有搬任何貼圖或模型檔。
