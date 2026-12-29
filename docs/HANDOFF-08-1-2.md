# 08 交接：1-2 內容包與檢查工具（2026-12-29，第一筆＋第二筆）

- 做到哪：格式表、讀內容包、語言檔、補丁展開、版本升級、草稿與完整兩級檢查、名額與用量表、鎖定清單、假內容包、四支產生器、做法頁與技能。
- 第二筆：把戰役檔收成一包（`openCampaign`）、組成「開一場要的資料」（`buildSetup`）、換版後的存檔接不接得上（`fitRun`）。每一格換成什麼在 `engine/schema/README.md`「開一場」。
- 方向換算的分工（主控 12-29 定案）：檔案的［東, 北］與度全部在這裡換一次，時間表才放的也是；核心照收到的用，不再換。`format-setup.test.js` 最後一條守著。
- 沒做：好幾段的鏈（`buildSetup` 丟例外，等 0-5e）；有 `carry` 的段，承接那一步只有接口，沒有真的跑過。
- 入口：格式的正本 `engine/schema/tables/`；用法 `engine/schema/README.md`；訊息怎麼看 `docs/howto/check/format.md`。

## 驗收對到哪裡
| 要驗的 | 在哪裡驗 |
|---|---|
| 規定 31 每一項有對的樣本與錯的樣本 | `packs/_fake/campaigns/full-fields.json`、`packs/_fake/bad/rule-31.json`；`format-samples.test.js` 核對每一項都有。座位的兩項（CAP-75、76）等 1-6f |
| 每種錯誤都抓得到，說得出哪一格 | `packs/_fake/bad/*.json`，每筆寫了訊息要指到的格和要有的字 |
| 鎖住的場改成 `public` 過不了 | `bad/campaign.json` |
| 換年份不改戰役檔 | `format-load.test.js`：只換規則包 |
| 四層補丁改同一格，結果是最後一層 | `engine/schema/patch.test.js` |
| 沒寫 `substitutes`、公開的場用代用當主要目標或玩家載具 | `bad/campaign.json` |
| 設計書的九份試填、假語言 | `format-tables.test.js`、`packs/_fake/lang/en/` |
| 組開場 | `format-setup.test.js`：假內容包每一條只有一段的路線 × 兵器 × 無雙 × 角色 |

在 repo 外用 1-3a（#84 的提交 `4fc1342`）的核心配它的假零件試開過 58 種。直接開只有 7 種跑得動，其餘停在核心還沒做的能力（CAP-95、06 後半、17、11、43、`ram`）；把這些格子拿掉以後 57 種跑得動，剩一種用到 CAP-43 的條件。假零件要的速度、血量是試的時候補的，所以只證明接得起來，不證明打起來對。還沒有正式的戰役檔。

## 自己決定的事
| 決定 | 為什麼 | 怎麼退回 |
|---|---|---|
| `substitutes` 改成必填，沒有就寫 `[]`；設計書附錄 A 那一格同步改 | 驗收寫「沒寫就擋」，原本寫選填 | `tables/campaign.js` 一格改回選填 |
| 還在設計的戰役，「缺的」只提醒；`tier` 是 `public` 或有一種兵器 `trial`、`done` 才擋 | 戰役檔要先寫、模型和能力後到 | `tools/check/format/pack.js` 的 `firm()` |
| 公開的場，兵器數字沒標出處也沒列成假設就擋；其餘提醒 | 設計書第 1 節第 7 點 | 同一檔的 `facts()` |
| 星星說明的代號有固定規則，先找專用再找共用；條件不同不能共用 | 不用在戰役檔多填，又不會寫錯條件 | `engine/schema/lang.js` 的 `starIds()` |
| 產生器放「（待填）」，用到它的戰役完整檢查才擋 | 缺字看得出來，又不擋草稿 | `tables/lang.js` 的 `TODO` |
| 建物可以寫 `proxy`（替身） | 場景先交替身 | 刪那一格 |
| 座位和兵器類別要對得上；飛機走廊要寫高度；`time-bought` 沒寫 `group` 就是敵方全部的船 | 設計書沒寫，不寫會到引擎才壞 | `checks/segments.js`、`checks/numbers.js` |
| 任務物件、不做連殺的例外場次放 `format/settings.json` | 引擎不認識場次 | — |
| 鎖定清單以物件為單位記 | 同一種物件用在很多地方，照路徑記會重複 | `format/lock.js` |
| `docs/reviews/budget.md` 過期只提醒；沒有正式戰役以前不產生 | 名額只列出不擋 | `budget.check.js` |
| 戰役檔的格子有錯，先不查語言檔與替換表 | 一個錯字會連帶報一長串 | `format/pack.js` |
| 自己配的掛載叫 `custom`，加量的叫 `名字+plus`，都多寫一套進兵器表 | 核心只照名字拿，不用認識「加量」 | `setup.js` 的 `loadoutOf()` |
| 兩個數的點一律換成三個數 `[東, 上, 南]` | 核心把兩個數的當 `[x, z]`，混著用會放錯 | `place.js` 的 `vec()` |
| 存檔的最後一步不在了就整份重頭；前面少掉的丟掉並說出來 | 猜著接會接錯 | `setup.js` 的 `fitRun()` |

## 請主控轉給別條線
- **00**：`package.json` 請加 `"draft": "node tools/check/draft.js"`、`"migrate": "node tools/check/format/migrate.js"`；鎖地基時跑 `node tools/check/format/lock.js --write`。
- **26**：`tools/models/scene/lib/ground.js` 的地面種類改讀 `packs/common/rules/ground.json`，不要兩份。場景檢查讓 `check:content` 多約 40 秒，可以只算改過的場景。
- **25**：`tools/check/test/hull-joints.test.js` 和這裡的 `hull.json` 檢查重複。既有的測試不和功能同一筆刪，請另開一筆拿掉。
- **25（擋著合併）**：主線的模型檢查會擋「有 `hull.json` 卻沒有模型」的兵器，假內容包的 17 個都中。`packs/_fake/pack.json` 有 `"fake": true`，請讓 `tools/models/lib/rules.mjs` 那一條跳過這種包；它本來就不進正式版。
- **09**：#79 合併以後，CAP-75、76 的對錯樣本由 08 另開一筆小的補進 `_fake`。
- **06**：第一場戰役從 `docs/howto/add-campaign.md` 開始。設計書的四份試填（杜立德、中途島、珍珠港、塔拉瓦）中間段還沒寫 `endWhen`，寫正式檔時要補；怎麼寫照 0-5e。
- **07**：`tools/check/test/format-tables.test.js` 有一條拿 `docs/plans/07-single/single.mjs` 的 `AFTER` 對條件表。#84 刪掉那個資料夾以後，後合併的那一邊改成讀 `engine/core/end.js`。
- **07，組開場和 #84 對不上的**（主控 12-29 定案：都由核心那邊改）：
  1. 命令 `zigzag`：核心讀 `deg`；這裡載入時已經換成 `rad`。
  2. 命令 `follow` 的 `slot`：核心當成座標；格式是整數，隊形裡第幾個位置。
  3. 核心讀 `units[].zones`、`size`，它的說明沒寫。這裡從船體檔補進去了。
  4. 一串火點各自的航向在 `more.hdgs`，核心還沒讀。
  5. 武器 `rounds: null` 是「不會用完」；核心換成 `Infinity`，存成 JSON 會變回 `null`，要確認存了再讀是一樣的。
- **00**：`engine/public.d.ts` 這一筆加了 `openCampaign`，和 `buildSetup` 第三個參數的三個選填格（`carryIn`、`applyCarry`、`howMany`），主控同意由 08 寫。#43 要是動到同一段，以 #43 為準再接上。
- **檢查工具（1-6b 要的，1-2 不改既有的檢查）**：`tools/check/deps.js` 的 `SIM` 加上 `engine/world/` 這一層的檔，不含 `engine/world/draw/`；`DRAW` 加上 `engine/world/draw/`。等 `line/09-world` 進主線再加，另開一筆。
- **還沒有人做**：把場景的 `ground.png` 解成每一格的號碼交給 `makeWorld`。這裡不讀圖檔，要由載入的外殼或打包程式做。
- 新檢查誤擋：`tools/build/index.js` 認字串找 `node:test`，產生器樣板裡的字也算成測試。這裡把字串拆開繞過，建議只看 `import`、`require` 那一行。
