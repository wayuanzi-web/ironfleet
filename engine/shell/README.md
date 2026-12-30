# 外殼：一頁叫一次，從開場帶到結算

把存檔、面板、底座、外觀、場面、核心接起來，走完一條鏈：載入 → 坐進去 → 打 → 結算 → 重來。它不知道打的是哪一場、單位怎麼動；內容由戰役包給，行為、武器、感測、座位包、玩法零件由頁面交進來。

## 怎麼叫
```js
import { openShell, SAVE_SCHEMA } from '../engine/shell/index.js';
import { openCampaign } from '../engine/schema/index.js';
import { openSave } from '../engine/save/index.js';
let shell;
const save = openSave({ engine, schema: SAVE_SCHEMA, content: () => content, onFail: () => shell?.unsaved() });
shell = openShell({ root, canvas, campaign: openCampaign(讀檔的, '包.場'), engine, content, save, pads, fx, models, behaviors, weapons, sense, seats, home: 回首頁 });
shell.run();                                                          // 自己每一格走；測試可以自己叫 frame(秒)
await shell.start({ campaign: '包.場', scene, chain, arms });          // 開一條鏈
await shell.resume();                                                 // 接著打：{ at, why }，見下面
```
每一樣要交什麼寫在 `index.js` 的 `ShellOptions`。只打一場、不要首頁時用這一支。

整頁（首頁 → 戰役頁 → 出擊 → 結算 → 回來）用 `app.js`，會跑的完整例子是 `test/shell/demo/main.js`：
```js
import { openApp } from '../engine/shell/app.js';
const app = await openApp({ root, canvas, engine, pads, fx, models, behaviors, weapons, sense, seats, list, open: async (id) => ({ campaign, content }), at: 網址指定的那一場 });
app.shell.run();
```
`list`＝公開清單，`open(id)`＝讀一場進來（只有點進去才讀）。存檔由它自己開；打到一半離開的，首頁第一張大卡變成「接著打」。

- 頁面先把內容讀好再交進來；外殼只在開一段時抓模型、場景與沉沒檔。
- `engine` 從 `engine/VERSION` 拿，由打包寫進頁面；`content` 是這一包內容的雜湊。兩個都會進存檔，配不上就不接。
- `home` 一定要給：「回時間線」按了去哪。沒給會停在空白畫面。
- `shell.base`、`shell.stage` 用的時候現拿，不要存起來：玩家改畫質會換一份。
- `modes`、`rules` 沒給就是「沒有玩法零件」：照任務判輸贏，不多記分。
- 一段、好幾段的鏈都走得完：外殼自己做一份核心的 `makeRoute(routeParts())`，走鏈（`nextStep`、`outlook`、`redo`、`settleChain`）和組開場（整包交給 `buildSetup`）用同一份，在 `shell.route`。頁面不用給 `route`。

## 離開與接著打
- 打到一半按「回時間線」：進度留著，下次 `resume()` 接得回來。暫停頁、載入失敗、壞掉的卡都一樣。**只有在結算頁離開才清掉。**
- `resume()` 回傳 `{ at, why }`：

| `at` | 意思 | `why` |
|---|---|---|
| `here` | 接到同一刻 | 空字串 |
| `seg` | 從這一段的開頭；或本來就停在段與段之間、結算頁 | 退回開頭的原因：`engine` `schema` `content`（版本不同）、`expired`（放太久）、`broken`；本來就停在那裡的是空字串 |
| `none` | 沒得接 | `none` 沒有、`gone` 路線不在了、`expired`、`broken` |

  退回開頭而且有原因的，畫面自己會提示一句。內容換過、丟掉了什麼，一樣一筆在 `shell.notes`。
- 戰績一份結果只記一次：最後記過哪一份存在 `save.progress().recorded`，停在結算頁關掉再接回來不會多記。
- 戰績的鍵是 `戰役/場次/角色/兵器/r幾倍/難度`，寫進手機與備份碼，**寫法不能改**。

## 什麼時候停
暫停頁、直的拿、切到背景、畫面中斷，都是把時鐘停住。直的轉回來、畫面救回來以後倒數三秒才走；切到背景回來停在暫停頁。畫面 8 秒救不回來就重新載入；一分鐘內第二次，出一張卡請玩家自己重開。

## 改設定
字級、色盲、音量、按鍵：馬上變。**畫質、省流量**要重開底座：按「繼續」時先存在記憶體、整套重開、接回同一刻，再倒數；沒在打的時候改的，下一次載入就用新的。

## 出錯怎麼辦
照[契約第 3 節](../CONTRACT.md)的失敗表。組開場、載模型、開戰、坐進去、第一格，哪一步壞了都留在載入頁，給「重試」「回時間線」；抓不到檔才說網路，其他的說開不起來。`guard.js` 一件一件包起來：載入壞了可以再試、每一格連壞 3 次才關掉那一件、收尾一定全部收、規則壞了少那一張圖照樣結算。座位或模擬壞了、整個場面連壞 3 格，就停下來，給「重來」和「回首頁」。`draft: true`＝任何錯直接停，測試用。發生過什麼都在 `shell.notes`，按「回報問題」會一起複製。

## 檔案
| 檔 | 做什麼 | 碰畫面 |
|---|---|---|
| `index.js` | 入口：暫停、設定、倒數、結算、壞掉的卡 | 會 |
| `flow.js` | 走一條鏈的狀態：`idle load fight between result broken`，什麼時候存 | 不會 |
| `run.js` | 整場紀錄：開一份、加一步、填結果 | 不會 |
| `guard.js` | 失敗表 | 不會 |
| `stage.js` | 一段的場面：載入、放單位、鏡頭、特效、沉沒片子、收乾淨 | 會 |
| `looks.js` | 看的鍵：換視角、看後面、看目標 | 不會 |
| `veil.js` | 片子下緣那一條、「正在恢復畫面」、恢復後的倒數 | 會 |
| `horde.js` | 無雙那一條：剩幾個、連殺、下一批幾秒從哪邊來、限時 | 會 |
| `cues.js` | 事件變成提示 | 不會 |
| `result.js` | 結算頁的內容、分數、成績 | 不會 |
| `assist.js` | 輔助一開始開不開（照難度），玩家改過的優先 | 不會 |
| `stars.js` | 三顆星寫的時間照真的判的（無雙、難度會乘） | 不會 |
| `app.js` | 把首頁和外殼接成一整頁 | 會 |
| `front/index.js`、`front/style.js` | 首頁、戰役頁、掛載面板 | 會 |
| `front/pick.js` | 現在選了什麼、還能選什麼、每一格寫什麼 | 不會 |

## 戰役頁的字從哪來
戰役檔與語言檔寫了就出現，沒寫的那一行不出，不會印代號。`T`＝戰役檔的 `text`：

| 寫什麼 | 找的順序 |
|---|---|
| 你是誰、要做什麼、小心什麼（`who`、`goal`、`care`） | `T.鏈.角色.who` → `T.鏈.who` → `T.who` |
| 角色、場次的名字 | `T.role.角色` → `ui.role.角色`；`T.scene.場次` |
| 三顆星 | `T.star.段.…` → `T.star.鏈.…` → `T.star.…`，和結算頁同一套 |
| 小卡 | `card.場`：第一句放首頁，其他放戰役頁左下 |
| 掛載的名字 | 兵器表那一組的 `text`，沒寫就是「推薦第一組」 |

出擊前的那一題，標題、選項、代價、預設、倒數幾秒全部照戰役檔的 `choices`；步驟放在第一段前面就是出擊前問。`task` 給了才有「任務設定」那一顆（劇本、天氣、時間），在圖的下面。

## 無雙
- 開段時先拿組好的開場試跑兩秒、量每步幾毫秒（最多花 0.4 秒，載入頁還在），有餘裕就把名額放大，最多 2 倍；再照戰役檔那一段的 `budget` 放寬。結果寫進整場紀錄，重來、接著打都用同一份，不再量。
- 玩家換了一架、坐回去的那一刻存一次。
- 結算多三行：最長連殺（好幾段取最好的）、清掉幾批、加成。「幾批」照清掉的數量折算，全部清光才會等於總批數。
- 上面那一條先由外殼畫；操控層的 `waveBar`、`combo` 做好以後換過去，拿掉 `horde.js`。

## 一定要守的
- 核心一律 `marks: false`；每 10 秒算一次雜湊會讓畫面頓。
- 存檔先只在暫停、過段、切到背景、換機時存。規定是每 12 秒也存一次，等壓力測試頁在手機量到「存一次幾毫秒」再打開。
- 有沒有按過離開、在不在等結果，每一格問核心（`Snapshot.closing`、`why()`），外殼不自己記。
- `flow.js` 先問下一步，再收舊的一段；選擇時畫面停在最後一格。
- 沉沒的片子放映時不推進模擬，按鍵整層收起。
- 結算看 `ok`，不自己拿 `have`、`need` 比。

## 測
```text
node --test test/shell/*.test.mjs                一段走到底、存檔接回、失敗表、首頁一整圈、瀏覽器連換 10 段（約 3 分鐘）
node test/shell/step.mjs 船 我方機 敵機            模擬每一步花多久
node test/shell/demo/build.mjs                   打包試玩頁
```
