# 交接：07 戰場核心・0-5d 設計書交叉核對

**做完的**：`docs/plans/07-crosscheck.md`（80 條定案、一條路線怎麼收尾的表、9 份試填檔每一條路線走到出星星的結果、22 條格式增補、七種類型時間表、五個最可能錯的地方、要補進修正的清單）；`docs/plans/07-chain/`（走一條鏈的參考程式）；`docs/plans/07-skeleton.md` 改好；`engine/public.d.ts` 初稿（只有宣告，TypeScript 嚴格檢查過）。

**做法簿**：第 0 號，不適用。**引擎能力**：不適用。

**下一個接手的人要知道**

- 公開接口的正本是 `engine/public.d.ts`，1-1 照它寫；改它就是改接口。檔案格式的正本是 `08-content-format.md` 附錄 A，1-2 做成 `engine/schema/tables/`。
- 條件只由 `core/` 判；`rules.js` 只記結算圖的數字。
- 角度：人填的檔用度、模型檔（含 `units/` 裡的 `zones.src.json`、`sink.src.json`、`hull.json`、`sink.json`）用弧度且向左為正、引擎裡用弧度且順時針為正；換算只在 `schema/` 載入時做一次（62）。
- 一條鏈只有一份整場紀錄 `ChainRun`，一步一筆、用步驟代號認；下一段、存檔、輸入紀錄的開頭、換版重開都只從它取（69–73）。
- **一條路線怎麼收尾先看程式**：`docs/plans/07-chain/chain.mjs`（`nextStep`、`endSegment`、`settleChain`、`chainState`、帶入、換版、壞路線檢查）。文字和它不同時以程式為準。1-1 照它寫 `core/` 與 `schema/`，把 `walk.mjs`、`cases.mjs` 改成正式測試，1-2 把 `checkRoutes` 做進檢查工具，然後刪掉那個資料夾。跑法：`node docs/plans/07-chain/walk.mjs docs/plans/08-samples/*.json`（約 30 秒）、`node docs/plans/07-chain/cases.mjs`。
- 整條鏈的輸贏與星數只由 `core/` 的 `settleChain` 判；段的 `outcome` 只是那一段自己的（74–80）。
- 要補進 `AMENDMENTS.md` 的在核對表第 6 節，由固定工作 Q 寫。
- 核對用的臨時檢查程式在檔案區 `0-5b-臨時檢查/`，不進 repo；0-9 的檢查工具合併後要補驗一次。

**沒做的**：手機上的一切、飛機兩種步長差多少、各類型真的跑起來，見核對表第 5、7 節。

**做法改進**：沒有。
