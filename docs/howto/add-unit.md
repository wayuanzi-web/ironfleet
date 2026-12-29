# 加一個兵器或武器

一種兵器只有一份 `packs/<包>/units/<代號>/unit.json`，武器是 `weapon.json`。戰役檔只寫代號。

## 步驟
1. **先找有沒有**：`ls packs/*/units`。同一型不同年份用變體，不另開一份。
2. **產生**：
   ```
   node tools/new-unit.js --pack pacific --id example-1944 --kind destroyer [--like pacific.another-1942]
   ```
   `--kind` 有哪些，寫錯會列出來。必填的先放說得過去的數字，**全部列在 `assumed`**。只有代號與模型的那種 `unit.json`（模型線先登記的）會直接填滿，代號與模型不動。
3. **查數字**：查到一格，改值、從 `assumed` 拿掉、在 `sources` 加 `{"field": "move", "url": "…"}`。同一格不能兩邊都寫。查不到就留在 `assumed`，不寫成事實。
4. **檢查**：`node tools/check/draft.js packs/…/unit.json --all`。

## 單位
長度公尺、重量公斤（船的 `tons` 是噸）、速度公尺／秒、角度一律度。每種動法有哪些參數、範圍多少，在 `engine/schema/tables/moves.js`。

## 船體與沉沒檔
`hull.json`、`sink.json` 由模型管線產生，不手改。分區名稱、掛點、砲座的位置都讀那一份：`mounts[].zone`、`loadouts` 的 `station` 對不上會擋。

## 變體（換年份、換裝）
```json
"variants": { "1945": { "mounts": [ … ], "move": [ … ] } }
```
物件一格一格合併，清單整個換掉，`null` 是回到預設。戰役檔寫 `"pacific.example-1944@1945"`，或在規則包 `use` 選，整場一起換。`id`、`class`、`schema` 不能改。

## 五個問題
聽不聽得懂命令；沒有玩家時會不會自己打；玩家開和電腦開接不接得上；被各種武器打到會怎樣；存下來再還原一不一樣。都在引擎測，兵器表只要確定用的是現有的動法與武器種類。要新的動法，先提引擎工作。
