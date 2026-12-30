# 外殼：一頁叫一次，從開場帶到結算

把存檔、面板、底座、外觀、場面、核心接起來，走完一條鏈：載入 → 坐進去 → 打 → 結算 → 重來。它不知道打的是哪一場、單位怎麼動；內容由戰役包給，行為、武器、感測、座位包、玩法零件由頁面交進來。

## 怎麼叫
```js
import { openShell, SAVE_SCHEMA } from '../engine/shell/index.js';
import { openCampaign } from '../engine/schema/index.js';
import { openSave } from '../engine/save/index.js';
let shell;
const save = openSave({ engine, schema: SAVE_SCHEMA, content: () => content, onFail: () => shell?.unsaved() });
shell = openShell({ root, canvas, campaign: openCampaign(讀檔的, '包.場'), engine, content, save, pads, fx, models, behaviors, weapons, sense, seats });
shell.run();                                                          // 自己每一格走；測試可以自己叫 frame(秒)
await shell.start({ campaign: '包.場', scene, chain, arms });          // 開一條鏈
await shell.resume();                                                 // 接著打；空字串＝接上了，不然是原因
```
會跑的完整例子：`test/shell/demo/main.js`。每一樣要交什麼寫在 `index.js` 的 `ShellOptions`。

- 頁面先把內容讀好再交進來；外殼只在開一段時抓模型、場景與沉沒檔。
- `engine` 從 `engine/VERSION` 拿，由打包寫進頁面；`content` 是這一包內容的雜湊。兩個都會進存檔，配不上就不接。
- `modes`、`rules` 沒給就是「沒有玩法零件」：照任務判輸贏，不多記分。
- 好幾段的鏈要給 `route`（核心的 `makeRoute()` 做的）；一段的不用。

## 出錯怎麼辦
照[契約第 3 節](../CONTRACT.md)的失敗表。`guard.js` 一件一件包起來：載入壞了可以再試、每一格連壞 3 次才關掉那一件、收尾一定全部收、規則壞了少那一張圖照樣結算。座位或模擬壞了就停下來，給「重來」和「回首頁」。`draft: true`＝任何錯直接停，測試用。發生過什麼都在 `shell.notes`，按「回報問題」會一起複製。

## 檔案
| 檔 | 做什麼 | 碰畫面 |
|---|---|---|
| `index.js` | 入口：暫停、設定、倒數、結算、壞掉的卡 | 會 |
| `flow.js` | 走一條鏈的狀態：`idle load fight between result broken`，什麼時候存 | 不會 |
| `run.js` | 整場紀錄：開一份、加一步、填結果 | 不會 |
| `guard.js` | 失敗表 | 不會 |
| `stage.js` | 一段的場面：載入、放單位、鏡頭、特效、沉沒片子、收乾淨 | 會 |
| `looks.js` | 看的鍵：換視角、看後面、看目標 | 不會 |
| `cues.js` | 事件變成提示 | 不會 |
| `result.js` | 結算頁的內容、分數、成績 | 不會 |

## 一定要守的
- 核心一律 `marks: false`；存檔只在暫停、過段、切到背景。每 10 秒算一次雜湊會讓畫面頓。
- `flow.js` 先問下一步，再收舊的一段；選擇時畫面停在最後一格。
- 沉沒的片子放映時不推進模擬，按鍵整層收起。
- 結算看 `ok`，不自己拿 `have`、`need` 比。

## 測
```text
node --test test/shell/*.test.mjs                一段走到底、存檔接回、失敗表、瀏覽器連換 10 段（約 40 秒）
node test/shell/step.mjs 船 我方機 敵機            模擬每一步花多久
node test/shell/demo/build.mjs                   打包試玩頁
```
