# 檢查、打包、發佈（00 維護）

## 指令
| 指令 | 做什麼 |
|---|---|
| `npm run check` | 合併前必過：紅線掃描、合併請求內文的固定兩行、工具自己的測試 |
| `npm run check:full` | 上面全部，加整段歷史的紅線掃描，再用真的瀏覽器把打包結果開一遍、截圖到 `out/`。先跑 `npm ci --ignore-scripts` |
| `npm run build` | 打包完整內容到 `dist/` |

## 流程
| 流程 | 什麼時候跑 | 紅了代表 |
|---|---|---|
| `check` | 每個合併請求、每次推到主線 | 不能合併。前置的 `models`、`content` 沒動到就略過，失敗就跟著紅 |
| `preview` | 每次合併後；兩次之間至少隔 8 分鐘，只做最新的一筆 | 網站留著舊版 |
| `check-full` | 每天台灣時間 03:17；改到引擎、首頁、打包工具、鎖定的套件時；也可以手動 | 主線有快檢查抓不到的問題 |
| `classic-watch` | 每天台灣時間 02:47 | 經典版有沒有變只寫進狀態，不算紅燈 |

手動跑：`gh api -X POST repos/wayuanzi-web/ironfleet/actions/workflows/check-full.yml/dispatches -f ref=main`。

## 一眼看狀態
```
git fetch origin status && git show origin/status:STATUS.md
```
流程把四項結果寫進 `status` 分支：主線檢查、每日全套、試玩頁的版本、經典版。只要讀得到公開的 git 就看得到，不需要 GitHub 權限。這個分支由流程產生，不手改，也不在公開網站上。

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
- 做法簿的號碼與必照條號：1-1 接在 `pr-body.js`。
- 測試檔取名 `*.test.js`，現在 `check` 只跑 `tools/` 底下的；引擎有測試時由 1-1 擴大。
- `balance`（大量對局）要等有模擬才建。
- 證明前置工作失敗時 `check` 會紅：手動跑 `check`，`sample` 選 `models` 或 `content`。

## 紅線掃描看不到的
壓縮過的內容：圖片裡的字、壓縮檔裡的檔。命中時只印位置，不把內容印進公開的紀錄。
