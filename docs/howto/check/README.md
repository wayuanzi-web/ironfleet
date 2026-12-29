# 檢查工具（08 維護）

## 指令
| 指令 | 做什麼 | 什麼時候跑 |
|---|---|---|
| `npm run check` | 合併前必過。其中 `node tools/check/run.js` 是：字表、依賴方向、鎖住與公開名單、引擎能力 | 每次推送 |
| `npm run check:content` | 內容包：名單、還沒做的能力、場景接點、單一模型的記憶體、外掛的檢查 | 動到內容包時流程自己跑 |
| `npm run check:affected` | 只跑這次改動碰得到的測試；拿不準就全部跑 | 邊做邊試時用。交件前還是要跑整套 |
| `npm run check:publish -- <資料夾>` | 公開前掃描，見 [publish.md](publish.md) | 每次推 `gh-pages` 之前 |

會擋的寫「沒過」；寫「只列出不擋」的看過就好，不用改到沒有。

## 交件前先併入最新主線
GitHub 檢查的是「分支併進當下最新主線」之後的樣子，不是分支自己那一筆。別人剛合併的檔可能讓你變紅，所以交件前先併入最新主線，再跑一次 `npm run check`。綠了以後主線又往前走，合併前重跑一次流程。

## 變紅了怎麼修
| 開頭 | 意思 | 怎麼修 |
|---|---|---|
| 引擎不認識內容 | `engine/`、`modes/`、`seats/` 出現國名、年代、艦名、機型，或內容包裡的代號（註解也算） | 把那個值搬到資料檔。只是撞名：在 `tools/check/words-allow.json` 加一筆，寫字、檔案、理由 |
| 依賴方向 | 引用了不可以引用的一層 | 執行時要用的由參數傳進來；型別寫在註解裡，只准指 `engine/public.d.ts`。見 [contract.md](contract.md) |
| 公開接口、模組、做法簿 | 接口、約定頁、模組說明或做法簿對不起來 | 見 [contract.md](contract.md) |
| 名單 | 戰役檔的 `tier` 和 `locked.json`、`public.json` 對不起來 | 照訊息改戰役檔。`locked.json` 只准加 |
| 引擎能力 | 用到還沒做的 CAP | 先做完那個能力，把 `docs/caps.json` 那一項的 `state` 改成 `done`。只做一部分寫 `part`，並用 `ready` 列出能用的欄位 |
| 硬保護 | 記憶體估算超過 `tools/check/budget.json` 的 `guard` | 貼圖改小或改壓縮格式。`guard` 不可以和功能同一筆調高 |
| 接點命名 | 名稱開頭不在手冊4 第 3.15、3.16 節的清單 | 改名。真的要新的開頭，先提修正（`docs/AMENDMENTS.md`），再改 `tools/check/joints.js` |

## 把關的標準：還沒有工具
「同一筆合併改了功能，又把測試、門檻、基準圖改鬆」現在**不會自動變紅**，另開 0-9c 做（修正 A70）。在那之前由審核者與主控合併時用眼睛看，規則照舊：
- 改鬆的部分單獨一筆，附改前改後兩組結果，由主控決定。
- 改功能時不動既有的測試，要加就加新的。
- `locked.json`、`names.json`、`run-list.json` 只准加，不准拿掉。

動到既有測試檔、`tools/check/` 或上面這幾份名單的合併請求，合併前要打開差異看。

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
- **同一筆改功能又改鬆標準就變紅**：另開 0-9c 補，見上面「把關的標準」。
- **工作項的相依檢查**（手冊2 第 9.1 節最後一段，工作清單 `docs/plans/items.json`）：另開 0-9b 補。

## 加一種檢查
1. 寫一個匯出 `check(root)` 的檔，加進 `tools/check/run-list.json`，並更新 `rules.test.js` 裡固定的那份清單。
2. 在 `tools/check/test/` 加故意寫錯的樣本，證明抓得到；再加一個寫對的，證明不誤抓。樣本在執行時產生，放暫存資料夾。
