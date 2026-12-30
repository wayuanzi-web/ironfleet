# 交接：3-4a 珍珠港戰役檔（06）

2026-12-30 暫停（使用者用量快滿，預定 1/4 由主控叫回）。分支 `line/06-pearl`，**還沒開合併請求**。

## 做完的
- `packs/pacific/campaigns/pearl-harbor-1941.json`：用 `tools/new-battle` 起骨架，內容照 `docs/plans/06-air.md` 第 2、3、4、7、8 節與 08 的樣本填。史實三段（兩條路）、穿越一段、無雙 2 與 3 倍。
- `modes/air/mode.json`（用 `tools/new-mode` 的 `make`，只寫這一個檔；`modes/air/` 是 01 的資料夾，主控指定由這一件寫）。
- `packs/pacific/lang/zh-TW/`、`en/` 的 `pearl-harbor-1941.json`。
- `test/campaigns/pearl-harbor-1941.test.mjs`：10 題全過（六種組合展開得出來、架數、08:30 那條路、變化第一次固定原版）。

## 現在的紅字（主控同意先留著）
`npm run check`：646 題 643 過、2 不過、1 跳過。`check:content` 不過。
1. 走廊秒數：`arriveAt` 照提案寫，檢查目前要等於「整條走廊 ÷ 速度」。**不改數字。** 等 08 的兩筆：晚到不擋、走廊加選填格 `arriveM`。
2. 「場景 pearl-harbor-1941」：用到 26 還沒進主線的四個短接點 `lane_high_a_short`、`lane_dive_hangar_short`、`lane_dive_cloud_a_short`、`lane_dive_dock_short`。
3. `tools/check/test/format-reach.test.js`「四份假戰役檔的包」：`small-island` 由 26 變 27。原因推估（沒有逐檔比對）：假戰役用 `air` 玩法，現在收到了真的 `modes/air/mode.json`。這是 08 的測試，預期值要改要單獨一筆、附前後結果，由主控決定。

## 回來要做的（照順序）
1. 併最新主線。
2. `arriveM`（08 的格子進主線後填，單位是離走廊入口公尺，推算值不是史料）：

| 走廊 | `arriveM` |
|---|---|
| `lane_torp_east` | 6000 |
| `lane_torp_west` | 6500 |
| `lane_high_a`、`lane_high_b` | 10100 |
| `lane_high_a_short` | 5775 |
| 所有 `lane_dive_*`（含 short） | 不寫 |

   `lanes-swapped`、`holes-swapped` 兩個變化只換了 `path`，`arriveM` 要跟著一起換。
3. 出生點：已請 26 加 `spawn_player_high_trail`、`spawn_wing_high_trail`（高低二選一那段，水平編隊開場要在玩家前方約 2 公里）。26 還沒回。沒有的話可暫用 `spawn_level_low` 當玩家起點（高度仍寫 3300），沒試過。
4. 修下面的史實審查結果。
5. 跑檢查、開合併請求（免審，全綠自己合併，代號 3-4a）。`npm run check` 之外要看 `check:content`。

## 史實審查（Opus 子代理，唯讀；還沒改任何一條）
依據是 `docs/history/pearl-harbor-1941.md` 與各艦 refs，沒有上網。小卡中文正文都對得到來源。
1. `far-fleet` 用 1944 年的 `fletcher-1944`，年代錯：換 1941 外形，或寫進 `substitutes`。
2. `ewa` 的西維吉尼亞、奧克拉荷馬寫成彈藥庫爆炸，史料只有亞利桑那爆：改用 `flood`＋`heelDeg`。
3. `ewa` 的加利福尼亞、內華達、海倫娜開場沒傷，史料各中過魚雷：補進水。
4. 韋勒再次起飛史料約 09:15，遊戲排在內華達之前：`scaleNote` 補一條。
5. 史實版水平編隊定案是 V 字（`vee`），檔案寫成一串；「排成一串」那句不要只限穿越版。
6. `scaleNote` 漏兩條：史實版高空與魚雷時刻錯開；無雙敵機加倍、軍艦與機槍加強。
7. 英文小卡比中文少：六艘航母、約 350 架、P-40 晚半小時起飛、十多名飛行員、命中調高、四十分鐘。
8. 海倫娜、聖路易用 `honolulu-1941`，外形不同：改 `helena-1941` 或寫代用。
9. 代用那句只說田納西，加利福尼亞同型也會被換。
10. 英文 `pearl.scale.time` 漏「跳過的時間不演」；`lanes-swapped` 漏「遊戲改的」。
11. 天候：史料雲底約 1,070 公尺、雲量六成、風約 5–9 公尺／秒；檔案是 1,500、0.4、4（第三段 1,200、0.6）。改或寫明。
12. 紐奧良、舊金山用 1942 年外形；運輸艦代多種輔助艦；馬里蘭與西維吉尼亞共用一型但船寬不同：註明。
13. `p36s` 是遊戲調過的（史料約 08:50 四架、在卡內奧赫）：加進 `gameAdded`。
14. 埃瓦 8 架、韋勒 3 架掃射機與咬僚機的零戰是遊戲設定；P-40 第一趟彈藥史料只有單一來源。
15. 史料檔第 2 節的小卡要和語言檔同步。

## 還沒做的兵器與模型
只有 `a6m2`、`d3a1`、`fa18e` 有兵器表（`b5n2` 在 21 線的合併請求裡）。缺：`p40b`（`arms.historic.wip` 已標）、`p36a`、`p40-parked`、`nevada-1941`、`arizona-1941`、`colorado-1941`、`tennessee-1941`、`oklahoma-1941`、`pennsylvania-1941`、`honolulu-1941`、`neworleans-1942`、`transport-1942`、`fletcher-1944`、`hangar-1941`、`aa-battery-1941`。

## 之後要補的格子
- 天氣選項、「戰役格式補一」（`offset` 等）進主線後再寫。
- 規則包 `pacific.era-1941` 還沒有，先沒寫 `rules`。
- 韋勒場景沒有空中出生點與停機線接點：暫用 `lane_strafe_w`、`tgt_store_2`、`blast_fuel`、`pad_wheeler_01`–`08`。
- 穿越版第 1–3 波乙群寫基準秒數（80、145、210），到達時間差靠 `byDifficulty.ai.arriveGapSec`（25／12／0）；引擎怎麼加在第二群上還沒做，07／08 要確認。
- 追打內華達的俯衝拆成 `d-nevada`、`d-nevada-b` 兩個方向各 3 架。
- 出發前簡報與結局長文歸故事線；教學的 `coach.*` 句子沒寫。
- 全部手感與好不好玩：**未驗證**。
