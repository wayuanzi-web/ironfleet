# 交接：07 戰場核心・0-5e 一條路線怎麼收尾

**做完的**：好幾段的鏈、打完還有航程或選擇的鏈，誰輸誰贏、什麼時候往下走、累計怎麼疊，全部定案。規則在 `docs/plans/07-engine.md` 第 17 題「好幾段的路線怎麼判」；可以跑的在 `docs/plans/07-chain/`；理由與退回法在 `docs/plans/07-crosscheck.md` 第 88–97 條、1.3、1.4。順便收了艦砲提案的兩處（夜間亮度、爭到的時間，`docs/plans/07-surface/`）與 `06-pacific-strike.md` 版面那一句（A205）。

**做法簿**：不適用。**引擎能力**：不適用。

## 一句話

每一段都用單段同樣七個出口，**沒有新的出口**；中間的段不分輸贏，整條鏈只判一次。

## 怎麼跑

```
node docs/plans/07-single/check.mjs docs/plans/08-samples   # 只有一段的，約 10 秒
node docs/plans/07-chain/check.mjs                          # 點名 118 項、寫壞 19 份，幾秒
node docs/plans/07-chain/walk.mjs docs/plans/08-samples hard  # 每一條路線；easy、normal、hard，約 40 秒
node docs/plans/07-surface/check.mjs                        # 夜間亮度、爭到的時間，29 項
```

## 誰要做什麼

**1-1（#43）改 `engine/public.d.ts`**。這一筆沒有動它，因為 #43 正在改同一個檔。都是註解與加格，沒有改名、沒有刪格：

| 哪裡 | 改成 |
|---|---|
| 開頭說明、`goal`、`watch`、`ChainState`、`SegEnd`、`chain`、`tally`、`ChainResult`、`nextStep`、`judge`、`settleChain`、`chainState`、`condKey` 的【未定案・0-5e】 | 全部拿掉，指到 0-5a 第 17 題「好幾段的路線怎麼判」 |
| `goal` 的說明 | 多幾格：`whole`（整條鏈的任務，在最後一段）、`mid`（中間段，沒有輸贏）、`runs`（玩家走了要由模擬跑到收場）、`base`（前面用掉幾秒）、`cap`（前面留下來的最多幾顆星）、選填 `hopeless`。只有一段的都不寫 |
| `watch`、`tally` | 只有一段的不再固定是 `[]`、`{}`：照列次要戰果與題目問的 |
| `Outcome` 的 `done` | ＝中間段，不判 |
| `SegEnd` 的 `trip` | ＝這一趟結束：中間段按離開、被擊落而還有命；最後一段被擊落、後面沒有段了也是，照條件判 |
| `SegEnd` 的 `over` | 「還沒贏玩家就按離開」只限最後一段；中間段按離開是 `trip` |
| `partialStars` | 說明補：`partial` 寫 0 顆＝還是輸，只換結算那一句 |
| `condKey` | 說明補：條件點名好幾隊時一隊一個鍵 |
| 新函式 | `outlook(run, campaign): "open" \| "lost"`；`redo(run, step): ChainRun` |
| `tmp.result` | 說明補：離開以後在等結果時＝「現在結算」 |
| `RateSource` 的 `contact` | 說明補：玩家不在座位上（等結果、沒了、敵人清光）不請求 |
| `World.light` | 說明補：夜間＝0.08 × 最大的倍率 |

**1-2**：0-5a 第 17 題第 8 點那張清單（寫好的在 `chain.mjs` 的 `checkRoutes`）；格式新增 `goal.hopeless`、`released.countKills`、`inflight.from`、`tonnage.countDoomed`、`time-bought.capSec`、`partial.stars` 准 0、〔建物〕`sizeM`、`endWhen` 准寫 `{"win": true}`。要守的任務，`onDry` 寫 `return`、`finish`，或換機會用完的，列出提醒。

**1-3a**：`chain.mjs` 照搬進 `core/`，`check.mjs`、`walk.mjs` 改成正式測試，然後刪掉 `07-chain/`。感測照 `07-surface/` 的夜間亮度。**8-2**：爭到的時間同上。

**1-9**：段間卡、「已經不可能贏」那張卡、「現在結算」、重來選哪一段（0-5c 換段那一節）。不再等別人。

**26 場景線**：樣本用到的新接點：`line_1010_dock`、`lane_torp_east`、`lane_torp_west`、`lane_high_a`、`lane_high_b`、`lane_dive_hangar`、`lane_dive_cloud_a`、`lane_dive_cloud_b`、`lane_dive_dock`、`area_channel_block`、`area_hospital_point`；韋勒機場 `area_wheeler_loop`、`area_wheeler_line`、`spawn_tail_zero`、`spawn_strafers`；內華達第三段的起點。

**06（3-4a、4-4、7-13、8-x）寫戰役檔**：整條鏈一份任務時，每一段都要寫 `endWhen`；薩馬島贏的條件還要照 `06-surface.md` 5.2 改（收場時 ≥360 艘·秒、自己逼退一艘），樣本這次只改了 `time-bought` 的寫法。

**固定工作 Q**：核對表第 6 節標 88–97、`sizeM`、夜間亮度的五列。

## 判斷紀錄

- 離開以後最久要等 1,800 秒：**沒有訂短的上限，改成可以取消**（「現在結算」）。訂 300 秒的話，走得慢的人先按離開會輸、留下來反而贏。退回：拿掉鍵、改訂上限。
- 玩家沒了還沒贏：從「當場結束」改成等已經射出去的落地，只影響部分達成，不會再贏。因為「你先沉、她 20 秒後也沉」要給一顆星（`06-sub.md` 7.6 第 3 題）。退回：當場收。
- 夜間亮度兩套數字差三倍，照手冊的倍率表；介於 8 與 14 吋的砲算小的那一格【預設】。
- 爭到的時間：「隔 30 秒沒有同一個原因才算下一次」是我補的【預設】，提案只寫了「改打護衛艦」那一種；灰模可調。
- 樣本 `pearl-harbor-1941`、`midway-1942`、`tarawa-1943`、`doolittle-1942` 照三份提案改了收場；位置與秒數仍是示範，不是定案的戰役檔。

## 沒做的

- 命中、沉沒、飛回去要幾秒都是手填的；沒有真的引擎，`between` 進水與 `setupHash` 沒驗；好不好玩等灰模。
- `docs/HANDOFF-07.md`、`HANDOFF-07-5d.md`、`HANDOFF-08.md` 還有「未定案・0-5e」的字，是當時的紀錄，不在這一筆的範圍；以這一份為準。
- 正式工具還沒有戰役檔的格式表（1-2 做），樣本只過了臨時檢查。

**做法改進**：沒有。
