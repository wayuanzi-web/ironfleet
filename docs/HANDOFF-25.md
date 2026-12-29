# 25 交接：1-4 模型管線與共用材質（2026-12-29）

怎麼用看 [docs/howto/models/README.md](howto/models/README.md)。

## 做到哪
- 參數檔 → 模型 → 壓縮成品 → `hull.json`、`sink.json`、`meta.json` → 展示頁與截圖，整條跑得通（用測試的假船）。
- 經典版匯入：大和、零戰各兩個歷史版本重跑過。整套匯入再畫出來，和原檔比，大和每個角度差不到 0.2%、零戰不到 0.8%（多了接觸陰影）。
- 三種變更把關、改一處處處更新、鎖版、共用材質 13 種、漆色 18 種。
- repo 裡**還沒有真的模型**：1-4 只交工具，模型是 1-5 起的工作。

## 為什麼這樣做
- 判定變更時自己讀 git 裡合併前的 `hull.json` 等，不靠人說；放行的代碼由改動內容算出來，改動再變就失效。
- 沒裝套件也能跑的測試叫 `*.test.js`（`npm run check` 會跑），要套件或瀏覽器的叫 `*.test.mjs`（`npm run check:models` 才跑）。
- `package.json` 加了開發用套件與四個指令（`check:models`、`models`、`import:classic`、`assets:get`），版本全部鎖死。遊戲本身不會載到它們。

## 坑
- 掛著網格的節點，壓縮會改它的位置。會轉的節點一定要把網格放下一層（工具會檢查，匯入器會自動改）。
- 壓縮前要把沒人用的資料清乾淨，不然檔案會大一倍。
- 大和用 Blender 重建：在對話線的機器和經典版逐位元相同；GitHub 的機器會差幾百個位元組。所以比的是清單與三角形，不比位元組。
- 1-4 之前的分支 `line/25-pipeline` 有一筆提交會被紅線掃描擋，已經棄用，改用 `line/25-models`。請 00 有空刪掉它。

## 還沒做到、要等別人的
| 事 | 等誰 |
|---|---|
| 約定變更動到沉沒資料時自動重跑每一場。現在的流程、哪幾格要跑、結果怎麼並排都做好、用假的程式測過；真的要跑的物理還沒有，所以先一律擋 | 03／07 的 1-7：交出 `engine/ship/flood/accept.mjs`，輸出 `run({hull, sink, campaign, scene, arms, rampage}) → {class, sec}` |
| 展示頁公開。推送程式寫好了，主線有 `check:publish` 才會動；用 0-9 的初稿掃過會過 | 08 的 0-9。另外請它的 `licenses.js` 多讀 `out/licenses.json`（格式一樣，由管線產生），不然會說產物沒登記授權 |
| KTX2、記憶體在真手機上的樣子 | 有真手機可量的時候 |

## 請 00 補（`tools/build/changes.js`，我不能改）
`models` 那條規則現在漏掉這些，改到時 `models` 工作不會跑：
- `packs/*/units/`（改了耐久沒重產 `hull.json` 會漏抓）、`packs/*/campaigns/`（還寫著舊接點名）
- `tools/check/models/`、`package.json`、`package-lock.json`

## 請 0-5b、0-5d 對一下（資料格式和設計書二初稿不同的地方）
已經照初稿改的：分區 `kind`、`effects` 的字、分面裝甲、`chain` 不准繞圈、`id`、`from`、`floodT`、`capsizeDeg`、`holdSec`。
還不同的，我的建議都是「照管線現在的」，因為搬物理要用到：
1. `sink.json`：初稿的 `bays` 只有一格 `inner`；物理要的是「和哪幾個艙相鄰」，所以叫 `compartments`，用 `to`（清單），另有容積 `volM3`、中心 `xM`、滿載 `capT`。
2. 舷側寫 `C`、`P`、`S`；初稿寫 `center`、`port`、`starboard`。
3. `massT`、`beamWlM`；初稿叫 `displacementT`、`beamM`（水線寬和全寬在航母上差很多，名字要分得出來）。
4. `magazines` 記前後範圍與哪一座砲塔（`z0`、`z1`、`turret`、`tons`）；初稿只有一個位置 `z` 和公斤。
5. `deckMap` 是一張高度圖；初稿 `deckH` 是一條線（甲板室擋不擋得到，一條線看不出來）。
6. `hull.json` 的 `mounts`：角度用弧度、叫 `yaw`；初稿用度、叫 `hdg`。
7. `hull.json` 的 `cuts` 是「名稱 → 位置」；初稿是名稱清單。
8. 掛點在來源檔叫 `hardpoints`，產生後叫 `stations`（和初稿相同）。
9. 產物清單還沒有差分檔的 `base`、`delta`：差分現在是整個重建，不是只存不同的地方。

要改哪一邊由主控決定；要我改的話是小改，會單獨一件。

## 下一步
- 1-4a、1-4b、1-4c、1-5a 可以開。1-5a 切飛機：用平面切會多約 13% 的三角形，手冊要 5% 以內，要挑面少的地方切，或直接照原來的接縫拆。
- 1-4c：懸空零件、線圖疊合、面數表、側影、可動件掃過。
- 經典版的翔鶴、瑞鶴、F/A-18、MiG-29、Su-27、神盾艦匯入時會停在「不認得的節點」，要各寫一份修補清單；陽炎不用改就進得來。
