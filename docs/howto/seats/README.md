# 加座位、加鍵、加字、改版面（09 維護）

改完跑 `node --test "test/padkit/*.test.js"`，再跑 `node docs/plans/09-samples/check.mjs --types`（另外核對型別；要先 `npm ci --ignore-scripts`，而且 `node_modules/.bin` 在路徑裡）。兩個都在 `npm run check` 裡。

## 加一個座位或預設
1. 複製最像的 `seats/<座位>/<預設>.json`。只差幾格就寫 `"extends": "那個預設"`，只列不同的：`keys`、`phases` 逐格蓋，清單整個換，`null` 是拿掉。最多兩層。
2. 每一格只准填動作代號，四種寫法：`"動作"`、`"動作:參數"`、`{"first": […]}`（第一個輪得到的）、`{"cycle": […]}`（每按一下換下一個）；會轉到別的畫面的用 `{"do": …, "goto": 畫面}`。
3. `W5`、`V2`、`S1`、`S2` 一定要有。沒有的裝備那一格就不寫，不拿別類的來頂。
4. 一格放好幾個選項時，每一個都要有輪得到的時候；同一個動作的不同參數可以放在一起，模擬會各給一筆 `KeyState`。
5. 飛機要能用經典版面：在 `engine/padkit/layouts/classic.json` 的 `maps` 加一行，和別的預設一樣就寫它的名字。
6. 新的座位包（不是新預設）要在 `engine/padkit/layouts/unified.json` 的 `for` 加名字。
7. 其他欄位准填的字在 `engine/schema/pad/vocab.json`。預設版面不自動換：飛機是「經典」，其他是「一致」。

## 加一個動作
1. 先看 `engine/schema/pad/actions.json` 有沒有現成的。只是對象不同，加在 `values`（參數），不加新代號。
2. 真的要加：`actions.json` 一行，`engine/public.d.ts` 的 `ActionId` 同一筆加（少一邊會紅）。
3. 沒有單獨一條鍵名的，`actions.json` 寫 `text`：`at`＝字跟著武器或畫面、`pick`＝字跟著選到的參數。開關的 `values` 寫 `["on", "off"]`。
4. 類別決定能放哪幾格（`cells.json` 的 `cats`）。放不進去就是類別不對，不要改格子表。

## 加鍵上的字
1. 第一行：`engine/schema/pad/labels.json` 的 `labels` 登記動作、變體 `at`、准印在哪幾格；字寫在 `packs/common/lang/zh-TW/seats.json`，代號 `key.<動作>[.<參數>][@變體]`。
2. 第二行：`subs` 登記代號、格子、數字最大到多少；字的代號 `sub.*`。太寬就再寫一條 `@s` 短的。
3. 會照每個座位、版面、字級量寬度。放不下就換短的字，不改字級、不改上限。

## 加第三種版面
`engine/public.d.ts` 的 `LayoutId`、`engine/padkit/layouts/` 一個新檔、要用它的座位檔 `layouts`，加上 `test/padkit/pad.test.js` 寫的版面組數，同一筆改。

## 任務條
每一條兩句：長句 12 像素不超過 120、短句（代號加 `@s`）不超過 96，數字先換成最長的樣子。量法是 `engine/padkit/text.js` 的 `widthOf`；放哪一句由 `fit` 決定。寬度樣本在 `test/padkit/bars.json`，加新句型就加一列。

## 紅了怎麼修
| 訊息 | 怎麼修 |
|---|---|
| `○○ 不在動作清單` | 代號打錯，或照上面加動作 |
| `○○ 不准放 W4` | 類別不同，換到對的格 |
| `○○ 版面的 main：按不到 W8` | 那一種版面沒有那一格的位置：`maps` 對過去，或在 `instead` 寫改用什麼 |
| `○○ 永遠輪不到` | 那一格的選項寫重複了，或前面的一定先被選走 |
| `油門直條要是 …` | `classic.json` 的 `slider` 和 `maps` 對不起來 |
| `○○ 沒有鍵名`、`沒有登記` | `labels.json` 和語言檔兩邊要一起有 |
| `「○○」字級 xl 寬 …，只放得下 …` | 換短一點的字 |
| `只隔 …`、`重疊`、`蓋到準星區` | 版面檔的位置改回來；鍵與鍵至少 8、鍵至少 44、常用格至少 60 |
