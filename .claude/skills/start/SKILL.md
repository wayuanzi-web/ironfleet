---
name: start
description: 在 ironfleet 開始一件工作時用：確認主線、讀做法簿、開分支、寫第一則訊息。
---
1. 看主線：`git fetch origin && git show origin/status:STATUS.md`。紅的就先回報，從最後一個綠的提交開分支。
2. `git switch -c line/編號-簡稱 origin/main`，再跑 `npm ci --ignore-scripts`。
3. 讀 `docs/practices/INDEX.md`。拿自己要改的資料夾去對「適用」，打開每一條看全文。
4. 讀 `docs/cards/編號.md`、`docs/HANDOFF-編號.md`、`docs/AMENDMENTS.md` 裡和這件有關的。
5. 要寫引擎、玩法零件、座位包：讀 `engine/CONTRACT.md`，跑 `npm run index` 看有沒有現成的模組，再查 `docs/caps.json` 用到的能力做好了沒。沒做好的一律先停，回報主控。
6. 第一則訊息寫四樣，寫完就開工：
   - 主線是不是綠的、從哪一筆開始。
   - 做法簿第幾號；要照哪幾條，**每一條用一句話講怎麼套用在這件工作**。
   - 用到哪些現有模組、要新增哪些。
   - 缺什麼。缺了做不下去的，說完就停，不替代、不猜。
7. 邊做邊提交、邊推送。沒推上去的可能不見。
