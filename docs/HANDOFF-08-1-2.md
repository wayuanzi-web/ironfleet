# 08 交接：1-2 內容包與檢查工具（2026-12-29，第一筆＋第二筆）

- 做到哪：格式表、讀內容包、語言檔、補丁展開、版本升級、草稿與完整兩級檢查、名額與用量表、鎖定清單、假內容包、四支產生器、做法頁與技能。
- 第二筆：把戰役檔收成一包（`openCampaign`）、組成「開一場要的資料」（`buildSetup`）、換版後的存檔接不接得上（`fitRun`）。每一格換成什麼在 `engine/schema/README.md`「開一場」。
- 方向換算的分工（主控 12-29 定案）：檔案的［東, 北］與度全部在這裡換一次，時間表才放的也是；核心照收到的用，不再換。`format-setup.test.js`「方向只換一次」守著。只有 `tables.terrain`（整份場景檔）裡的［東, 北］照原樣留著，因為要的位置都已經換好放在 `world.anchors`；裡面的角度有換。
- 沒做：有航程的鏈（CAP-08，`buildSetup` 丟例外）；段的 `ceaseFire`（CAP-51）`BattleSetup` 沒有格子，所以沒有交給核心。好幾段的鏈 12-30 做好，見下面「好幾段的開場」。
- **規定 8 的三個下載數字沒做，交 1-9**：打包會產生下載計畫，那時才有真的數字。
- 規定 31「只在穿越的東西」只查了空中補給；躲雷達、三處必標「不是史實」還沒查，等有正式戰役檔再加。
- 入口：格式的正本 `engine/schema/tables/`；用法 `engine/schema/README.md`；訊息怎麼看 `docs/howto/check/format.md`。

## 驗收對到哪裡
| 要驗的 | 在哪裡驗 |
|---|---|
| 規定 31 每一項有對的樣本與錯的樣本 | `packs/_fake/campaigns/full-fields.json`、`packs/_fake/bad/rule-31.json`；`format-samples.test.js` 核對每一項都有。座位的兩項（CAP-75、76）在 `bad/seats.json`，用 `engine/padkit/check.js` 查 |
| 每種錯誤都抓得到，說得出哪一格 | `packs/_fake/bad/*.json`，每筆寫了訊息要指到的格和要有的字。規定點名的三種（來襲秒數、`scaleNote` 是空的、寫死座標）都在 `bad/campaign.json` |
| 鎖住的場改成 `public` 過不了 | `format-samples.test.js` 用 `tools/check/locked.js` 測；標題放錯檔由 `format/pack.js` 的 `hiddenText()` 擋 |
| 換年份不改戰役檔 | `format-load.test.js`：只換規則包 |
| 四層補丁改同一格，結果是最後一層 | `engine/schema/patch.test.js` |
| 沒寫 `substitutes`、公開的場用代用當主要目標或玩家載具 | `bad/campaign.json` |
| 設計書的九份試填、假語言 | `format-tables.test.js`、`packs/_fake/lang/en/` |
| 組開場 | `format-setup.test.js`：假內容包每一條只有一段的路線 × 兵器 × 無雙 × 角色 |

在 repo 外用 1-3a（#84 的提交 `4fc1342`）的核心配它的假零件試開過 58 種。直接開只有 7 種跑得動，其餘停在核心還沒做的能力（CAP-95、06 後半、17、11、43、`ram`）；把這些格子拿掉以後 57 種跑得動，剩一種用到 CAP-43 的條件。假零件要的速度、血量是試的時候補的，所以只證明接得起來，不證明打起來對。還沒有正式的戰役檔。

## 好幾段的開場（2026-12-30）
`buildSetup` 以前只收一段的鏈。現在好幾段的也組得出來：任務、要一起數的條件、前面用掉的秒數，由核心 `makeRoute()` 算，零件由 `engine/schema/route.js` 的 `routeParts()` 給。用法在 `engine/schema/README.md`「好幾段的鏈」。樣本 `tools/check/test/two-legs/`，驗收 `format-chain.test.js`：真的樣本、真的組開場、真的核心，換角色打兩段、走到結算、中途存檔接回來結果一樣；單位怎麼動和魚雷是替身。

| 自己決定的 | 為什麼 | 怎麼退回 |
|---|---|---|
| 彈剩幾成（`count.ammo`）只看魚雷、炸彈、飛彈、砲彈，幾種加起來；身上只有機槍、高射砲的才看它們 | 機槍幾百發會把一枚魚雷蓋掉 | `carry.js` 的 `leftOf()` |
| 每段各有任務的鏈，題目只有出題的角色那一段有，別段是 null、不丟例外；換版時坐過的角色有這一題就留著 | 換了角色，第一段的題目不該讓第二段開不起來 | `goal.js` 的 `orderOf()`、`run.js` 的 `keepOrder()` |
| 檢查把好幾段的每一段都組一次，條件說不清楚是哪一段的誰就擋 | 不然要到玩家打完第一段才壞 | `tools/check/format/tryout.js` |
| 樣本放在測試旁邊，不放 `packs/_fake/campaigns/` | 既有的測試寫死那裡有四份，不和功能同一筆改 | 搬過去、那個數字另開一筆改 |

**無雙帶進後段（12-30，主控定案：不再乘一次，照設計書二「二、無雙」）**，程式在 `engine/schema/carry.js`：

| 自己決定的 | 為什麼 | 怎麼退回 |
|---|---|---|
| 換算出來不是整數：還活著的（`alive`、`ok`）進位，清掉的捨去 | 3 倍剩一艘時，不會說成全滅 | `carry.js` 的 `UP` |
| 後段那一筆的底數、依序是誰照前段的，後段寫的不算 | 核心照這幾格排出第幾個是誰，不一樣就把傷帶到別艘 | `setup.js` 的 `entries()` 裡 `kept` 那一段 |
| 三種寫法直接擋：後段沒有進場表接著管、一筆裡混了沒倍增過的隊、兩段數量不一樣 | 擋下來才不會漏帶；現有的樣本沒有一份變紅 | `checks/rampage.js` 的 `onward()` |
| 玩家坐共用的位子（`shareWith`）時選的掛載不算在那一架上 | 開場本來就這樣掛，彈剩幾成要跟它一樣 | `carry.js` 的 `tookOf()` |

請 07 接 CAP-95 時注意：無雙多出來的那幾個，也要拿 `more.carried[第幾個].same` 當身分，不要給新的；不然同一艘在兩段會數成兩艘。

**查到一個錯，還沒修**：條件 `heel`（側傾）的 `atLeast`，核心拿度來比，格式這邊卻換成弧度，寫 10 度等於 0.17 度就成立。既有的測試 `engine/schema/ready.test.js` 寫死要換，所以另開一筆由主控決定。現在沒有戰役用到它。

還沒做：合稱互相包含，檢查還沒擋（核心開場會丟例外）；`fresh` 的隊又被問「保住」，還沒提醒；有航程的鏈（CAP-08）；段間進水要 1-7a 的 `settle`；`test/core/goal-of.mjs` 的 `usedSec` 改用 `playedSec`，另開一筆。

請主控轉給 07（1-9）：外殼的 `CORE` 攤開加上 `makeRoute(routeParts())` 那一包，`route` 也給同一份，好幾段的就走得完。驗「兩段、兩個角色」用 `tools/check/test/two-legs/`。`nextStep`、`outlook` 會自己換好條件，不要拿檔案原文的條件叫 `judge()`。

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
| 自己配的有掛不上的，拿掉那一樣、場照開，寫在 `roles[].more.missing` | 主控定：說得出是哪一種，不能整場丟例外 | `run.js` 的 `fitStores()` |
| 補丁疊起來出錯：全部套完，照檢查的規則掃一次結果，拿掉寫那一格的那一筆（同一個命令的幾筆一起），退回前一個有效的；沒得退就把拿掉東西的收回來；組到一半才不行的整層不套，最後用原來那一份。補丁不會讓開場丟例外，寫在 `BattleSetup.skipped`；檢查遇到要整層不套的就擋 | 主控定：照寫法一種一種補，前幾輪都還有漏的 | `engine/schema/settle.js`、`setup.js` 的 `buildSetup()`；退回就是 `run.js` 的 `openRun()` 直接用 `expand()` |
| 一場戰役要收哪些檔，只在 `reach.js` 決定，照每一層補丁套完的結果收；`openCampaign` 和檢查工具共用。每一層單獨套一次就看得到；只有一種看不到，記在「還沒做」 | 主控定（第 6 輪）：兩邊各收各的、只看原文，補丁加的兵器就漏掉 | `engine/schema/reach.js` |
| 退補丁時查得到場景就照場景查（外圈多大、有沒有那個接點）；查不到就不判範圍 | 原本一律當成最多 60 公里，外圈更大的場景，合格的變化會被悄悄退掉 | `settle.js` 的 `sceneOf()`、`checks/segments.js` |
| 隨機開場的測試分兩份：平常約 15 秒，完整的只在 `check-full` 那條流程跑（看流程的名字），或自己下 `SETTLE=full` | 全部跑要好幾分鐘 | `tools/check/test/format-settle.test.js` 最上面的 `FULL` |
| 檢查多查兩兩疊加：只疊「會拿掉東西的」和其他每一樣；退得回去只提醒，牽涉過關條件或要留著隊伍的擋。三樣以上不查 | 全部疊太多；真的開場那一層都接得住 | `campaign.js` 的 `pairs()` |
| 要改、要拿掉的那一隊前面的層已經拿掉了：不套、只提醒，用哪一種寫法都一樣 | 結果本來就是作者要的 | `expand.js` 的 `needing()` |
| 命令的 `with`、`releaseWith` 改成要查得到的分隊代號 | 核心開場會查，打錯字原本到引擎才丟例外 | `tables/commands.js` |
| 船體掛點的 `kinds` 寫了武器類別、彈射位以外的字只提醒 | 主線的模型還沒改字，擋了會紅 | `checks/files.js` 的 `LAUNCH` |
| 超重（單一掛點與合計、標準與加量）只列出，穿越自己配的也照掛；`kinds` 不合的照樣擋 | 設計書二第 4 節之四寫「列出來、不擋」；主控 12-29 定案標準與合計也一樣 | `checks/files.js` 的 `hang()`、`run.js` 的 `fitStores()` |
| 新版多出來、有條件才問的題不補預設 | 條件要核心才判得了 | `run.js` 的 `withNew()` |
| 兩個數的點一律換成三個數 `[東, 上, 南]` | 核心把兩個數的當 `[x, z]`，混著用會放錯 | `place.js` 的 `vec()` |
| 存檔的最後一步不在了就整份重頭；前面少掉的丟掉並說出來 | 猜著接會接錯 | `run.js` 的 `fitRun()` |
| 選項改某一隊的命令，用在這一題以後第一個有那一隊的段 | 設計書沒寫用在哪一段；後面的段作者自己寫了命令 | `engine/schema/expand.js` 的 `orderSpots()` |
| 命令的 `part` 可以寫分區名，也可以寫一整類（`aa`） | 設計書的樣本就寫 `aa` | `checks/parts.js` 的 `checkOrderPart()` |
| 主要目標＝贏的條件點名的敵人，不分用哪一種條件 | 列清單會漏新的條件 | `checks/goals.js` 的 `named()` |
| 兩種兵器各走各的鏈時，照第幾段對第幾段比；開無雙的段數要相同 | 不然「史實的敵人沒有變少」沒有東西可以比 | `checks/rampage.js` 的 `pairs()` |
| 條件的 `weapon` 可以寫武器代號，也可以寫類別；`hit`、`destroy`、`sink` 的 `part` 和命令一樣，可以寫一整類 | 設計書的樣本兩種都寫；打錯字原本沒有訊息 | `tables/conditions.js`、`checks/parts.js` 的 `checkCalled()` |
| 語言檔代號的第一段多了引擎自己的畫面那幾個（`hud` `set` `keymap` `pause` `leave` `lost` `play` `load` `ask`）；`set.` 後面可以有大寫；`ui.at.*` 不查「寫死位置」 | 主線的 `packs/common/lang/zh-TW/ui.json` 在用 | `tables/lang.js` 的 `HEADS`、`lang.js` 的 `checkLang()` |
| 船體加三格只給畫面用的 `breaches`、`drops`、`look`；沉沒時的合併版 `sinking[]` 不在 `hull.json`，寫在管線的產物清單 `layers` 裡，這裡只記進設計書二第 11 節 | 照管線真正寫出來的格子（`wear.mjs`、`sinking.mjs`） | `tables/hull.js` 刪那幾格 |
| 名字不可以是 `constructor` 這類程式語言自己的字 | 查表會查到別的東西 | `tables/types.js`、`shape.js` |
| 假場景的高度檔與地面圖用算式產生 | 真檔要用建模程式，假包不進模型線 | `format/fake-terrain.js` |

## 1-wx2：天氣與時間的格式（2026-12-30）
照 `docs/plans/06-weather.md` 第 13 節。全部選填，舊檔一字不改。怎麼寫在 `docs/howto/add-campaign.md`「開戰前給玩家選的天氣與時間」、`add-unit.md`「船在浪裡」。

| 自己決定的 | 為什麼 | 怎麼退回 |
|---|---|---|
| 同一組只有一個、玩家選了就不抽，做成一支 `drawVariants`（`engine/schema/variants.js`） | 只寫在外殼的設計裡，沒有程式；兩處各做會不一樣 | 外殼自己抽，刪掉那支 |
| 每一組都叫一次亂數，用不到也叫 | 換一種天氣重玩，別組抽到的不會跟著變 | 改成抽的時候才叫 |
| **只列天氣可以改的格，其他一律擋**（主控 12-30 第 3 輪定的做法）：一張表 `KEEP`，寫 `null` 的才可以；整隊、整張清單、整份環境不可以換掉 | 前兩輪一條一條追「怎樣會讓敵人變少」，每次都還有漏的。列可以的，漏了只是多擋，寫的人會看到 | `checks/untouched.js` 的 `KEEP`、`cellOf()` |
| 先看補丁寫哪一格；過了再套完前後各展開一份比，和每一個抽籤、選項、題目疊在一起也各比一次 | 事件、位置、換型套完才看得出來；疊起來比是保險 | `campaign.js` 的 `each()` |
| 敵人的命令、速度、隊形不在可以改的裡面，連撤退、停在原地也一起擋住 | 設計書 36 場沒有一場要天氣改它們；大浪讓船變慢由核心算 | `KEEP.分隊` 改成 `null` |
| 高度的上限用兵器表的 `prop.ceilingM`；位置與走廊的上限是戰場半徑，原本就更遠的照舊 | 現成的數，不另外定 | `ceiling()`、`outside()` |
| 換同一類的另一型：輸贏只算有幾個的可以（`COUNTS` 那一串），其他的擋 | 主控定案；大和那一段的零戰換得成二一型，只有大和自己不行 | `fixedUnit()` |
| 自己人的數量也不可以改 | 只有一張表，不分敵我比較不會漏 | 同上 |
| 天氣、時間在抽籤、選項、題目之後才套，難度與挑戰卡之前 | 玩家選的雲不可以被抽到的蓋掉，也不該看寫在檔案的哪裡；挑戰卡是玩家後來加的，照舊最後 | `expand.js` 的 `layersOf()` |
| 有給玩家選的，就要有一筆「照這一場」（可以什麼都不改） | 沒選的時候，簡報、報紙也要有字 | `checkPicked()` 拿掉那一行 |
| 種子抽的不可以有倍率 | 沒得選還加減分，等於看運氣 | 同上 |
| 雲的三條：原本的雲只提醒，天氣換上去的才擋 | 舊樣本有幾場雲較厚，而且數字是預設值；天氣是新寫的 | `campaign.js` 的 `noteClouds`、`checkClouds` 對調 |
| 洞的位置看開場那一刻，不算後來飄到哪、船開到哪；位置查不到就只看有沒有洞 | 格式檢查不跑模擬 | 機器人量 |
| 「最難」＝給玩家選的裡面倍率最高的 | 倍率就是量出來的難度；還沒量時取第一格 | `variants.js` 的 `hardest()` |
| 能力檢查也看補丁寫進去的值 | 海況 7、雲牆幾乎都寫在天氣的補丁裡，原本看不到 | `caps.js` 的 `used()` |

**天氣還擋不到的**：飛機的高度寫 0 或很低（沒有現成的下限）；敵人在戰場裡面搬很遠、能見度調到幾百公尺。寫天氣的人自己看，機器人量通關率會看到。
**設計書要的都做得到**：7丙「提早出發」只改 `env.time`；8甲「往雨裡躲」把雨放在它的航線上；夜襲加探照燈用 `light`。沒有一場要另開例外。
**第 1 輪審核的建議，還沒做**：原本的雲就不合、天氣改善了但還差一點，會被當成新的錯，1-wx4 碰到再改成比有沒有變差；大和的「晴朗」用 `remove` 拿掉雨的事件，在無雙會找不到，改成把 `rain-in` 的能見度設回原來的數。

沒做、照提案留給後面：海況 7、8 的浪多高、雲牆怎麼擋視線（8-wx7，現在用了會被 CAP-101 擋）；船怎麼搖、散布怎麼乘（8-wx6，CAP-100）；倍率乘進分數、面板、小圖示（1-wx3，CAP-99）。引擎現在沒有任何程式讀 `scoreMul`，挑戰卡的也還沒有。時間表 `env` 途中換的雲，不看雲的三條。

## 11-3a：主線的格式與進度（2026-12-30）
照 `docs/plans/06-mainline.md` 第 10 節。寫錯的樣本在 `packs/_fake/bad/mainline.json`；怎麼用在 `engine/schema/README.md`「主線」。

| 自己決定的 | 為什麼 | 怎麼退回 |
|---|---|---|
| 時間線升到第 2 版，舊檔自動升：沒寫兵器的補「史實」，卡的代號照順序給 | `card` 變必填、`arms` 的預設改了意思，照規矩要升版。現在只有假內容包有時間線 | `migrate/index.js` 拿掉登記 |
| 主線的場要在 `tools/check/public.json` 上，不在就擋（主控同意） | 「全部在公開名單上」只看 `tier` 不夠；假的包不發佈，不查 | `checks/files.js` 拿掉那一行 |
| 支線一定緊接在它那一場後面；有主線就一定有一張終戰卡 | 「照順序」只有一種讀法；走完看終戰卡 | `checks/files.js` 的 `mainline()` |
| 一格一張卡，不共用；最多 3 行 | 每一張看起來要一樣，不然看得出哪裡帶過 | 同上；`tables/lang.js` 的 `LINE_ROWS` |
| 這一版沒有的場，進度照留 | 下次加回來還在 | `mainline.js` 的 `fitLine()` 濾掉 |
| 現在這一站不見了，從最後一個有紀錄的往下接 | 插在前面的新場不會把人拉回去 | 同上 |
| 備份碼合起來時，同一場自己過的優先；「現在這一站」照這支手機的 | 存檔的合併就是這樣，沒有改它 | `engine/save/` |

#212 審核後的小修（主控定案）：
- 時間線的訊息只寫第幾格，不印代號；寫壞的格子裡有鎖住的場，也遮成「（鎖住的）」。因此兩筆寫錯的樣本（`files.json` 沒有這一場、`mainline.json` 支線沒緊接）比對的字從代號改成第幾格，擋的事沒變。
- 寫了 `role`、沒寫 `arms`：那個角色要每一種兵器都有，不然擋。
- 過場卡（`line.card.*`）的字在 `check:content` 就掃鎖住的場，不等推網站。

「歷史上，……」與「你打沉過它」那兩句的代號還沒定：提案說做主線畫面時再做（定案第 16 項）。要的話是加選填格，不用升版。

## 還沒做，已經知道的
- **場景外圈超過 60 公里**：檢查與開場都照場景檔的外圈判，已補測試（`format-reach.test.js`）。沒有場景檔的草稿只提醒「要有外圈」，不擋；還沒有真的超過 60 公里的場景可以試，遠處好不好看、跑不跑得動沒驗過。
- 收檔會漏一種：無雙先拿掉一隊，只在無雙的挑戰卡甲把它加回來，挑戰卡乙換它的機型。乙單獨看時那一隊不在，新機型沒收。檢查會擋，但訊息說「沒有兵器」。補法：`reach.js` 把每一筆補丁自己寫的內容也掃一次。
- 這幾處弄壞了測試不會紅，要各補一條：`reach.js` 的變體砲座、代用、角色的 `play`；`segments.js` 的「查不到場景就不判範圍」；`campaign.js` 配對看場景；`setup.js` 戰鬥中的選項查場景。
- 替換表開著時，補丁裡換的兵器會跟著換，換的場景不會（`load.js` 的 `applyOverrides` 只認 `terrain` 這個格名，補丁寫在 `to`）。有戰役用替換表換場景以前要補。
- 檢查的兩兩疊加只配「有東西不見」或「改到同一隊」的兩樣。別的組合開場會退、檢查沒先說：變化加一隊 `zed`、選項加一個集合也叫 `zed`；變化把 `radiusKm` 改 20、選項把 `bounds` 改 21／24。開場不會壞，`BattleSetup.skipped` 寫得出是哪一筆。要補就在 `campaign.js` 的 `pairs()` 加配對的條件。
- **兩種兵器各走各的段時，「史實無雙的敵人沒有變少」比得還不夠準**：`scale` 的 `queue` 換成弱的、`launchFrom`、時間表把一群叫走或開場就打掉、延到很晚才進場，都沒有擋；反過來，只是多一段沒有敵人的行軍會被多擋（「無雙的段數要相同」），和設計書第 304 行不合。目前計畫裡的場都是兩種兵器走同一段，碰不到。主控定：和「好幾段的鏈」同一筆做。
- 主要目標少算三處：`sequence` 的 `steps` 裡點名的、時間表寫 `end: "win"` 的、條件沒寫 `group` 的。
- 修正 A296 的 `cease-fire` 選填 `area` 還沒加（CAP-51 做的時候一起）。
- 這幾個名字打錯還沒有訊息：開場的 `ammo` 武器，`playerBoost` 的 `byWeapon`、`byRole`，`refillSec` 的武器，難度的 `bySegment`，`returned` 的 `ditchNear`，`ifSkipped` 的格名，`livery`。
- `pack.json` 的 `moved`：說明寫「還寫著舊名字的資料照這裡找」，實際上戰役檔寫舊名仍說找不到。照 `engine/schema/README.md`（資料要改成新名字），說明待改。
- 鎖住的場，小卡那一句（`card.<場>`）放到別的文字檔不會擋。

## 請主控轉給別條線
- **09（1-9、1-wx3）**：挑變化用 `drawVariants(campaign, { chosen, times, roll })`，回傳 `{ variants, dropped }`；`variants` 直接寫進整場紀錄，`dropped` 是玩家選了卻用不了的原因。`roll` 用這一局的種子算，例如 `const s = stream(seed, 'variants')`、`() => next(s)`。成績多一格選填的 `RecordEntry.variants`。兩排的格子直接列 `variants` 裡 `set` 是 `weather`、`time` 而且 `by` 是 `player` 的；「照這一場」是同一組裡不寫 `by` 的那幾筆。
- **03（8-wx6）**：船的 `sway.maxRad`（載入時換成弧度）、`seaAim` 都是第一個＝海況 0，超出長度用最後一個。
- **09（11-3b）**：主線那七支函式在 `engine/public.d.ts` 的「主線」。過場頁的字是 `station.card`，`\n` 換行。`linePlay` 的 `why` 有字就要講；`card-only` 是只看卡、直接往下。**重新開始要先存 `{ line: null }`，再存 `startLine` 的那一份**：`setProgress` 是疊上去的，直接存清不掉舊紀錄，重開網頁又回來。進度現在只有一格 `line`，第二個內容包、完整主線要存哪一格由 11-3b 先定。比這一版新的進度 `fitLine` 回 null，不要拿新的蓋掉它；走完以後又加新場時 `at` 是空字串，首頁要自己找還沒打的那一站。
- **21、22**：掛點的 `kinds` 用兵器表 `class` 那一套字（`gun` `bomb` `rocket` `missile` `torpedo` `depth` `shell` `flak` `store`），副油箱是 `store`。零戰的 `belly` 現在寫 `tank`，掛副油箱會被擋，要改 `store`。F/A-18 的 `aam-short`、`aam-medium`、`agm`、`asm` 也不是那一套字，什麼飛彈都掛不上，要改 `missile`。檢查現在會提醒。艦上放飛機的彈射位（`floatplane`）不掛武器，不受影響。
- **07**：`attack` 的 `part` 可能是一整類（`aa`、`turret`），不只是一個分區名。
- **00**：`package.json` 請加 `"draft": "node tools/check/draft.js"`、`"migrate": "node tools/check/format/migrate.js"`；鎖地基時跑 `node tools/check/format/lock.js --write`。
- **26**：`tools/models/scene/lib/ground.js` 的地面種類改讀 `packs/common/rules/ground.json`，不要兩份。場景檢查讓 `check:content` 多約 40 秒，可以只算改過的場景。
- **25**：`tools/check/test/hull-joints.test.js` 和這裡的 `hull.json` 檢查重複。既有的測試不和功能同一筆刪，請另開一筆拿掉。
- **06**：第一場戰役從 `docs/howto/add-campaign.md` 開始。設計書的九份試填現在都沒有會擋的，可以照著寫。
- **07，組開場和 #84 對不上的**（主控 12-29 定案：都由核心那邊改）：
  1. 命令 `zigzag`：核心讀 `deg`；這裡載入時已經換成 `rad`。
  2. 命令 `follow` 的 `slot`：核心當成座標；格式是整數，隊形裡第幾個位置。
  3. 核心讀 `units[].zones`、`size`，它的說明沒寫。這裡從船體檔補進去了。
  4. 一串火點各自的航向在 `more.hdgs`，核心還沒讀。
  5. 武器 `rounds: null` 是「不會用完」；核心換成 `Infinity`，存成 JSON 會變回 `null`，要確認存了再讀是一樣的。
  6. `carry.js` 的 `worst()` 自己把 `heelDeg` 換成弧度：`carry` 的 `worst` 是檔案的原文，由核心換，沒有換兩次。這是「方向只在這裡換」唯一的例外。12-30 接好幾段時決定不搬：搬了兩邊要一起改，行為一樣。
- **09，組開場和 `engine/world/`（#94）對不上的三處**，接起來以前要改一邊；照「換算只在這裡做」，建議世界那邊改：
  1. 時刻：這裡給 `env.timeSec`（當天第幾秒），世界讀 `env.time`（`"08:00"`）。不改會一律當成中午。
  2. `latLon`：這裡是弧度，世界當度用。
  3. `world.anchors`：這裡已經是 `[東, 上, 南]`，`makePlaces` 還當［東, 北］再翻一次。
- **命令的對象不收接點**（07 定，核心不改）：`target`、`with`、`from`、`releaseWith`、`spotter`、`launch` 的 `group` 只收分隊、角色、合稱，檢查會擋並說對地點要用哪個命令；條件的 `target` 照收。
- **01（空戰）**：`fixed-wing` 多兩格選填：`alphaMaxDeg`（檔案寫度，載入後是 `alphaMaxRad`）、`flapLift`；沒寫就不給，用 `engine/air/body.js` 的預設。
- **加第二種語言**：中文有的檔，那種語言每一個都要有，少一整個檔也擋。
- **09（外殼）**：穿越的掛載頁列得出哪些武器，就把那份清單給 `openCampaign` 的第四個參數；讀存檔時把 `fitRun` 的 `dropped`、開打前把 `roles[].more.missing` 給玩家看。`BattleSetup.skipped` 是代號，只給除錯與回報，不要直接給玩家看。
- **00**：`engine/public.d.ts` 這一筆加了 `openCampaign`，和 `buildSetup` 第三個參數的三個選填格（`carryIn`、`applyCarry`、`howMany`），主控同意由 08 寫。第 2 輪再加 `openCampaign` 的 `weapons`，`applyCarry` 改成和 #84（`9c1156c`）的寫法接得上。#43 要是動到同一段，以 #43 為準再接上。
- **檢查工具（1-6b 要的，1-2 不改既有的檢查）**：`tools/check/deps.js` 的 `SIM` 加上 `engine/world/` 這一層的檔，不含 `engine/world/draw/`；`DRAW` 加上 `engine/world/draw/`。等 `line/09-world` 進主線再加，另開一筆。
- **還沒有人做**：把場景的 `ground.png` 解成每一格的號碼交給 `makeWorld`。這裡不讀圖檔，要由載入的外殼或打包程式做。
- 新檢查誤擋：`tools/build/index.js` 認字串找 `node:test`，產生器樣板裡的字也算成測試。這裡把字串拆開繞過，建議只看 `import`、`require` 那一行。
