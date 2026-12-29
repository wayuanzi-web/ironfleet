# 檢查工具（08 維護）

## 指令
| 指令 | 做什麼 | 什麼時候跑 |
|---|---|---|
| `npm run check` | 合併前必過。其中 `node tools/check/run.js` 是：字表、依賴方向、鎖住與公開名單、引擎能力；`node tools/check/standards.js` 是把關的標準；`node tools/check/items.js` 是工作項的相依檢查 | 每次推送 |
| `node tools/check/draft.js <檔>` | 只看一份內容包的檔，還沒寫完也能跑。見 [format.md](format.md) | 寫戰役、兵器、語言檔時邊寫邊跑 |
| `npm run check:content` | 內容包：每一份檔的格式、名單、還沒做的能力、場景接點、單一模型的記憶體、外掛的檢查 | 動到內容包時流程自己跑 |
| `npm run check:affected` | 只跑這次改動碰得到的測試；拿不準就全部跑 | 邊做邊試時用。交件前還是要跑整套 |
| `npm run check:publish -- <資料夾>` | 公開前掃描，見 [publish.md](publish.md) | 每次推 `gh-pages` 之前 |

會擋的寫「沒過」；寫「只列出不擋」的看過就好，不用改到沒有。

## 交件前先併入最新主線
GitHub 檢查的是「分支併進當下最新主線」之後的樣子，不是分支自己那一筆。別人剛合併的檔可能讓你變紅，所以交件前先併入最新主線，再跑一次 `npm run check`。綠了以後主線又往前走，合併前重跑一次流程。
併入時有衝突的，解完要**先提交再跑**。合併還沒提交時，「把關的標準」會把主線別人的改動也算成你的，跳假的紅。

## 變紅了怎麼修
| 開頭 | 意思 | 怎麼修 |
|---|---|---|
| 引擎不認識內容 | `engine/`、`modes/`、`seats/` 出現國名、年代、艦名、機型，或內容包裡的代號（註解也算） | 把那個值搬到資料檔。只是撞名：在 `tools/check/words-allow.json` 加一筆，寫字、檔案、理由 |
| 依賴方向 | 引用了不可以引用的一層 | 執行時要用的由參數傳進來；型別寫在註解裡，只准指 `engine/public.d.ts`。見 [contract.md](contract.md)。說「不在任何一層」的，是新的引擎資料夾還沒登記：請 08 在 `tools/check/deps.js` 的 `SIM`（模擬）或 `DRAW`（畫面）加上 |
| 公開接口、模組、做法簿 | 接口、約定頁、模組說明或做法簿對不起來 | 見 [contract.md](contract.md) |
| 名單 | 戰役檔的 `tier` 和 `locked.json`、`public.json` 對不起來 | 照訊息改戰役檔。`locked.json` 只准加 |
| 引擎能力 | 用到還沒做的 CAP | 先做完那個能力，把 `docs/caps.json` 那一項的 `state` 改成 `done`。只做一部分寫 `part`，並用 `ready` 列出能用的欄位 |
| 把關的標準 | 同一筆改了功能，又動了既有的測試、測試資料或檢查項目 | 見下一節。把動到既有標準的部分另開一筆先合併 |
| 工作項 | 工作清單的條件、能力、模型、場景或審核對不起來 | 見 [items.md](items.md) |
| 硬保護 | 記憶體估算超過 `tools/check/budget.json` 的 `guard` | 貼圖改小或改壓縮格式。`guard` 不可以和功能同一筆調高 |
| 接點命名 | 名稱開頭不在手冊4 第 3.15、3.16 節的清單 | 改名。真的要新的開頭，先提修正（`docs/AMENDMENTS.md`），再改 `tools/check/joints.js` |

## 把關的標準
**同一筆合併改了功能，既有的測試就不要動。要加新的，放在測試檔最後，或另開新檔。**工具是 `tools/check/standards.js`，只比字，不分析句子。

| 改了功能時 | 可以 | 會紅 |
|---|---|---|
| 測試檔（`*.test.js`、`test/` 底下的程式） | 在最後加新的 `test(…)`、常數、函式、迴圈；另開新檔 | 其他都紅：改註解、改名、搬檔、在既有的測試裡多一條、對照表多一列 |
| 正面的門檻 | 整行是 `assert.ok(a < 0.05);` 這種，數字往嚴的方向改；整行是 `assert.ok([12, 14].includes(a));`，答案變少 | 其他寫法的數字，變大變小都紅 |
| 測試資料、基準圖（`test/`、`fixtures/`、`baseline/`、`golden/`、`*.golden.*`） | 加新檔 | 既有的檔改一個字就紅 |
| 上限檔的 `guard` | 調低、加新的 | 調高、拿掉 |
| `check` 開頭的指令、`run-list.json`、`full.json`、`check.yml`、`check-full.yml` | 加步驟 | 少步驟、換順序、失敗也放行 |

`locked.json`、`names.json`、紅線的壞樣本，還有紅線、名單、這個檢查本身，**單獨一筆拿掉也紅**。

**真的要改既有的測試時**，分兩筆：
1. 先開一筆只動測試的，附改前改後兩組結果。檢查會過，但會列出來，主控決定並記一行。預期值要變的，這一筆寫成新舊都收：`assert.ok([40, 45].includes(sink(6)));`。
2. 再開功能那一筆，順便把舊答案拿掉。

**看不到的**，合併前要用眼睛看：
- 測試沒動，但它引用的功能檔或資料檔裡的門檻、清單、次數變了。
- 加在最後的測試裡，叫了會改共用設定的函式。
- `test/` 以外、檔名也不是 `*.test.js` 的測試輔助程式。
- `package.json` 的套件版本、`check` 以外的指令。

## 其他工具
| 指令 | 用途 |
|---|---|
| `node tools/check/refs.js <代號>` | 誰直接、間接用到它。`--all` 把整份寫到 `out/refs.json` |
| `node tools/check/budget.js <資料夾或 .glb …>` | 面數、繪製次數、貼圖、下載、記憶體估算 |
| `node tools/check/png-diff.js <基準資料夾> <新的資料夾> [並排圖放哪裡]` | 截圖差超過 2% 就紅，並排圖是舊、新、差異三張 |
| `node tools/check/upgrade-level.js` | 判這條分支算第幾級升級。主控取人與工具判的最高那一級 |
| `node tools/new-task.js --id 1-7 --lane 03 --title … --only "資料夾,資料夾"` | 印出交辦單的底，工作那一列從 `docs/plans/items.json` 抄，做法簿條號與全文自動帶 |
| `node tools/new-battle.js`、`new-unit.js`、`new-mode.js`、`new-text.js` | 新戰役、新兵器或武器、新玩法、補語言檔。做法在 [add-campaign.md](../add-campaign.md)、[add-unit.md](../add-unit.md) |
| `node tools/new-model.js --proxy --pack pacific --kind sea --id example-1944 --size 100,12,20 --target 5` | 方塊替身。尺寸是長、寬、高（公尺）。模型檔在 `out/proxy/`，不進 repo |

## 外掛點（格式定案後接上）
| 要接的 | 接在哪裡 | 誰、什麼時候 |
|---|---|---|
| 戰役、兵器、語言檔的格式檢查 | `tools/check/format/*.check.js`，見 [format.md](format.md) | 08，已接上 |
| 場景檢查 | `tools/check/scene/*.check.js` | 26 |
| 效果檢查 | `tools/check/fx/*.check.js` | 27 |
| 模型檢查 | 指令 `check:models` | 25，1-4 |
| 一場戰役的預算 | `tools/check/format/budget-table.js` 組成 `items` 交給 `budget.js` 的 `total()` | 08，已接上；場景、效果、畫面緩衝、聲音、存檔等引擎能記帳（1-9） |
| 模型的登記檔 | `licenses.js` 的 `SOURCES` | 25，1-4 |
| `engine/LOCKED.json` | `formats`＝檔案格式（`tools/check/format/lock.js --write`）；`public`＝公開接口（`public.js` 的 `surface()`）；其他的字串都算鎖住的名稱 | 00，鎖地基時產生 |
| 新的產生器 | `tools/new-<種類>.js`，組出「路徑: 內容」交給 `new-lib.js` 的 `write()` | 各線 |

外掛檔匯出 `check(root)`，回傳 `{ bad: [會擋的], notes: [只列出的] }`，放進資料夾就會跑。沒有外掛時，畫面會寫「還沒有這項檢查」。

## 加一種檢查
1. 寫一個匯出 `check(root)` 的檔，最後一行照 `standards.js` 寫，在 `package.json` 的 `check` 加一步。`run-list.json` 那四項有測試固定，不再往裡面加。
2. 在 `tools/check/test/` 開新檔，加故意寫錯的樣本，證明抓得到；再加一個寫對的，證明不誤抓。樣本在執行時產生，放暫存資料夾。
