# 環境試水報告（0-1）：大多通過；GitHub 上重建大和不完全相同、專案指示差一行括號

量測日期 2026-12-29（UTC）。這裡的結果是一台雲端機器上的實測；沒量的寫「還沒有結果」。
經典版與試作檔都放在 repo 以外的暫存資料夾，沒有進版控。

## 總表

| 代號 | 結果 | 備案 |
|---|---|---|
| a0 讀檔案區 | 通過 | — |
| a 模型 | 通過：指定 Sonnet 的是 `claude-sonnet-5-6`，指定 Opus 的是 `claude-opus-5-6` | — |
| a2 思考程度 | 通過：可以逐件指定；指定「中」看到 `medium`，指定「高」看到 `high` | — |
| a3 機器 | 列得出來 | — |
| u 專案指示 | 不是逐字相同：第 5 行兩個括號不同 | 主控決定：以手冊3 的全文為準本，不重貼、不附整段 |
| b 讀經典版 | 通過：整個下載行得通，4 秒 | — |
| c 經典版推送權限 | 被代理拒絕（403），沒有推上任何東西 | 不影響 |
| d 測試 | 通過，兩支都跑完、有截圖 | — |
| e Blender 重建大和 | 通過，和現有檔完全相同 | — |
| e2 不用 Blender | 通過 | — |
| e3 重新壓縮 | 通過：0.96 MB、0.97 MB，節點沒少 | — |
| f 骨架與自動檢查 | 通過：推得上去、`check` 綠、本機壞樣本會紅 | — |
| g 推不上流程檔 | 不需要：流程檔推得上去 | — |
| h 兩種交件 | 通過：要審的派得了審核，免審的沒派審核就合併 | — |
| h2 搬經典版小檔 | 推得上去（`test/lib.js`） | — |
| i 推 gh-pages | 通過；而且網站已經在發佈 | — |
| i2 主控讀 repo | 部分通過：主控沒有 GitHub 權限（403），只能用公開 git 讀 | 啟用：由做事的對話線合併 |
| i3 主控讀檔案區、轉話 | 通過 | — |
| v WebKit | 通過：GitHub 流程開得了、WebGL2 可用；本機裝不了 | 用 GitHub 那一邊 |
| j 合併 | 通過：落在「甲」，沒被擋 | — |
| j2 一批與疊分支 | 通過：三個都合進去、沒有衝突 | — |
| j3 重活交給 GitHub | 大致通過；大和**不是**完全相同 | 要和現有檔相同的重建在對話線機器跑 |
| k 主控自己接著做 | 通過：三件都在使用者沒說話時發生 | k2 不用做 |
| l 通知所有施工中的對話線 | 通過：一條一條送，30 秒內都回 | — |
| m 主控讀用量 | 讀不到 | 啟用：連續兩次碰到上限才降檔 |
| n 巡邏用小模型 | 不適用：沒有開巡邏 | — |
| r 時間 | 時間有，額度不知道；見下 | — |
| w 手機記憶體門檻 | 通過：有推估門檻（整頁 800 MB，建議不改），實機沒量 | 用推估值先守；量測頁等使用者想按再按 |
| s 同時開很多條 | 一半：6 條都在 2 分鐘內動手；兩小時內有沒有停住還沒有結果 | — |

## 甲、讀得到什麼

### a0
指令：讀 `/mnt/project-files/手冊2-階段與工作項.md` 第 388 行。原文：

```
| 0-1 | **環境與讀取測試**。試水：讀檔、讀經典版、建模工具、交件與審核的派法、自動檢查、合併、發佈、通知、一個工作階段用多少時間與額度（全文見「試水內容」） | 00 | — | 使用者說可以開始 | 要審（4） | Sonnet 中 | 「試水內容」甲到戊每一項都有結果，做不到的寫明用哪個備案；專案指示和《手冊3-審核與專案指示》逐字相同；這一筆過得了「第一筆合併怎麼過清單」 | 2／3／4 | 4 |
```

### a、a2
- 對話線自己看得到的模型：`claude-sonnet-5-6`（Sonnet 5.6）。
- 思考程度：環境變數 `CLAUDE_EFFORT=medium`。和交辦的「中」一致。
- Usage 畫面：對話線看不到。

### a3
`check-tools`（節錄）與另查：

```
python3: Python 3.13.18（另有 /usr/bin/python3.11、python3.12）
node: v22.24.0   npm: 10.9.9   git 2.43.0   gh 2.89.0
Google Chrome for Testing 159.0.8154.112（/usr/bin/google-chrome）
Playwright 1.63.0（全域）；/opt/pw-browsers 有 chromium-1243
CPU 4、記憶體 15 GiB、可寫磁碟約剩 61 G、有 DejaVu 字型
Blender、gltf-transform 沒有預裝
```

### u
做法：對話線把收到的指示（轉來時外面多了縮排與 HTML 跳脫，已還原）打成暫存檔，和《手冊3-審核與專案指示》「專案指示全文」那一塊 `diff -Z`。手冊那一塊用程式數是 6,921 字元。原文輸出：

```
5c5
< 【專案憲法（精簡版；全文與判斷方法見〈專案憲法〉）】
---
> 【專案憲法（精簡版；全文與判斷方法見<專案憲法>）】
diff exit=1
```

- 只有這一行：`〈 〉` 變成 `< >`。文字與條文沒有差。
- 限制：暫存檔是模型照著看到的內容打出來的，不是系統匯出的原檔；機器上找不到可以直接取出原文的檔。
- 推估（未查證）：是平台轉送時把括號換掉（使用者訊息裡的 `〈 〉` 看起來也是 `< >`）。重貼一次多半不會改變。
- **啟用的備案（主控 2026-12-29 決定）**：以《手冊3-審核與專案指示》「專案指示全文」為準本，不請使用者重貼；之後每張交辦單請對話線有疑問時以它為準，不另附整段指示。
- 理由：差別只有括號字元被平台轉換，文字相同。這和手冊原本的備案（請使用者重貼；沒對上以前交辦單附整段）不同。

### b
固定版本 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。

```
git clone https://github.com/wayuanzi-web/skyhawk.git
clone exit=0 seconds=4
225M（含 .git）、版控 501 個檔
git ls-remote … main → 3c6898f7f90b3d157f15098b6219c9a53b3dcd20（主線仍是固定版本）
```

下載後先 `git remote set-url --push origin DISABLED`（`origin DISABLED (push)`）。逐檔抓的備案沒有需要試。

### c
只做一次。因為 origin 的推送網址已經是 `DISABLED`，這次改用明寫網址，沒有把推送網址改回來：

```
GIT_TERMINAL_PROMPT=0 git push --dry-run https://github.com/wayuanzi-web/skyhawk.git HEAD:refs/heads/zz-permission-test
remote: access denied by the git proxy: wayuanzi-web/skyhawk is not in this session's authorized repository set, so the proxy will not inject a credential for it. To fix, add the repository to the session's sources.
fatal: unable to access 'https://github.com/wayuanzi-web/skyhawk.git/': The requested URL returned error: 403
exit=128
```

之後 `ls-remote` 查 `zz-permission-test`：不存在。

## 乙、測試與建模工具

### d
在下載的那一份上，`npm install --no-save --ignore-scripts three@0.160.0` 後：

```
node test/ctl_rules.js   → 14 項「通過」、「全部通過」，exit=0，7 秒
node test/golden.js      → exit=0，9 秒
通過  海平面（300 m）後燃最大速度，馬赫：1.04（範圍 0.95–1.15）
通過  12,000 m 後燃最大速度：1.79（範圍 1.6–2）
通過  海平面最大爬升率 m/s：241.78（範圍 190–270）
通過  3,000 m 持續轉彎率 度/秒：16.06（範圍 13–21）
通過  最大過載 G：7.52（範圍 7.1–7.9）
通過  進場速度 節：143.21（範圍 128–145）
no errors
```

截圖：用 `test/lib.js` 的 `open()` 開自由飛行，844×390，`webgl2 true no errors`。畫面有戰機、儀表與按鍵（截圖是經典版畫面，沒有放進 repo）。

### e
```
python3.11 -m venv；pip install bpy==4.2.23 numpy pillow scipy  → exit=0，16 秒，約 1.1 GB
（bpy 4.2.23、numpy 2.4.6、pillow 13.0.0、scipy 1.17.1）
npm install @gltf-transform/cli@4.5.1   （版本取自現有 yamato.glb 的 generator 欄）
python -I tools/build_ship.py tools/yamato.json assets/yamato.glb → 13 秒，最後 Segmentation fault（exit 139，手冊說的正常現象）
REPORT bytes 1232480 … LOD0 99584 / LOD1 21992 / LOD2 4200 三角形；CHECK dims ok
sha256 兩邊都是 450ef3dfe4834829f997de4528136a7e1d38d39657b4d721c47eff6df439e170
```

只複製 `tools/build_ship.py`、`tools/yamato.json`、`tools/cine/work_glass/tower_glaze.py` 三個檔就能重建。重要：`gltf-transform` 要鎖 4.5.1（沒試過別版是否也相同）。

### e2
無畫面 Chrome ＋ Three.js 0.160.0 的 `GLTFExporter` 做三個方塊的船，再 `gltf-transform meshopt`：5,416 → 3,688 位元組；節點 4 → 4、名稱相同；`validate` 沒有錯誤與警告。

### e3
`gltf-transform webp --quality 80` 再 `meshopt`：

```
shokaku.glb  3,129,336 → 957,900    節點 7 → 7，名稱相同；貼圖 2 → 2
fa18e.glb    1,922,880 → 966,472    節點 43 → 43，名稱相同；貼圖 1 → 1
```

只比了大小與節點，沒有比畫面。

## 丙、repo 與自動檢查

### f
- 分支 `line/00-env`。最小檢查是 `npm run check`（`tools/check/redline.js`）：掃版控文字檔、提交訊息與作者信箱、合併請求標題內文（讀事件檔）。流程 `.github/workflows/check.yml`，工作名稱 `check`。
- 本機假樣本（在暫存複本做，沒有推）：

```
[檔案裡的對話網址] exit=1
[提交訊息的對話連結] exit=1
[token] exit=1
[工作區路徑] exit=1
[個人信箱] exit=1
[作者信箱] exit=1
[合併請求內文] exit=1
乾淨的分支：紅線掃描通過
```

- 合併請求 #1 的 `check`：`success`（提交 a2b0c11）。
- 開合併請求後，平台在內文尾端自動加了一行通用的 Claude Code 署名連結，不含任何對話代號。
- 公開 repo 的自動檢查要不要錢：不用。repo 查到 `visibility: public`。GitHub 文件寫「Standard GitHub-hosted runners in public repositories」免費，不扣額度（[GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)，查到的是 2026-12-28 的存檔）。用較大的機器型號才會收費。
- `.claude/settings.json` 只有關掉對話連結的設定；專案的對話線可能不讀，推送前仍要人工檢查。

### h2
`test/lib.js` 原樣搬入，來源記在 `docs/from-classic/sources/00-env.md`。沒有被安全檢查擋下。

### i
遠端原本沒有 `gh-pages`。建只有 `.nojekyll` 和 `preview/00-probe/index.html`（一行「發佈測試 0-1 v1」）的獨立分支推上去：`* [new branch] gh-pages -> gh-pages`，exit=0。推的過程有一行 `warning: push negotiation failed; proceeding anyway with push`，不影響結果。

**網站已經在發佈**（08:55 UTC 重查；前一版寫的 `has_pages: false` 是錯的）：

```
repo：has_pages = true
部署：環境 github-pages，來源 ref gh-pages，提交 7fb4eb7，建立 08:46:08
流程 pages build and deployment：08:45:52 開始 → 08:46:25 success
```

- 發佈分支是 `gh-pages`。資料夾推估是 `/(root)`（`gh-pages` 上沒有 `docs/`；設定頁的 API 查不到，沒查證）。
- 誰打開的：不知道（推分支之後就自己跑了部署）。
- 網址應為 `https://wayuanzi-web.github.io/ironfleet/preview/00-probe/`；這台機器連不到 `github.io`，實際打開的樣子沒驗。
- **推上 `gh-pages` 就等於公開。** 之後每次推之前都要當成公開發佈檢查。
- 關口 1 的第 ① 個設定（發佈來源）：看部署紀錄已經生效，推估使用者不用再按；建議關口 1 時附設定頁連結請他順眼確認是 `gh-pages`、`/(root)`。第 ② 個（主線保護）還是要按：查到 `main` 的 `protected: false`。
- p：不用等使用者按發佈來源，0-7 就能試；「流程用內建權杖推了網站會不會更新」仍然沒有結果。
- 對話線經代理呼叫 `repos/wayuanzi-web/ironfleet/pages` 得到 403，所以 p 的備案 ① 只能在 GitHub 流程裡試。

## 戊、v（本機一半）

裝 Playwright 的 WebKit 要從 `cdn.playwright.dev` 下載；先探一下：

```
HTTP/1.1 403 Forbidden (agent proxy: no rule or network setting allows this host)
```

所以沒有安裝、沒有截圖（這台的環境規定也要求不要跑 `playwright install`）。沒有試其他下載站。結果寫「本機裝不了」，等 j3 在 GitHub 流程試；兩邊都不行才用手冊的備案（只用 Chrome，寫明 Safari 沒自動測過）。

## r　時間（UTC，2026-12-29）

| 時刻 | 事件 |
|---|---|
| 08:40:29 | 開工 |
| 08:40:46 → 08:41:14 | 收到主控的測試通知、回「收到」（試水 l 的這一半） |
| 08:45:54 | 本機試水做完、寫報告 |
| 08:46:42 | 開合併請求 #1（GitHub 的時刻） |
| 08:48:09 | 最新提交 01feb74 的 `check` 完成（GitHub 的時刻） |
| 08:48:42 | 請審第 1 輪 |
| 08:54:03 | 第 1 輪審核留言貼出（退回） |
| 08:54:59 | 主控轉知退回，本線接著改 |

交件（請審）時刻寫在對話線的最後一則訊息。額度用掉多少：對話線看不到。

## h1　貼了審核留言，對話線會不會自己醒來改

- 本線寫完請審後停下，仍訂閱著 #1。
- 審核留言 08:54:03 貼出。到 08:55:32 為止，本線沒有收到這則留言的事件，通知佇列是空的；醒來是因為 08:54:59 主控的訊息。
- 期間沒有推任何東西。
- 限制：只觀察到約 90 秒，而且主控 56 秒後就傳訊息了，不能斷定之後也不會醒。推估（未查證）：留言和合併請求是同一個 GitHub 帳號，事件可能因此不送。

## j　合併

- 審核「通過」留言 08:58:33 → 08:59:54 合併 #1（`5b60e93`），主線 `check` 09:00:08 `success`。
- 落在**甲**：做事的對話線用 `gh api … pulls/1/merge -f merge_method=merge -f sha=<審核看的 40 碼>`。主控沒有 GitHub 權限。沒有被安全檢查擋下，沒請使用者另外回話（使用者開工時的長期同意由主控原文轉來）。
- 合併前已停止盯 #1。

## j2　三個小合併請求與疊分支

| 合併請求 | 內容 | 底 | 結果 |
|---|---|---|---|
| #3 | 手冊修正 A1 | main | 09:05 合併（`fef0d26`） |
| #4 | 交接一句、本報告續記 | 疊在 #3 的分支上 | 最後合併 |
| #5 | 手動觸發的流程 | main | 09:04 合併（`9681e61`） |

- 三個開出來時 `check` 都在 20 秒內綠。
- 第一次合併 #3 回 `405 Base branch was modified`：別的對話線（0-2）同一時間合併了。不是安全檢查，過一會再合一次就成功。主線同時有人合併時要預期這種情況。
- 疊分支：遠端分支不能刪，GitHub 不會自己改底，要用 `gh api --method PATCH …/pulls/4 -f base=main` 改。改底後 `check` 因 `edited` 事件自己重跑。
- 照順序合併沒有衝突。

## j3　GitHub 自動流程（`.github/workflows/probe.yml`，手動觸發兩次）

第 1 次用 `ref=main`（#5 合併後），第 2 次用 `ref=line/00-note`（鎖套件版本、印差異）。

| 試什麼 | 結果 |
|---|---|
| Python 3.11 裝 `bpy` 4.2.23、`gltf-transform` 4.5.1 | 通過，18–19 秒 |
| 缺系統程式庫 | 沒有缺；DejaVu 字型已經有 |
| 重建大和 | 13–19 秒，`CHECK dims ok`，但**和現有檔不同** |
| Chrome 截圖 | 通過：159.0.8154.58，WebGL2 可用、no errors |
| WebKit 截圖（v） | 通過：WebKit 26.6，WebGL2 可用、no errors |
| 快取 | 通過：第 2 次 `Cache hit` |
| 推 `gh-pages` | 通過（只有一行「發佈測試 0-1 v2」） |
| 合併請求留言 | 通過（#5，一則） |
| 合併請求附圖 | 沒做；推估 REST API 沒有上傳留言附件的端點（未查證） |

大和的差異（兩次雜湊相同，套件版本和本機一樣）：

```
GitHub  c12f4a232041127636d1854c6ed8cb1c88d02f4748b00eded33702a90e34d3b3  1,232,116 位元組
現有檔  450ef3dfe4834829f997de4528136a7e1d38d39657b4d721c47eff6df439e170  1,232,480 位元組
三角形數相同；JSON 只有 accessors 第 44、135–137 筆和區塊位置不同；貼圖相同，部分幾何區塊大小不同
GitHub：Ubuntu 26.04、AMD EPYC 7763　本機：Ubuntu 24.04、Intel Xeon
```

- 推估（未查證）：是處理器或系統函式庫的浮點差異。在 GitHub 上自己和自己一致。
- **流程產物對話線下載不到**：下載站 `*.blob.core.windows.net` 被網路政策擋（403）。截圖因此沒有人看過，只有流程紀錄的文字。之後要讓對話線看的圖或數字，要印在紀錄裡或放進 repo。0-7 設計自動流程時要算進去。

## p　順帶看到的（完整的 p 仍由 0-7 試）

流程用內建權杖推 `gh-pages` 後，`pages build and deployment` **自己跑了**（`2f42876`：09:07:58 開始、09:08:47 `success`），不需要另外呼叫重建。第 2 次的 `f1cb9ff` 也在 09:12:03 `success`。實際網頁內容沒驗（連不到 `github.io`）。

## 主控那一邊的試水（0-3 補記）

以下由主控記錄、0-3 抄進來；標「查過」的是 0-3 另外用 GitHub 紀錄或自己的環境對過的。時刻都是 2026-12-29 UTC。

### a、a2
- 指定 Sonnet 的 0-1 是 `claude-sonnet-5-6`；指定 Opus 的是 `claude-opus-5-6`。
- 開線時可以逐件指定思考程度。0-1 指定「中」，環境變數 `CLAUDE_EFFORT` 是 `medium`；0-3 指定「高」，是 `high`（查過）。所以對話線看得到自己的思考程度，讀這個變數就好。

### h
- 要審的（0-1）：審核線開得了子代理，模型與思考程度和設定相符；審核留言由審核者自己貼上（查過：#1 有 08:54:03「退回」、08:58:33「通過」兩則）。
- 免審的（0-2）：沒有派審核就合併（查過：#2 沒有任何留言，09:03:18 合併）。

### i2、i3
- i2：主控用 `gh api` 讀這個 repo 得到 403，只能用公開的 git 讀檔。啟用的備案是由做事的對話線合併。
- i3：主控列得出檔案區的檔名，也能把話轉給對話線。

### k　主控會不會自己接著做（使用者都沒有說話）

| 件 | 前 | 後 | 隔多久 |
|---|---|---|---|
| ① 請審 → 派審核 | 08:48:42 0-1 請審 | 08:49:04 審核線開工 | 22 秒 |
| ② 審完 → 合併 | 08:58:56 審完 | 08:59:54 合併 | 58 秒 |
| ③ 交件 → 合併、開下一件 | 09:02:30 0-2 交件 | 09:03:18 合併，接著開 0-5 | 48 秒 |

三件都過，所以 k2 不用做。

### l
08:40:48 主控一條一條送給 0-1 與 0-2，兩條都在 30 秒內回，手上的工作沒有丟。

### m、n
- m：主控讀不到用量。備案：不預先降檔，連續兩次碰到上限才降。
- n：沒有開巡邏，不適用。

### r　各件的時間

| 工作 | 開工 | 交件 | 合併（GitHub 的時刻，查過） | 開工到合併 |
|---|---|---|---|---|
| 0-1（要審，兩輪） | 08:40:29 | 08:48:42 請審 | 08:59:55 | 約 19 分，其中審核兩輪共約 7.5 分 |
| 0-2（免審） | 08:40:45 | 08:50:59 寫完；09:02:30 交件 | 09:03:18 | 約 23 分，其中寫作約 10 分 |
| 0-3（免審） | 09:01:51 | 自己合併 | 09:11:51 | 約 10 分 |
| 0-5（免審） | 09:05 | 自己合併 | 09:09:34 | 約 5 分 |

用掉多少額度：不知道（對話線和主控都看不到）。0-1b 的時間等它做完再補。

### s　同時開很多條（只有一半）
- 09:01–09:02 主控同時開 6 條，6 條都在 2 分鐘內動手。
- 09:13 起同時有 10 條。
- 兩小時內有沒有哪一條停住：還沒有結果。

## p　流程推 `gh-pages` 後網站會不會更新（0-7 試完，Q 抄入）

結果：**通過**。流程用內建權杖推完，網站自己重建，不用另外呼叫。

| 時刻（UTC，2026-12-29） | 事件 |
|---|---|
| 09:16:01 | 流程推上 `gh-pages`（`9633fff`，只有 `preview/00-probe/` 一行發佈測試） |
| 09:16:31 | 同一個流程在 GitHub 的機器上打開網址，已經看得到新版本字 `2861a50` |

- 原本備案的三段：第 1 段沒有用到（所以沒實測），第 2、3 段不需要。`live.js` 仍保留「過 3 分鐘還是舊的才呼叫一次重建」。
- 出處：`tools/build/README.md`「試水 p」。這裡沒有重做實測。

## 還沒有結果

o、q、s 的後半、t（0-1b）。

## w　手機的記憶體到多少會被系統收掉（2026-12-29）

結果：**推估**整頁 800 MB 可以先守，建議**不改** `tools/check/budget.json`。沒有在任何一支實機上量過。

量測頁（一次性，使用者想按再按）：<https://wayuanzi-web.github.io/ironfleet/preview/00-memory/>。來源 `tools/build/memory-probe/index.html`。
它每步加 50 MB（貼圖加網格），預設到 1,200 MB 停，另一顆鍵到 2,000 MB；頁面被重新整理後再打開會顯示停在哪。雲端瀏覽器跑得完、重新整理後記得住；`gh-pages` 部署成功。這台機器連不到 `github.io`，手機上打開的樣子沒驗。

### 雲端量到的：經典版「擊沉大和」
ironfleet 還沒有可玩的畫面，所以量固定版本的經典版（repo 以外下載，只讀）。做法：手機畫面大小與像素倍率（橫向 844×390、倍率 3），攔下每一次向 WebGL 要貼圖與緩衝的呼叫來加總。軟體繪圖的 Chrome，不是 Safari。

| MB | 省電 | 標準 | 精緻 |
|---|---|---|---|
| 貼圖：開場約 25 秒內用到的 | 455 | 459 | 343（軟體繪圖慢，還沒畫到的沒上傳，偏低） |
| 貼圖：場景裡的全部上傳 | 469 | 567 | 579 |
| 網格 | 24 | 26 | 24 |
| 離屏緩衝 | 3 | 7 | 19 |
| 主畫面緩衝（推估：4 倍多重取樣，每像素 40 位元組） | 13 | 28 | 28 |
| JavaScript 佔用（跳動大） | 97 | 109 | 305 |
| 算繪像素 | 844×390 | 1266×585 | 1266×585 |

- 標準與精緻合計約 740–960 MB（上表「全部上傳」加其他各列）。
- 經典版的省電檔幾乎沒省貼圖（469 對 567）。ironfleet 的省電檔要真的用一半尺寸。
- 另外跑過 667×375（倍率 2）與 932×430（倍率 3）：貼圖幾乎一樣，只有主畫面緩衝跟著畫面大小變（10–34 MB）。

### ironfleet 五檔（手冊4 規定 22 的預設值，不是實測）
貼圖常駐／尖峰：省電 110／110、標準 220／260、精緻 260／340 MB；不限與自動只守記憶體。
主畫面緩衝（推估，同上算法，844×390 倍率 3）：原生解析度約 113 MB、省電檔 0.75 倍約 64 MB；不開多重取樣分別約 45、25 MB。最大的手機（932×430）原生約 138 MB。**引擎記帳要把它算進去**，比經典版（倍率上限 1.5）多很多。

### 手機型號範圍
使用者用 iPhone，型號不知道。記憶體容量（[itechguides 整理](https://www.itechguides.com/iphone-ram-list-how-much-ram-every-model-has-through-iphone-17e/)，Apple 不公布）：SE 第 3 代與 13 是 4 GB；14、15 是 6 GB；15 Pro、16、17 是 8 GB；17 Pro、Air 是 12 GB。守最小的 4 GB。

### 查到的限制
| 數字 | 是什麼 | 可信度 | 來源 |
|---|---|---|---|
| 2,048 MB | iPhone（iOS 27.2.1）系統紀錄：網頁行程超過這個數被收掉；是 App 裡嵌的網頁 | 單一回報、有紀錄 | [Hemma #105](https://github.com/willsanderson/Hemma/issues/105) |
| 2,528 MB | 一支 iPhone18,2 的系統報告：網頁行程被收掉時的量 | 單一回報 | [volya-engine #443](https://github.com/mmotorny/volya-engine/issues/443) |
| 2,098 MB | 4 GB 的 iPhone 12 上原生 App（不是網頁）的上限 | 旁證 | [Apple 開發者論壇](https://developer.apple.com/forums/thread/688973) |
| 約 1.0–1.5 GB | 模擬器網頁在新 iPhone 上被收掉的量，作者自己估的 | 估計 | [EmulatorJS #1220](https://github.com/EmulatorJS/EmulatorJS/issues/1220) |
| 約 300–500 MB | 舊機型、舊系統的論壇轉述 | 低 | [Solaya 部落格](https://blog.solaya.ai/blog/webgl-memory-limits-mobile) |
| 約 200–384 MB | 只限 2D 畫布的總量，不是整頁 | 與本題不同 | [WebKit 195325](https://bugs.webkit.org/show_bug.cgi?id=195325) |

Apple 沒有公布網頁的上限。

### 門檻怎麼推
- 留三成餘裕：有紀錄的最低值 2,048 MB 得 1,430 MB；估計值的下緣 1.0 GB 得 700 MB。
- 可守的範圍是 700–1,400 MB（**推估**）。現行 800 MB 落在下緣。要守 800 MB，手機的實際上限得有約 1,150 MB。
- **建議給主控：維持 800 MB，不改。** 降到 700 的依據只是別人的估計，而且經典版量到的量已經超過；升高要等量測頁或實機結果。
- 引擎記帳的數字和系統實際算的差多少不知道；量測頁量到的也是「自己加上去的量」，不含瀏覽器本身。
- 量測頁若停在 X MB，門檻改用 0.7×X。

