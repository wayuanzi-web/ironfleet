# 加一場戰役

一場戰役是一份資料檔加一份語言檔，不寫程式。要寫程式才做得出來的，先停，提引擎工作。

## 先有這些
- 這一場的設計（手冊8 與 `docs/plans/06-*.md`）。
- 兵器：`packs/<包>/units/` 有沒有；沒有就照 [add-unit.md](add-unit.md) 先開一張。
- 場景（登陸、轟炸、戰車一定要）：`packs/<包>/terrain/<場景>/anchors.json`；沒有請 26 開替身。

## 步驟
1. **產生骨架**：
   ```
   node tools/new-battle.js --pack pacific --id example-1944 --scene 3甲 --date 1944-10-25 --play strike \
     --main pacific.big-ship --guards pacific.small-ship --historic pacific.old-plane --breakthrough common.jet
   ```
   一段、史實與穿越、無雙 2 與 3 倍都寫好了，草稿檢查直接過。假想的場不寫 `--historic`。鎖住名單上的會自己標 `locked`。
2. **照設計改數字**：位置、數量、天候、勝負、三顆星。每改一塊就跑 `node tools/check/draft.js <檔>`。
3. **位置**：有場景的段一律寫 `"@接點"`，不寫死座標。純海面可以寫 `[東, 北]` 公尺，或在 `world.anchors` 宣告。
4. **補語言檔**：`node tools/new-text.js <檔>` 把缺的句子列進去，再把「（待填）」換掉。鎖住的場標題要另外進雜湊名單：`node tools/check/hidden.js add <包>.<戰役>`。
   戰役頁要三句，一行、24 個字以內，不用真實人名：`<語言檔名>.who`（你是誰）、`.goal`（要做什麼）、`.care`（小心什麼）。史實、穿越、無雙共用，不要只講一種。缺了只列出、不擋。
5. **完整檢查**：`node tools/check/draft.js <檔> --full`。還沒做的能力會列出 `CAP` 編號。
6. `npm run check` 與 `npm run check:content`。

## 艦隊隊形與轉向
寫「在旗艦的哪裡」，不必一艘一艘算座標：
```json
{"id": "flag", "unit": "…", "at": "@fleet", "hdg": 180, "order": {"do": "goto", "aheadM": 30000}},
{"id": "left", "unit": "…", "offset": {"of": "flag", "fwdM": 1200, "rightM": -900}}
```
- 沒寫的都跟旗艦：航向、速度、往哪裡走。要換整隊的航向，補丁只改旗艦的 `hdg` 一格。
- `of` 那一隊只能有一艘，而且自己寫 `at`；只准一層，不能相對另一個也是相對的。
- 全部補丁套完才換算。十艘有沒有疊在一起、有沒有超出外圈，每一種變化、兩樣疊起來都會查；提早走到目的地的只提醒。
- 這裡只管開場怎麼擺、往哪裡開。打起來以後隊形怎麼維持，看 `order` 與 `formation`。
- 指定打法（左翻、右翻）的 `patch` 准改旗艦的 `hdg` 與 `order.at`、`order.aheadM`，命令的種類不准換。
- 無雙的出生點也可以寫 `offset`：`"from": [{"offset": {"of": "flag", "fwdM": -9000, "rightM": 0}, "turnDeg": 0}]`。進場那一刻才算，船隊開到哪就跟到哪；`turnDeg` 是和船隊的航向差幾度。途中才進場（`"enter": "event"`）的分隊寫 `offset`，也是這樣。

## 只給某一種玩法的變化
變化可以寫 `"arms": ["historic"]`、`"rampage": [0]`：不合的不抽、也不給選。變化套在無雙後面，會蓋掉無雙自己寫的同一格；只想改平常那一局的，寫 `"rampage": [0]`。某一種玩法整組都抽不到，檢查只列出來；一種都用不到就擋。只給一種兵器的變化不可以動到敵人。

## 四種組合怎麼寫
| 要不同的 | 寫在哪裡 |
|---|---|
| 史實與穿越只差天色、位置 | 同一段，`segments[].byArms.historic` |
| 史實與穿越打法不同 | 兩條鏈、兩段：`chains[].arms` 分開 |
| 無雙另走一段 | `chains[].rampageArms` |
| 敵人變多 | `segments[].rampage.scale`，一群一筆 |
| 史實無雙 | 只准加強玩家：`rampage.byArms.historic` 的 `playerBoost`、`timeScale`、`patch` 只動 `roles.<角色>.start` |
| 換年份 | 換 `rules[]` 的規則包，戰役檔其他地方不動 |

三套星：`goal.historic`、`goal.breakthrough`、`goal.rampage` 各三顆。點名彈種、枚數只准在 `goal.historic`。

## 開戰前給玩家選的天氣與時間
寫在 `variants`，`set` 用 `"weather"` 或 `"time"`。同一組只會有一個：玩家選了就不抽。
```json
{"id": "as-is", "set": "weather", "text": "example.weather.as-is", "brief": "example.weather.as-is.brief", "word": "example.weather.as-is.word", "patch": []},
{"id": "clear", "set": "weather", "by": "player", "scoreMul": 0.9, "text": "…", "brief": "…", "word": "…", "patch": [{"set": "segments.strike.env.cloud", "to": null}]}
```
- 第一筆是「照這一場」：不寫 `by`，什麼都不改就 `"patch": []`。可以放兩三筆，由種子抽；第一次玩要固定的寫 `"first": 1`。
- 給玩家選的（`"by": "player"`）天氣最多 2 格、時間最多 3 格。
- 每一格三句字：`text` 短名 4 個字、`word` 短詞 8 個字、`brief` 簡報 24 個字以內。
- 不可以動到敵人總數、輸贏條件、玩家武器。可以動的：環境、雨區與雲洞、潮位、敵人的位置、航向、隊形、警覺、命令；輸贏沒點名的敵人可以換同一類的另一型。每一格可不可以，列在 `engine/schema/checks/untouched.js` 的 `KEEP`。
- 敵人的進場時間可以改：早到都行；晚到最多到這一場打完以前 60 秒。打完的時刻＝收場 `endWhen`、任務限時、時間表的 `end`，都沒寫就用無雙的場長上限。「第幾秒來」不可以改成「某件事發生才來」。
- 要放飛機、登陸艇的船，放什麼、放幾架、它的命令都不可以改；放的時刻照上一條。
- 天氣、時間一律最後套（在抽籤、選項、題目後面），寫在 `variants` 的哪裡都一樣。只有難度與挑戰卡在它後面。
- `scoreMul` 照機器人量的填：比較難 1.15、差不多 1、比較簡單 0.9。
- 雲最厚 900 公尺、雲底最少 500 公尺；雲量八成以上，主要目標 3 公里內放一個半徑 750 公尺以上的 `cloud-hole`。原本的雲不合只提醒，天氣換上去的會擋。
- 整套要等 1-wx3（CAP-99）做完才能整合；在那以前草稿只提醒。

## 好幾段
- 中間那段沒有自己的 `goal`，就要寫 `endWhen`，而且要有一個時間保底。
- 後面的段還有同名的隊伍：要接著打寫 `carry`，要全新的寫進 `fresh`，不寫會擋。
- 帶入的那段可能被跳過，要寫 `ifSkipped`。

## 放進主線
那一場上了公開名單以後，在 `packs/<包>/timeline.json` 的 `mainline` 照日期加一格，語言檔加一句過場卡（1–3 行，連日期 120 字以內）：
```json
{ "scene": "some-battle-1942/1甲", "card": "line.card.some-battle" }
```
支線多寫 `side`（掛在哪一場），緊接在那一場後面；終戰以後的寫 `epilogue`，放在終戰卡後面。每一格都要有卡，不留空位。`arms` 不寫＝用玩家開始主線時選的。

## 用到還沒有的東西
| 缺的 | 怎麼辦 |
|---|---|
| 兵器 | `substitutes` 先用同類的頂；主要目標和玩家開的，公開以前要換成真的 |
| 能力（`CAP`） | 留著，草稿會提醒；整合以前要做完 |
| 命令、條件 | 不自己發明，回報主控 |
