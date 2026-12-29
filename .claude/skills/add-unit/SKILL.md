---
name: add-unit
description: 在 ironfleet 新增或修改一個兵器、武器的資料表（packs/*/units/）時用：產生、查數字、登記出處、過檢查。
---
全文在 `docs/howto/add-unit.md`，先讀完再動手。
1. `ls packs/*/units` 找有沒有；同一型不同年份用變體。
2. `node tools/new-unit.js --pack … --id … --kind …`，不從頭手寫。
3. 查到一格：改值、從 `assumed` 拿掉、在 `sources` 加出處。查不到就留在 `assumed`。
4. `hull.json`、`sink.json` 是模型管線的產物，不手改；對不上就回報 25。
5. `node tools/check/draft.js <檔> --all`，再跑 `npm run check`、`npm run check:content`。
