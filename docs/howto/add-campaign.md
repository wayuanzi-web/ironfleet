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
5. **完整檢查**：`node tools/check/draft.js <檔> --full`。還沒做的能力會列出 `CAP` 編號。
6. `npm run check` 與 `npm run check:content`。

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
- **只有這些格可以改，其他一律擋**（表在 `engine/schema/checks/untouched.js` 的 `KEEP`）：

| 可以改 | 怎麼寫 |
|---|---|
| 環境 | `env` 的 `time` `clock` `moon` `sea` `visibilityKm` `cloud` `wind`，一格一格寫 |
| 雨、煙、雲洞、雲牆 | `areas`：用 `add` 多放一塊，或改、拿掉有名字的那一塊 |
| 途中變天、探照燈、報告 | `events`：`add` 一件，或改原有的；`do` 只能是 `env` `area` `area-off` `light` `report` `fx` |
| 潮位、多一個接點 | `world.tideM`、`world.anchors.<新名字>`（純海面）。原有的接點不可以改 |
| 敵我的位置 | 分隊的 `at` `hdg` `alt` `alert` `livery` `name`；走廊的 `path` `altM`；角色的 `start.alt` `livery`。不可以放到戰場外面，也不可以比那一型飛得到的還高 |
| 換一型 | 分隊的 `unit`，同一類的才可以。輸贏只算「有幾個」的可以換；點名是哪一型、算噸數、看分區、載什麼、要放飛機的不可以 |

- 不可以整隊、整張清單（`groups` `events` `lanes` `areas`）、整份 `env` 換掉，就算內容一樣：會洗掉抽籤、選項加上去的。
- 敵人什麼時候來、放什麼、聽什麼命令、多快、排什麼隊形，都不可以改。要敵船躲進雨裡，把雨放在它的路上。
- 輸贏或別的事件從某場天氣起算的（`after`），那場天氣的時刻不可以改，內容可以。
- 天氣、時間一律最後套（在抽籤、選項、題目後面），寫在 `variants` 的哪裡都一樣。只有難度與挑戰卡在它後面。
- `scoreMul` 照機器人量的填：比較難 1.15、差不多 1、比較簡單 0.9。
- 雲最厚 900 公尺、雲底最少 500 公尺；雲量八成以上，主要目標 3 公里內放一個半徑 750 公尺以上的 `cloud-hole`。原本的雲不合只提醒，天氣換上去的會擋。
- 整套要等 1-wx3（CAP-99）做完才能整合；在那以前草稿只提醒。

## 好幾段
- 中間那段沒有自己的 `goal`，就要寫 `endWhen`，而且要有一個時間保底。
- 後面的段還有同名的隊伍：要接著打寫 `carry`，要全新的寫進 `fresh`，不寫會擋。
- 無雙在兩段都倍增、又用 `carry` 帶過來的隊：兩段的 `rampage.scale` 都要有一筆管它，`count` 寫一樣，管的隊也一樣（或那一筆只管它一隊）。總數照前段帶過來的，不會再乘；換算表照沒開無雙的數字寫。
- 帶入的那段可能被跳過，要寫 `ifSkipped`。
- `sets` 的合稱只在自己那一段有效。整條鏈的任務、步驟的 `when`、選項的 `showIf` 點名它，而它在兩段是不同的隊，要寫 `segment` 說是哪一段，不寫會擋。
- 檢查會把每一段、每一個角色真的組一次（前面的段當成打完了、什麼都沒數到），訊息開頭是「組開場」。
- 照著寫的樣本：`tools/check/test/two-legs/campaign.json`，兩段、兩個角色，帶入、段間選擇都有。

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
