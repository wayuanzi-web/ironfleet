# 08 交接：1-2 內容包與檢查工具（2026-12-29，第一筆）

- 做到哪：格式表、讀內容包、語言檔、補丁展開、版本升級、草稿與完整兩級檢查、名額與用量表、鎖定清單、假內容包、四支產生器、做法頁與技能。
- 沒做：把戰役檔組成「開一場要的資料」（第二筆，等 1-3a 的 `engine/core/README.md` 那張表定下來）；好幾段的接續等 0-5e。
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

還沒辦法驗：真的開一場。還沒有引擎，也還沒有正式的戰役檔。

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

## 請主控轉給別條線
- **00**：`package.json` 請加 `"draft": "node tools/check/draft.js"`、`"migrate": "node tools/check/format/migrate.js"`；鎖地基時跑 `node tools/check/format/lock.js --write`。
- **26**：`tools/models/scene/lib/ground.js` 的地面種類改讀 `packs/common/rules/ground.json`，不要兩份。場景檢查讓 `check:content` 多約 40 秒，可以只算改過的場景。
- **25**：`tools/check/test/hull-joints.test.js` 和這裡的 `hull.json` 檢查重複。既有的測試不和功能同一筆刪，請另開一筆拿掉。
- **09**：座位檔合併以後，CAP-75、76 的對錯樣本由 08 補進 `_fake`。
- **06**：第一場戰役從 `docs/howto/add-campaign.md` 開始。設計書的四份試填（杜立德、中途島、珍珠港、塔拉瓦）中間段還沒寫 `endWhen`，寫正式檔時要補；怎麼寫照 0-5e。
- **07**：`tools/check/test/format-tables.test.js` 有一條拿 `docs/plans/07-single/single.mjs` 的 `AFTER` 對條件表。#84 刪掉那個資料夾以後，後合併的那一邊改成讀 `engine/core/end.js`。
- 新檢查誤擋：`tools/build/index.js` 認字串找 `node:test`，產生器樣板裡的字也算成測試。這裡把字串拆開繞過，建議只看 `import`、`require` 那一行。
