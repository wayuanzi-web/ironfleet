---
name: add-campaign
description: 在 ironfleet 新增或修改一場戰役（packs/*/campaigns/）時用：產生骨架、填數字、補語言檔、過檢查。
---
全文在 `docs/howto/add-campaign.md`，先讀完再動手。
1. 讀這一場的設計，列出：場次、日期、玩法、角色、主要目標、護衛、兩種兵器、場景。缺哪一樣就先回報，不猜。
2. `node tools/new-battle.js …` 產生骨架，不從頭手寫，也不複製別場的檔。
3. 一次改一塊，每改一塊跑 `node tools/check/draft.js <檔>`。
4. `node tools/new-text.js <檔>` 補語言檔，再把「（待填）」都換掉。
5. `node tools/check/draft.js <檔> --full`，把還沒做的 `CAP`、缺的兵器與接點列進回報。
6. `npm run check`、`npm run check:content`，照技能 `hand-in` 交件。

鎖住的場：對外文字只寫代號，不寫標題。史實改了什麼寫進 `scaleNote`。
