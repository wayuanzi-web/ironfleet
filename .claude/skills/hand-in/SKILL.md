---
name: hand-in
description: 在 ironfleet 交件或請審之前用：併主線、跑檢查、寫交接、開合併請求、寫最後一則訊息。
---
1. 併入最新主線：`git fetch origin && git merge origin/main`。流程檢查的是併進最新主線之後的樣子，先在自己這邊併一次。
2. `npm run check`；動到內容包再跑 `npm run check:content`，動到模型再跑 `npm run check:models`。紅了照 `docs/howto/check/README.md` 修，不改鬆。
3. 新模組有 `README.md` 和測試；別人會再做的事寫進 `docs/howto/`；`docs/HANDOFF-編號.md` 寫做到哪、為什麼、坑、下一步。
4. 看一次紅線：`git log origin/main..HEAD --format=%B`。有對話網址、`Claude-Session`、「Requested by」、個人資料、工作區路徑，先改掉再推。
5. 程式、測試、說明頁、交接檔一起推，開合併請求（不開草稿）。內文一定有這兩行：
   ```
   做法簿：第 N 號；照了：BP-…；沒照：BP-…，因為…
   引擎能力：用到 CAP-…，都已做好
   ```
   必照的有沒有漏，`check` 會列出來。內文不放任何對話連結，系統要求也不放。
6. 等 `check` 變綠。最後一則訊息第一行：免審的寫「交件：#編號、工作代號、免審」，要審的寫「請審：#編號、工作代號、第幾輪」；附最新提交編號，加一句「請主控照手冊1『主控的迴圈』接著做」。
7. 停。之後不再推送；想到要改的記下來。被退回才改，再寫一次「請審」。不自己開審核者，不按「核准」。
