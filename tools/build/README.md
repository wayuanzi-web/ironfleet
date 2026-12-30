# 檢查、打包、發佈（00 維護）

## 指令
| 指令 | 做什麼 |
|---|---|
| `npm run check` | 合併前必過：紅線掃描、合併請求內文的固定兩行、程式與名單、公開接口、模組的說明與測試、做法簿、全部測試。先跑 `npm ci --ignore-scripts` |
| `npm run check:full` | 上面全部，加整段歷史的紅線掃描，再用真的瀏覽器把打包結果開一遍、截圖到 `out/` |
| `npm run balance` | 電腦大量對局。還沒有模擬，現在跑一定失敗；1-3a、1-10 接上 |
| `npm run index` | 產生 `engine/INDEX.md`：現在有哪些模組。不進主線 |
| `node tools/build/parts.js plan` | 合併前檢查分成幾台機器跑時，哪些測試在哪一份、估幾秒。加 `-v` 列出每個檔 |
| `npm run release` | 正式版首頁：只檢查、只列出會放什麼。真的發要加 `-- --go`，見下面 |
| `npm run build` | 打包完整內容到 `dist/` |

## 流程
| 流程 | 什麼時候跑 | 紅了代表 |
|---|---|---|
| `check` | 每個合併請求、推到主線（連續合併時只跑最新的，見「好幾次流程同時跑」） | 不能合併。打開那一次，紅的那一台就是原因；`models`、`models_tests`、`content` 沒動到會略過 |
| `preview` | 每次合併後；兩次之間至少隔 8 分鐘，只做最新的一筆 | 網站留著舊版 |
| `check-full` | 每天台灣時間 03:17；改到引擎、模型管線、鎖定的套件時，只跑最新的一筆；也可以手動 | 主線有快檢查抓不到的問題 |
| `classic-watch` | 每天台灣時間 02:47 | 經典版有沒有變只寫進狀態，不算紅燈 |

手動跑：`gh api -X POST repos/wayuanzi-web/ironfleet/actions/workflows/check-full.yml/dispatches -f ref=main`。

## 一眼看狀態
```
git fetch origin status && git show origin/status:STATUS.md
```
流程把結果寫進 `status` 分支：主線檢查、每日全套、試玩頁的版本、模型有沒有放上公開網站、經典版。同一個分支的 `INDEX.md` 是引擎現在有哪些模組。只要讀得到公開的 git 就看得到，不需要 GitHub 權限。這個分支由流程產生，不手改，也不在公開網站上。

## 檢查的是合併後的樣子
合併請求的每一台都先跑 `tools/build/merged.js`：把分支併進主線，再檢查那一份。併哪一筆主線由 `changes` 在開頭認定一次（當下最新的），每一台都一樣。兩邊各自是綠的、合起來才壞的，在這裡就會紅。
- 和主線合不起來也會紅，訊息列出衝突的檔。
- 綠了以後主線又往前走，這個綠燈就是舊的。同一段時間合好幾件時，後面的先重跑一次再合：`gh api -X POST repos/wayuanzi-web/ironfleet/actions/runs/<編號>/rerun`，重跑會抓那時最新的主線。只重跑失敗的那幾台（`rerun-failed-jobs`）用的還是原本那一筆。

## 分成幾台機器跑
合併前檢查（`.github/workflows/check.yml`）用 `tools/build/parts.js` 把 `npm run check`、`npm run check:models` 分成幾份，每份一台、同時跑。自己在本機還是跑 `npm run check`，內容一樣：
- **跑什麼只認 `package.json`**。加測試檔、加檢查步驟都不用改這裡，會自動分到。看不懂的測試步驟會停下來變紅，不會默默少跑。
- `static` 跑不是測試的步驟；`browser-*` 是要開瀏覽器的測試，一台一次只開一個；`node-*` 是其他測試；`models-*` 是模型測試。
- 最後對一次帳（`parts.js ran`）：不看分法，直接數 repo 裡的 `*.test.*`，有哪個檔沒有任何一台跑到就紅。
- `check` 自己不跑測試，等每一台做完才把關（`gate.js`）：失敗、取消、逾時、不該略過卻略過，都紅。
- 要多一台：改 `parts.json` 的 `machines`，再改 `check.yml` 的 `part: […]`。兩邊對不起來 `workflow.test.js` 會紅。
- 整個帳號同時最多 20 台（一個合併請求用 4 到 8 台），超過就排隊。加機器以前先看是不是在排隊。
- 開瀏覽器的要分開：瀏覽器用處理器算畫面，和別的測試擠在同一台會慢三到六倍（水柱那一支單獨跑 98 秒，擠在一起 570 秒）。
- 分法照 `parts.json` 的秒數，沒登記的新檔當 5 秒。每一份跑完會印「秒數 …」；要重新分，把流程紀錄接起來餵給 `node tools/build/parts.js learn`。
- 一個測試檔裡面是一條一條排隊跑的。單一檔超過 3 分鐘就拆檔，加機器沒有用。

## 好幾次流程同時跑
機器只有 20 台，舊的不該佔著：
- 主線的 `check`：同時只跑一次，後面只留最新的一筆，中間的略過。跑起來的一定跑完，公開模型也在裡面，不會做到一半被取消；所以連續合併也一直有跑完的結果。
- 中間略過的提交不會漏查：主線從「上一次整個跑綠的那一筆」比起（`since.js`），不是前一筆。查不到就全部都跑。
- 合併請求推了新的、改了內文：每一台取消自己舊的那一台。舊的那次最後會有一個紅的 `check`，看最新的那次就好。
- 重跑主線舊的那一次不排隊，也不會擠掉新的。
- 主線要手動停掉舊的，用 `gh api -X POST repos/wayuanzi-web/ironfleet/actions/runs/<編號>/force-cancel`。一般的取消還是會做最後的把關，把主線記成紅的。先看清楚 `models_publish` 沒有在跑，而且後面還有一筆會公開模型。

機器有快有慢，舊的那一次可能比較晚做完。兩個地方會自己擋，不會退回舊的：
- 模型展示頁：`preview/25-gallery/from.txt` 記這一版是從主線哪一筆做的，已經是更新的就不放（`push.js` 的 `stamp`）。重跑舊的那一次也擋得住。
- 狀態表：看版本字的提交時間，舊的不蓋掉新的（`status.js`）。

## 看截圖
對話線下載不到流程產物，所以全套檢查的截圖另外放進 `shots` 分支（不在公開網站上）：
```
git fetch --depth 1 origin shots && git archive FETCH_HEAD full | tar x -C <暫存資料夾>
```
別的流程要給對話線看圖，圖放 `out/`，跑 `node tools/build/shots.js <名字>`，各用各的名字。這個分支也由流程產生，不併進主線。

## 發佈規則
- 推上 `gh-pages` 就等於公開。`publish.js` 只加不刪、不強制推送，被搶先就重抓再推，最多 5 次。
- 還沒有 `check:publish` 以前，只推一行「發佈測試」加版本字，別的內容推不出去。0-9 把 `check:publish` 加進 `package.json` 之後，同一個流程自動改成打包真正的內容，而且一定先跑它（參數是要推的資料夾）。
- `preview/` 底下過時的檔不會自己消失；階段結束時由 00 用一般提交移除。

## 正式版首頁（現在還不發）
`tools/build/release.js` 沒有接在任何流程上，只有正式發佈的工作自己跑。少一樣就不發：
1. `tools/check/public.json` 有列出做完的兵器（完成門檢表過了，由正式發佈的合併請求加）。
2. 在主線最新那一筆，`check` 與手動跑的 `check-full` 都是綠的。
3. 打包結果過 `check:publish`，沒有假內容包，也不碰 `preview/`、`assets/`。

先跑 `npm run release` 看會放什麼，再跑 `npm run release -- --go`。退回：還原 `public.json` 那一筆，再發一次。

## 試水 p：流程推了 `gh-pages`，網站會不會更新
用的是第 1 段之前就成立的情況：**流程用內建權杖推完，網站自己會重建，不用另外呼叫**。

| 時刻（UTC，2026-12-29） | 事件 |
|---|---|
| 09:16:01 | 流程推上 `gh-pages`（`9633fff`，只有 `preview/00-probe/` 一行發佈測試） |
| 09:16:31 | 同一個流程在 GitHub 的機器上打開網址，已經看得到新版本字 `2861a50` |

- 官方文件說內建權杖推的不會觸發重建，實測會。所以 `live.js` 先等，過了 3 分鐘還是舊的才呼叫一次第 1 段的 `pages/builds`；等 15 分鐘還是舊的，流程變紅。
- 第 1 段的呼叫沒有用到，所以沒有實測；第 2、3 段不需要。
- 合併以後，每次的實際秒數看 `status` 分支「試玩頁」那一列。

## 之後怎麼接
- 25：在 `package.json` 加 `check:models`；08：加 `check:content`、`check:publish`。流程檔不用改。
- 測試檔取名 `*.test.js`，放 `tools/`、`engine/`、`modes/`、`seats/`、`test/` 都會跑。
- `balance`（大量對局）等有模擬再接在 `tools/build/balance.js`。
- 證明壞掉時 `check` 會紅：手動跑 `check`，`sample` 選要弄壞哪一台；`timeout` 是逾時、`skip` 是整組被略過、`lost` 是有一份沒交紀錄。

## 紅線掃描看不到的
壓縮過的內容：圖片裡的字、壓縮檔裡的檔。命中時只印位置，不把內容印進公開的紀錄。
