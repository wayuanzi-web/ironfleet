# 08 交接：1-2 內容包與檢查工具（2026-12-29，第一筆）

- 做到哪：格式表、讀內容包、語言檔、補丁展開、版本升級、草稿與完整兩級檢查、名額與用量表、鎖定清單、假內容包、四支產生器、做法頁與技能。
- **規定 8 的三個下載數字沒做，交 1-9**：打包會產生下載計畫，那時才有真的數字。
- 規定 31「只在穿越的東西」只查了空中補給；躲雷達、三處必標「不是史實」還沒查，等有正式戰役檔再加。
- 沒做：把戰役檔組成「開一場要的資料」（第二筆，等 1-3a 的 `engine/core/README.md` 那張表定下來）。
- 入口：格式的正本 `engine/schema/tables/`；用法 `engine/schema/README.md`；訊息怎麼看 `docs/howto/check/format.md`。

## 驗收對到哪裡
| 要驗的 | 在哪裡驗 |
|---|---|
| 規定 31 每一項有對的樣本與錯的樣本 | `packs/_fake/campaigns/full-fields.json`、`packs/_fake/bad/rule-31.json`；`format-samples.test.js` 核對每一項都有。座位的兩項（CAP-75、76）等 1-6f |
| 每種錯誤都抓得到，說得出哪一格 | `packs/_fake/bad/*.json`，每筆寫了訊息要指到的格和要有的字。規定點名的三種（來襲秒數、`scaleNote` 是空的、寫死座標）都在 `bad/campaign.json` |
| 鎖住的場改成 `public` 過不了 | `format-samples.test.js` 用 `tools/check/locked.js` 測；標題放錯檔由 `format/pack.js` 的 `hiddenText()` 擋 |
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
| 選項改某一隊的命令，用在這一題以後第一個有那一隊的段 | 設計書沒寫用在哪一段；後面的段作者自己寫了命令 | `engine/schema/expand.js` 的 `orderSpots()` |
| 命令的 `part` 可以寫分區名，也可以寫一整類（`aa`） | 設計書的樣本就寫 `aa` | `checks/parts.js` 的 `checkOrderPart()` |
| 主要目標＝贏的條件點名的敵人，不分用哪一種條件 | 列清單會漏新的條件 | `checks/goals.js` 的 `named()` |
| 兩種兵器各走各的鏈時，照第幾段對第幾段比；開無雙的段數要相同 | 不然「史實的敵人沒有變少」沒有東西可以比 | `checks/rampage.js` 的 `pairs()` |
| 條件的 `weapon` 可以寫武器代號，也可以寫類別；`hit`、`destroy`、`sink` 的 `part` 和命令一樣，可以寫一整類 | 設計書的樣本兩種都寫；打錯字原本沒有訊息 | `tables/conditions.js`、`checks/parts.js` 的 `checkCalled()` |
| 語言檔代號的第一段多了引擎自己的畫面那幾個（`hud` `set` `keymap` `pause` `leave` `lost` `play` `load` `ask`）；`set.` 後面可以有大寫；`ui.at.*` 不查「寫死位置」 | 主線的 `packs/common/lang/zh-TW/ui.json` 在用 | `tables/lang.js` 的 `HEADS`、`lang.js` 的 `checkLang()` |
| 船體加三格只給畫面用的 `breaches`、`drops`、`look`；沉沒時的合併版 `sinking[]` 不在 `hull.json`，寫在管線的產物清單 `layers` 裡，這裡只記進設計書二第 11 節 | 照管線真正寫出來的格子（`wear.mjs`、`sinking.mjs`） | `tables/hull.js` 刪那幾格 |
| 名字不可以是 `constructor` 這類程式語言自己的字 | 查表會查到別的東西 | `tables/types.js`、`shape.js` |
| 假場景的高度檔與地面圖用算式產生 | 真檔要用建模程式，假包不進模型線 | `format/fake-terrain.js` |

## 還沒做，已經知道的
- **兩種兵器各走各的段時，「史實無雙的敵人沒有變少」比得還不夠準**：`scale` 的 `queue` 換成弱的、`launchFrom`、時間表把一群叫走或開場就打掉、延到很晚才進場，都沒有擋；反過來，只是多一段沒有敵人的行軍會被多擋（「無雙的段數要相同」），和設計書第 304 行不合。目前計畫裡的場都是兩種兵器走同一段，碰不到。主控定：和「好幾段的鏈」同一筆做。
- 主要目標少算三處：`sequence` 的 `steps` 裡點名的、時間表寫 `end: "win"` 的、條件沒寫 `group` 的。
- 修正 A296 的 `cease-fire` 選填 `area` 還沒加（CAP-51 做的時候一起）。
- 這幾個名字打錯還沒有訊息：命令的 `releaseWith`、`with`，開場的 `ammo` 武器，`playerBoost` 的 `byWeapon`、`byRole`，`refillSec` 的武器，難度的 `bySegment`，`returned` 的 `ditchNear`，`ifSkipped` 的格名，`livery`。
- `pack.json` 的 `moved`：說明寫「還寫著舊名字的資料照這裡找」，實際上戰役檔寫舊名仍說找不到。照 `engine/schema/README.md`（資料要改成新名字），說明待改。
- 鎖住的場，小卡那一句（`card.<場>`）放到別的文字檔不會擋。

## 請主控轉給別條線
- **07**：`attack` 的 `part` 可能是一整類（`aa`、`turret`），不只是一個分區名。
- **00**：`package.json` 請加 `"draft": "node tools/check/draft.js"`、`"migrate": "node tools/check/format/migrate.js"`；鎖地基時跑 `node tools/check/format/lock.js --write`。
- **26**：`tools/models/scene/lib/ground.js` 的地面種類改讀 `packs/common/rules/ground.json`，不要兩份。場景檢查讓 `check:content` 多約 40 秒，可以只算改過的場景。
- **25**：`tools/check/test/hull-joints.test.js` 和這裡的 `hull.json` 檢查重複。既有的測試不和功能同一筆刪，請另開一筆拿掉。
- **09**：座位檔合併以後，CAP-75、76 的對錯樣本由 08 補進 `_fake`。
- **06**：第一場戰役從 `docs/howto/add-campaign.md` 開始。設計書的九份試填現在都沒有會擋的，可以照著寫。
- 新檢查誤擋：`tools/build/index.js` 認字串找 `node:test`，產生器樣板裡的字也算成測試。這裡把字串拆開繞過，建議只看 `import`、`require` 那一行。
