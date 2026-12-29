# 檢查工具（08 維護）

## 指令
| 指令 | 做什麼 | 什麼時候跑 |
|---|---|---|
| `npm run check` | 合併前必過。其中 `node tools/check/run.js` 是：字表、依賴方向、鎖住與公開名單、引擎能力、把關的標準 | 每次推送 |
| `npm run check:content` | 內容包：名單、還沒做的能力、場景接點、單一模型的記憶體、外掛的檢查 | 動到內容包時流程自己跑 |
| `npm run check:affected` | 只跑這次改動碰得到的測試；拿不準就全部跑 | 邊做邊試時用。交件前還是要跑整套 |
| `npm run check:publish -- <資料夾>` | 公開前掃描，見 [publish.md](publish.md) | 每次推 `gh-pages` 之前 |

會擋的寫「沒過」；寫「只列出不擋」的看過就好，不用改到沒有。

## 變紅了怎麼修
| 開頭 | 意思 | 怎麼修 |
|---|---|---|
| 引擎不認識內容 | `engine/`、`modes/`、`seats/` 出現國名、年代、艦名、機型，或內容包裡的代號（註解也算） | 把那個值搬到資料檔。只是撞名：在 `tools/check/words-allow.json` 加一筆，寫字、檔案、理由 |
| 依賴方向 | 引用了不可以引用的一層 | 需要的東西由參數傳進來。引擎公開的入口列在 `tools/check/deps.js` 的 `ENTRY`，接口落地（1-1）時由 07 填；沒填以前，玩法零件與座位包一律不准引用引擎的檔 |
| 名單 | 戰役檔的 `tier` 和 `locked.json`、`public.json` 對不起來 | 照訊息改戰役檔。`locked.json` 只准加 |
| 引擎能力 | 用到還沒做的 CAP | 先做完那個能力，把 `docs/caps.json` 那一項的 `state` 改成 `done`。只做一部分寫 `part`，並用 `ready` 列出能用的欄位 |
| 把關的標準 | 同一筆合併改了功能，又改鬆既有的測試 | 改鬆的部分另開一筆，附改前改後兩組結果，由主控決定 |
| 硬保護 | 記憶體估算超過 `tools/check/budget.json` 的 `guard` | 貼圖改小或改壓縮格式。`guard` 不可以和功能同一筆調高 |
| 接點命名 | 名稱開頭不在手冊4 第 3.15、3.16 節的清單 | 改名。真的要新的開頭，先提修正（`docs/AMENDMENTS.md`），再改 `tools/check/joints.js` |

## 把關的標準：工具怎麼判斷
- 看這幾種：測試檔與 `test/` 底下的程式、資料，`baseline/`、`golden/`，上限檔的 `guard`，每日全套的清單，`package.json` 裡 `check` 開頭的指令，`tools/check/run-list.json`，流程檔 `check.yml`、`check-full.yml` 的步驟。
- 測試檔是**一句一句**比，不管分幾行寫。既有的句子改掉或不見，要說得出為什麼沒有變鬆，說不出來就當成改鬆。
- 說得出來的只有這些：
  - 容許值變小、下限變高、可接受的答案變少。
  - `assert` 只改了被檢查的那一半，預期的那一半一字不差。
  - 其他句子只改了變數或函式的名稱，字面值、比較符號都沒變。
  - `for … of` 拿來跑的對照表多了幾列，既有的列原封不動、順序一樣。
  - 測試改名、整個測試搬到新檔名、改 `require`／`import`、刪掉沒有任何值的宣告。
- 多包一層 `if`、`for`、`try`，或多了 `return`，都算改鬆，因為檢查可能不會跑。
- 所以改功能時順手改了既有測試的輸入，也會紅。這是故意的：把那一句留著，另外加新的測試；真的要改就另開一筆。
- 預期值本來就該變時：第一筆把舊答案、新答案都列成可接受，第二筆改功能並拿掉舊答案。
- `locked.json`、`names.json`、紅線的壞樣本拿掉任何一項，或 `run-list.json` 拿掉「鎖住與公開名單」「把關的標準」，單獨一筆也紅。
- **看不到的**，靠審核與每日全套：
  - `assert` 被檢查的那一半換成比較好過的輸入。
  - 用算式或別的函式算出來的預期值，算式本身在功能檔裡改掉。
  - 同一筆把這個工具自己、固定清單的測試、清單三樣一起改掉。動到 `tools/check/` 的合併請求，主控要看這一點。

## 其他工具
| 指令 | 用途 |
|---|---|
| `node tools/check/refs.js <代號>` | 誰直接、間接用到它。`--all` 把整份寫到 `out/refs.json` |
| `node tools/check/budget.js <資料夾或 .glb …>` | 面數、繪製次數、貼圖、下載、記憶體估算 |
| `node tools/check/png-diff.js <基準資料夾> <新的資料夾> [並排圖放哪裡]` | 截圖差超過 2% 就紅，並排圖是舊、新、差異三張 |
| `node tools/check/upgrade-level.js` | 判這條分支算第幾級升級。主控取人與工具判的最高那一級 |
| `node tools/new-task.js --id 1-7 --lane 03 --title … --only "資料夾,資料夾" [--manual <手冊2 的檔案>]` | 印出交辦單的底，做法簿條號與全文自動帶 |
| `node tools/new-model.js --proxy --pack pacific --kind sea --id example-1944 --size 100,12,20 --target 5` | 方塊替身。尺寸是長、寬、高（公尺）。模型檔在 `out/proxy/`，不進 repo |

## 外掛點（格式定案後接上）
| 要接的 | 接在哪裡 | 誰、什麼時候 |
|---|---|---|
| 戰役、兵器、語言檔的格式檢查 | `tools/check/format/*.check.js` | 08，1-2 |
| 場景檢查 | `tools/check/scene/*.check.js` | 26 |
| 效果檢查 | `tools/check/fx/*.check.js` | 27 |
| 模型檢查 | 指令 `check:models` | 25，1-4 |
| 一場戰役的預算 | `budget.js` 的 `total(items)`：哪一場用到哪些檔、各擺幾份 | 08，1-2；畫面緩衝、聲音、存檔等引擎能記帳（1-9） |
| 模型的登記檔 | `licenses.js` 的 `SOURCES` | 25，1-4 |
| `engine/LOCKED.json` 的格式 | `upgrade-level.js` 的 `strings()`，現在是「檔裡出現的字串都算鎖住的名稱」 | 1-2 |
| 新的產生器 | `tools/new-<種類>.js`，組出「路徑: 內容」交給 `new-lib.js` 的 `write()` | 各線 |

外掛檔匯出 `check(root)`，回傳 `{ bad: [會擋的], notes: [只列出的] }`，放進資料夾就會跑。沒有外掛時，畫面會寫「還沒有這項檢查」。

## 還沒有的檢查
- **工作項的相依檢查**（手冊2 第 9.1 節最後一段，工作清單 `docs/plans/items.json`）：另開 0-9b 補。

## 加一種檢查
1. 寫一個匯出 `check(root)` 的檔，加進 `tools/check/run-list.json`，並更新 `rules.test.js` 裡固定的那份清單。
2. 在 `tools/check/test/` 加故意寫錯的樣本，證明抓得到；再加一個寫對的，證明不誤抓。樣本在執行時產生，放暫存資料夾。
