# 設計書二：內容包與格式（0-5b）

回答手冊4 第 6.1 節乙第 23–35 題、戊第 46 題。和 `07-engine.md`（0-5a）、`09-shell-look.md`（0-5c）一起由 0-5d 審。別份定的只引用題號，不重寫。手冊4 第 2、3 節定案的照寫；標「**補**」的是這次加上去的格子，全部收在第 16 節。

## 0. 先看這一頁

| 事 | 決定 |
|---|---|
| 格式裝不裝得下 | 裝得下。規定 4 的七份、不列顛空戰、手冊4 的範例共 9 份都試填過，檢查 0 個錯（第 15 節） |
| 試填後非加不可的 | 段的結束條件 `endWhen`；純海面自己的接點；分隊合稱 `sets`；次要戰果與徽章；變化的「第一次固定用哪一個」；場景外圈 |
| 指定打法 `orders` | 欄位定了（第 5 節第 27 題），0-6 的 11 條逐條答在第 14 節 |
| 87 項能力 | 每一項都對到格子，沒有空格（第 13 節） |
| 檢查工具 | 一份欄位表同時產生檢查、說明頁、產生器的空白檔。表寫一次，不會兩邊不同 |
| 和另外三份對不上的 | 0-5d（`07-crosscheck.md`）已定案，這一份要改的都改好了；別份要改的在第 18 節 |
| 做法比較 | 戰役檔怎麼寫、欄位怎麼檢查，各比兩種以上，在第 20 節 |

**怎麼讀這份**：每題四段：決定、理由、最小範例、怎麼驗。完整欄位（每一格的型別、必填、預設、對到哪個 `CAP`）在附錄 A，題目裡只講規則。範例前面有 `<!-- 試：… -->` 的，都真的用臨時檢查程式驗過。

**幾個共用的規矩**

- 一律公制、公尺、秒；位置是 `[東, 北]`。
- **角度全案三條**（0-5d 定案），看檔案在哪裡，不用猜：

| 在哪裡 | 單位與方向 | 名字 |
|---|---|---|
| ① 內容包裡人填的：戰役、`unit.json`、`weapon.json`、`mode.json`、座位、規則、場景的接點與擺放表（連同產生的 `terrain.json`） | 一律**度、度／秒**，沒有例外。方位 0＝北（裝在單位上的，0＝它的正前方），順時針為正 | 有沒有帶 `Deg` 都是度；不准用 `Rad` |
| ② 模型：`params.json`、`zones.src.json`、`sink.src.json`，與產物 `hull.json`、`sink.json`（後四個雖然放在 `units/`，也算這一類） | **弧度，向左為正** | 名字帶 `Deg` 的是度（`capsizeDeg`、`tiltDeg`） |
| ③ 引擎裡 | **弧度，順時針（向右）為正** | 名字帶 `Deg` 的是度 |

  換算只在 `engine/schema/` 載入時做一次：①乘 π／180，帶 `Deg`（或就叫 `deg`）的格子換完改叫 `Rad`（`coneDeg` → `coneRad`）；②只把 `yaw`、`arc` 換正負（`arc` 換完兩端對調）；`hull.json` 的 `joints` 也一樣：繞 y 軸轉的，`min`、`max`、`base` 換正負、`min` 和 `max` 對調；繞別的軸的不換。不分左右的只換單位：`capsizeDeg`、`tiltDeg` 換完叫 `capsizeRad`、`tiltRad`。留著度的只有：投射記錄的 `diveDeg`、`aspectDeg`，無雙的 `fromDeg`，和跟它們比的門檻（`signatureDive.minDeg`、`release.dive`、條件的 `angleDeg`）。`clSlope`（每弧度）是空氣動力係數，不是角度，不換。
  附錄 A 每個角度格的型別直接寫「度」「度／秒」「弧度」。
- 清單裡的東西都有 `id`；補丁與錯誤訊息用 `id` 指，不用第幾個。
- 沒寫的格子一律用預設；**預設只寫在欄位表一處**，程式與說明頁都從它來。
- 多寫一格不認得的，擋下，並猜最像的那一個。
- 「補」的格子全部選填；例外兩格是條件式必填：`endWhen`、航程的 `hdg`。

---

## 1. 內容包、時間線、戰役檔（第 23 題 ★）

**決定**

1. **`pack.json` 只寫手寫的部分**：代號、版本、需要的引擎版本、要哪些包、顯示單位。內容清單由打包程式掃資料夾產生，不進主線，所以加一場不會改到同一個檔。
2. **`timeline.json` 只有兩塊**：`chapters`（章節與場次順序）、`mainline`（主線順序）。出現 `tier: "locked"` 的戰役就擋；鎖住場在主線的位置只放 `gap` 與史實小卡代號，不寫戰役代號。
3. **戰役檔**的格子照手冊 3.2–3.8，完整表在附錄 A。這次確定的規則：

| 事 | 規則 |
|---|---|
| 誰必填 | 附錄 A 的「必」；條件式必填寫在同一格（例如 `onDry`：史實有限武器才必填） |
| 補丁的路徑 | `variants`、`challenges`、`choices[].effect`、`byDifficulty` 從整份檔的根算起；寫在段裡面的（`byArms`、`rampage.patch`、`rampage.byArms.historic.patch`、`orders[].patch`）從那一段算起 |
| 補丁三種 | `{"set","to"}`、`{"add","item"}`、`{"remove"}`。清單元素用 `id` 指，沒有 `id` 的用第幾個（從 0） |
| 跨包代號 | `<包>.<名字>`；只有考題包可以用底線開頭（`_fake.…`） |
| 名字不撞 | 同一段的分隊、角色、`sets` 共用一個名單；`player` `leader` `wingman` `drone` `any` 保留；不可以用接點開頭字 |
| 條件帶 `segment` | 裡面的分隊代號照**那一段**認 |
| 成績鍵 | `<戰役>/<場次>/<角色>/<兵器>/r0、r2、r3/<難度>`；兩條鏈撞到同一個鍵就擋 |
| 分隊的位置 | 不在走廊裡的分隊 `at` 必填；在走廊裡的由走廊入口與 `arriveAt` 倒推 |

4. **段什麼時候結束、結束以後怎樣**（**補** `segments[].endWhen`）。手冊有「整條鏈一套星」的寫法，可是沒寫中間那一段怎麼收：角色沒有自己的 `goal`，核心就不知道何時進下一步。試填中途島、珍珠港、塔拉瓦、杜立德、鎖住場都撞到。規則：
   - 角色自己有 `goal`：`win` 或 `lose` 成立就結束，判這一段的輸贏。
   - 沒有：`endWhen` 成立就打完，**不判輸贏、不給星**：這一段的 `outcome` 是 `"done"`、`stars` 是 `null`。整條鏈的 `goal` 每一段都在數，`lose` 成立就當場結束。
   - **`endWhen` 什麼時候必填**：這個角色沒有自己的 `goal`，而且**後面還有別的段**。後面沒有別的段（後面只剩航程或選擇也算沒有）就用鏈的 `goal` 收，可以不寫；要在達標以前就收場的還是可以寫（例如投完就收）。
   - **`endWhen` 一定要有時間保底**：最外層是 `{"t": 秒}`，或放進 `any` 裡。`t` 帶 `after` 的不算，因為那件事可能永遠不發生。沒有就擋。
   - 另外會結束的：`onPlayerLost`、`onDry`、時間表的 `end`、無雙的場長上限。**哪一種往下走、哪一種整條鏈停，只看 0-5a 第 17 題的收場表**，這裡不抄。常用的三個：玩家沒了（`end`、命用完）整條鏈停；彈藥打光的 `finish` 是這一段打完，後面有段就接下去；自己有 `goal` 卻沒贏，鏈停。
   - **每一條路線最後都要有人判**：鏈有 `goal`，或最後走到的那一段、每個可以選的角色自己有 `goal`。都沒有就擋。
5. **帶入**：前面走過的每一步，結果都留在整場紀錄（0-5a 第 17 題），不是只有上一段。規則：
   - `from` 寫段的代號＝最近走過那一段的那一次；寫步驟代號＝就是那一步。步驟代號在一條鏈裡不重複、也不准和別的段同名，所以 `from` 只有一種意思。
   - 同一個分隊的同一格，有好幾筆 `from` 都走過：用**最晚走過**的那一筆，和寫的先後無關。同一段走兩次就靠它：`drop` 同時寫 `from: "approach"` 與 `from: "drop"`，第一次接 `approach`，第二次接第一次的 `drop`。
   - **角色不管玩家開還是電腦開都帶**：沒選的角色由電腦開（`ifNotChosen` 預設 `"ai"`），結果一樣用角色代號記損傷、油、彈。`shareWith` 的兩個角色是同一個單位，寫哪一個都找得到。電腦開的在來源那一步沒了，這一段不出場；玩家的沒了（`next-seg` 換新機），用這一段自己的開場狀態，不帶殘骸。
   - 每一筆都沒走過，或走過的那一步沒有這個分隊（這個角色寫 `"absent"` 而沒被選、或這種兵器沒有它的機種）：用 `ifSkipped`。寫了 `carry` 的分隊與 `as`，`ifSkipped` 都要有（可以是空的 `{}`＝用這一段自己的開場狀態）。
   - **不准悄悄變回全新**：前面走過的段也有同名的分隊或角色，就要嘛寫 `carry`，要嘛列進 `fresh`（**補** `segments[].fresh`）表示故意從新的開始，例如回艦換一架再出擊。兩個都沒寫就擋。
   - 中間飛過航程的，油、引擎、受損用航程的輸出；比航程早的結果被它蓋過，比航程晚的蓋過它。
   - 疊的順序：這一段的開場狀態（含選項改過的）→ 帶入或 `ifSkipped` → 航程。

   `count` 三選一：數分隊、數某角色的剩彈、某個條件成立記 1（**補**後兩種）。單位的結局照 0-5a 的三格讀：`alive` 就是 `life`、`rest`、`left` 一起帶。世界收 `marks` `fires` `props` `slicks` `wrecks` `grids` `networks`；`wrecks` 是坐底的船，下一段照樣擋彈擋路。
6. **一場一型**：一個角色在一種兵器底下只開一型。同一個位置想多給一型，另立一個角色，`goal` 寫 `"@原來的角色"`。

**理由**：檔案由人和 AI 手寫，最怕「寫了沒作用」和「漏了不知道」。所以不認得就擋、漏了就講；預設集中一處；路徑規則只有兩種。

**最小範例**（珍珠港，中間段的結束條件；兩個都從樣本檔抽出來）

樣本 `pearl-harbor-1941` 的 `segments.ewa.endWhen`：

```json
{"any": [{"shoot-down": {"by": "player", "atLeast": 4}}, {"t": 120}]}
```

樣本 `midway-1942` 的 `chains.sub.steps`：

```json
[{"seg": "inside", "roles": ["skipper"]}, {"seg": "pinned", "roles": ["skipper"]}, {"seg": "kaga", "roles": ["skipper"]}]
```

<!-- 試：包 -->
```json
{ "id": "europe", "schema": 1, "version": "0.1.0", "engine": "0.3.0", "name": "pack.europe",
  "needs": ["common"], "units": {"alt": "ft", "dist": "mi", "speed": "mph"} }
```

**怎麼驗**：9 份樣本過 `--draft`；附錄 A 每一格故意寫錯型別一次、每個必填故意刪一次，都要抓到並講出路徑；把 `endWhen` 刪掉要擋；故意寫壞的路線各擋一次：繞圈、跳到不存在的步、沒有人判、打不完、一段都沒打、任務要看的段不在這條鏈、同名的隊伍沒寫 `carry` 也沒寫 `fresh`（`docs/plans/07-chain/cases.mjs`）；同一份檔展開兩次逐字相同。

---

## 2. 兵器表 `unit.json` 與武器檔（第 24 題 ★）

**決定**

1. 手冊 3.9 的格子照寫；要哪些參數、單位、意思由 0-5a（5、11、12、14、16 題）定，這裡定放哪一格、必填、預設。
2. **武器自己一份檔** `units/<武器代號>/weapon.json`，兵器表只用代號指。同一枚魚雷的資料只有一份（CAP-59）。
3. **導引拆四塊**（回答 0-5a 第 26 節）：`lock`、`guidance`、`flight`、`fuzeSpec`，欄位名稱照 0-5a 第 12 題。手冊的 `"guidance": "coord"` 一個字的寫法保留，等於 `{"type": "coord"}`。`fuze` 留給砲彈、炸彈、深水炸彈；導引飛彈寫 `fuzeSpec`，兩個同時寫就擋。
   武器另有三格（**補**）：`multi` 一次鎖好幾個目標（`{count, spread}`，0-5a 第 12 題）；`floorM` 目標低於幾公尺就打不到（高角砲）；`lowAlt` 目標太低時命中剩幾成（機砲）。
   砲座的 `bundle` 是「電腦的自動武器，一枚代表同一座砲連續幾發」，預設 8；玩家打的一律一發一枚。
4. **搭載**欄位照 0-5a 第 16 題：`what count order parallel intervalSec prepSec clearSec blocking exit`，是清單，一艘可以載兩種。
   **同時導引幾枚有兩格，兩道都要過**：武器的 `guidance.channels` 管這一種武器，兵器的 `guideChannels` 管這個單位全部要導引的武器合計。只射一種時就是兩格取小的；`null`＝那一道不限。
5. **電腦的急轉加成 `ai.push`**（**補**，0–1，預設 0）：電腦開這架飛機時，急轉加成最多填多少，0＝照真實。和玩家的是同一份力學（0-5a 第 5 題的 `push`）；要讓王牌敵機也急轉，只改那架飛機的這一格。它不是 `assist`（只在玩家坐著時作用），也不是難度的六項。
6. **每種動法的參數**放 `engine/schema/move/<動法>.json`，名稱、單位、範圍、預設各一格；`params` 寫了表裡沒有的就擋。單位照 0-5a 第 5、14 題：

   **`fixed-wing` 固定翼**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `massKg` | 公斤 | 必 | — | 100–400000 | 空重＋人＋油 |
| `areaM2` | 平方公尺 | 必 | — | 5–700 | 翼面積 |
| `thrustMilN` | 牛頓 | 必 | — | 200–2000000 | 不開後燃器 |
| `thrustMaxN` | 牛頓 | 必 | — | 200–2000000 |  |
| `clSlope` | 係數 | 選 | 3.6 | 1–8 | 升力係數斜率，**每弧度**。是空氣動力係數，不是角度，`schema/` 不換 |
| `cd0` | 係數 | 選 | 0.023 | 0.003–0.2 | 零升阻力 |
| `inducedK` | 係數 | 選 | 0.15 | 0.01–1 | 誘導阻力 |
| `waveDrag` | 係數 | 選 | 0.045 | 0–1 |  |
| `gearDrag` | 係數 | 選 | 0.025 | 0–1 |  |
| `flapDrag` | 係數 | 選 | 0.045 | 0–1 |  |
| `brakeDrag` | 係數 | 選 | 0.12 | 0–1 |  |
| `maxG` | G | 必 | — | 1.2–15 |  |
| `minG` | G | 選 | -3 | -8–0 |  |
| `rollRate` | 度／秒 | 必 | — | 10–450 | 最多滾多快 |
| `pitchTau` | 秒 | 選 | 0.12 | 0.02–5 | 俯仰反應時間 |
| `rollTau` | 秒 | 選 | 0.18 | 0.02–5 | 滾轉反應時間 |
| `spoolSec` | 秒 | 選 | 0.8 | 0–30 | 推力跟上油門 |
| `cruise` | 公尺／秒 | 選 | 最省油的速度 | 15–700 |  |

   **`surface` 水面船**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `maxSpeed` | 公尺／秒 | 必 | — | 0.5–40 |  |
| `accel` | 公尺／秒² | 必 | — | 0.002–5 |  |
| `turnRate` | 度／秒 | 必 | — | 0.4–60 | 最高速、滿舵 |
| `rudderSec` | 秒 | 選 | 8 | 0–60 | 舵從正中到滿舵 |
| `turnLoss` | 比例 | 選 | 0.3 | 0–1 | 滿舵時掉幾成航速 |
| `cruise` | 公尺／秒 | 選 | `maxSpeed` 的八成 | 0.5–40 |  |
| `beachable` | 真假 | 選 | 假 | — | 可以搶灘 |

   **`sub` 潛艦：`surface` 的全部，再加**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `submergedSpeed` | 公尺／秒 | 必 | — | 0.5–25 | 水下最快 |
| `maxDepthM` | 公尺 | 必 | — | 10–1000 |  |
| `scopeDepthM` | 公尺 | 選 | 18 | 3–40 | 潛望鏡深度 |
| `diveRate` | 公尺／秒 | 選 | 0.6 | 0.02–15 | 每秒潛幾公尺 |
| `silentSpeed` | 公尺／秒 | 選 | 1.5 | 0.2–15 | 靜音 |
| `batteryMin` | 分鐘 | 選 | 60 | 1–1000000 | 全速用多久 |
| `airMin` | 分鐘 | 選 | 2880 | 1–1000000 |  |

   **`tracked` 履帶**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `maxSpeed` | 公尺／秒 | 必 | — | 0.5–40 |  |
| `accel` | 公尺／秒² | 必 | — | 0.05–10 |  |
| `turnRate` | 度／秒 | 必 | — | 4–180 |  |
| `groundPressure` | 倍數 | 選 | 1 | 0.1–5 | 接地壓力，一般戰車＝1 |
| `turretRate` | 度／秒 | 選 | 砲塔關節的 `rate` | 1–120 | 砲塔轉多快 |

   **`wheeled` 輪式：`tracked` 的全部，再加**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `turnRadiusM` | 公尺 | 必 | — | 1–60 | 最小迴轉半徑 |

   **`walk` 步行**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `speed` | 公尺／秒 | 必 | — | 0.2–10 |  |
| `turnRate` | 度／秒 | 選 | 180 | 20–720 |  |

   **`static` 固定砲**

| 參數 | 單位 | 必填 | 預設 | 合理範圍 | 說明 |
|---|---|---|---|---|---|
| `traverseRate` | 度／秒 | 選 | 10 | 1–180 | 左右轉 |
| `elevRate` | 度／秒 | 選 | 5 | 1–180 | 上下抬 |

   `fixed-wing` 的預設來自提煉包第 1 節的程式數字，其餘是【預設】。範圍很寬，只用來抓單位填錯：`rollRate` 寫 1.4 會擋，並說「看起來填成弧度了，換成度是 80.2」。大船與固定砲轉得很慢，範圍的下限低，填成弧度不一定抓得到；`tools/new-unit` 的空白檔在旁邊印出單位。吃水、涉水、爬坎、爬坡照手冊寫在 `draft`、`fordM`、`traction`，**不在 `params` 再寫一次**；`schema/` 展開時抄進 0-5a 第 14 題要的位置。

7. **怎麼標假設**：`sources` 是「哪一格 → 出處網址」，`assumed` 是沒查證的路徑清單，可以寫一整塊（`"nerve"`）。機體、武器、感測的每個數字，兩邊都沒有就列「沒標出處」。完整檢查：`public` 的場擋、其餘列警告。`assumed` 與 `sources` 同時寫到同一格也擋。
8. **同型不同年份**：`variants.<名稱>`，引用時寫 `packs.unit` 加 `@名稱`（`"pacific.a6m@1944"`）。合併規則一條：**物件逐格合併、清單整個換掉、`null` 回到預設**。變體准改任何格子，但 `id`、`class`、`model` 的分區數不准動；分區不同就另立兵器。
9. 給畫面與座位的格子（回答 0-5c）：`seats[].preset` 用 0-5c 座位檔的代號，沒有 `seats/<座位>.<預設>.json` 就擋；`seats[].sight` 瞄準具樣式、`seats[].eye` 眼睛節點、`sound`、`look`（底圖、漆色、貼花）、`equips`（座位零件的 `needs` 對它）。

**理由**：武器單獨一檔，穿越與史實、飛機與潛艦才會指到同一枚；參數表獨立，加一種動法不必動兵器格式。

**最小範例**

<!-- 試：兵器表 -->
```json
{ "id": "pacific.a6m", "schema": 1, "class": "air", "kind": "fighter",
  "move": [{"kind": "fixed-wing", "params": {"massKg": 2410, "areaM2": 22.4, "thrustMilN": 9800, "thrustMaxN": 10400, "maxG": 7, "rollRate": 80}}],
  "prop": {"stall": 31, "ceilingM": 10000, "negGCut": 1.5}, "ai": {"push": 0}, "engines": [{"id": "e1", "power": 1}],
  "sensors": [{"kind": "eye", "rangeM": 9000, "arc": 300, "sunCone": 12, "sunFactor": 0.4}],
  "mounts": [{"part": "pacific.mg-20-type99", "zone": "wingL", "crew": "player", "rounds": 60}],
  "loadouts": {"default": [{"station": "belly", "store": "pacific.drop-tank-330l", "count": 1, "drop": true}]},
  "breakParts": ["body", "wingL", "wingR", "tail", "nose"], "seats": [{"seat": "air", "preset": "fighter"}],
  "variants": {"1944": {"move": [{"kind": "fixed-wing", "params": {"massKg": 2733, "areaM2": 21.3, "thrustMilN": 10900, "thrustMaxN": 11600, "maxG": 7, "rollRate": 97}}]}},
  "model": "pacific.a6m2", "sound": "radial-14", "sources": [], "assumed": ["move", "prop", "sensors", "mounts"] }
```

<!-- 試：武器 -->
```json
{ "id": "common.antiship-missile", "schema": 1, "class": "missile", "chargeKg": 220,
  "damage": {"kind": "underwater", "power": 0, "holeM2": 7}, "speed": 290, "reloadSec": 3,
  "lock": {"kinds": ["ship"], "minM": 1200, "maxM": 30000, "coneDeg": 28.6, "timeSec": 0.9, "parts": true},
  "guidance": {"type": "antiship", "fovDeg": 68.8, "n": 3, "maxG": 12, "relock": true},
  "flight": {"thrust": 60, "maxSpeed": 290, "dropSec": 0.6, "cruiseAltM": 8, "terminalM": 1300, "terminalAltM": 1.6},
  "fuzeSpec": {"armSec": 1, "hp": 20, "signature": {"radar": 0.2}}, "sides": ["near", "port", "starboard", "alternate"],
  "sources": [], "assumed": ["chargeKg", "guidance", "flight", "fuzeSpec"] }
```
（兩份的數字只是示意，沒有查證，所以都列在 `assumed`。）

**怎麼驗**：上面兩份與手冊 3.9 的例子過檢查；參數多寫一個、少寫一個各擋一次；`rollRate` 寫 1.4（弧度）要擋；每一種角度格載入後和手算的弧度相同；`ai.push` 改 1，電腦的轉彎率和玩家填 1 相同；變體展開後逐格比對；`assumed` 拿掉一格要列出「沒標出處」；掃描兵器表找不到難度與等級字樣。

---

## 3. 船體與沉沒 `hull.json`、`sink.json`（第 25 題 ★）

**決定**

1. 兩份都由模型管線產生，不手改：`hull.json` 來自 `params.json`、`zones.src.json`，`sink.json` 來自 `sink.src.json` 加模型的船形。`from` 記來源的雜湊；檢查時重算一次，不同就擋，並說是模型改了沒重產、還是有人手改。
   **產物的欄位以管線為正本**（`tools/models/lib/format.mjs` 與產生它的程式），附錄 A〔船體〕〔沉沒檔〕照它寫。角度是弧度、向左為正（第 0 節第②條）。
2. **分區多一格 `kind`**（**補**；回答 0-5c）：`turret` `aa` `magazine` `engine` `rudder` `bridge` `funnel` `hangar` `flightdeck` `catapult` `radar` `hull` `wing` `tail` `cockpit` `fuel` `track` `runway` `wall` `building`。壞掉的效果預設、`disabled` 條件的 `what` 都查它，不用猜分區名字。
3. **三態**：檔裡只寫耐久與規則（`hp` `suppress` `recoverSec` `effects`）；`suppress`、`repairSec` 沒寫是 `null`：打不啞、不能搶修（寫 0 是另一個意思）；執行時的 `{ state, hp, until }` 在 0-5a 第 8 題。戰役檔的 `initial.zones` 只寫狀態名。
4. **`effects` 准用的字**：`power` `rudder` `firecontrol` `flightdeck` `radar` `speed` `guns` `crew` `flood`，可以寫 `{"speed": 0.5}` 這樣帶數字。
5. **狀態型弱點**照手冊：`whenState[].if` 目前准寫 `hangar`、`parked`、`cargo`、`power` 四個；`chain` 指到不存在的分區就擋，繞成圈也擋。
6. **裝甲**：`armorMm` 寫一個數，或 `{front, side, rear, top}`（**補**）。沒寫的面用 `side`。穿深寫在彈種的 `pen`（距離、毫米的表），命中時照飛行距離內插成 `penMm`；沒有表就是 `null`，不看裝甲。穿不穿得過怎麼算在 0-5a 第 8 題。
7. **`sink.json`** 照手冊，加 0-5a 要的 `floodT`、`capsizeDeg`、`holdSec`。`draftM` 就是 0-5a 說的 `draft`。和初稿不同、改照管線的：

| 事 | 寫法 |
|---|---|
| 水密艙 | `compartments`：`id` `name` `z0` `z1` `side` `y0` `y1` `volM3` `perm` `xM` `capT` `to`。`to` 是和哪幾艙相鄰，兩邊有一邊寫就算 |
| 舷側 | `C` 中、`P` 左、`S` 右 |
| 重量與寬 | `massT`、`beamWlM`（水線寬；航母的水線寬和全寬差很多） |
| 彈藥庫、油槽 | `magazines`：`id`（和一個艙同名）`z0` `z1` `turret` `tons` `kind`；`tanks`：`id` `z0` `z1` `side` `tons` `kind`。單位是噸 |
| 甲板 | `deckMap` 高度圖：`cellM` `x0` `z0` `nx` `nz` `y`；甲板室擋不擋得到才看得出來 |

   `hull.json` 的：砲座 `mounts` 寫 `yaw`、`arc`，都是弧度；`cuts` 是「名稱 → `{axis, at}`」；掛點在來源檔叫 `hardpoints`，產生後叫 `stations`。
   **彈藥庫怎麼對到分區**：`turret` 有寫的，那座砲在 `hull.json` `mounts[]` 的 `magazine` 就是它的分區；`turret` 是 `null` 的，找中心落在 `z0`–`z1` 裡、`kind` 是 `magazine` 的分區。油槽用後一種找 `fuel`，找不到就只算漏油、不能直接打。
8. **和模型怎麼比**：①分區名稱與數量 ②落點表每一格離隔壁 ≥8 公尺（艙短的照手冊放寬）③每一座彈藥庫都對得到分區 ④切面：船的 `cuts` 和 `sink.json` 的 `cuts` 是同一組數字；飛機切出來的塊和 `breakParts` 同名同數（塊的名稱看模型節點，不看切面的名稱） ⑤船長、寬、吃水和 `refs.json` 差 ≤1%。沉法有沒有跑掉由 `sinkCheck` 管。
9. **通用分艙**給沒有專屬資料的船，輸入只有五個：長、寬、吃水、排水量、船種（`capital` `carrier` `destroyer` `cargo` `tanker`）。船種決定幾道橫隔、有沒有縱隔、彈藥庫與油槽放哪、浸水率；`from.kind` 寫 `"generic"`。有指定沉法、或是主要目標的船，不准用通用分艙。

| 船種 | 橫隔（段數） | 縱隔 | 彈藥庫 | 油槽 |
|---|---|---|---|---|
| `capital` | 12 | 三排 | 前後各一 | 雙層底 |
| `carrier` | 12 | 三排 | 前後各一 | 前後航空燃油各一 |
| `destroyer` | 9 | 沒有 | 前後各一 | 舯前後 |
| `cargo` | 7 | 沒有 | 沒有；載彈藥時整個貨艙都算 | 機艙一個 |
| `tanker` | 10 | 兩道 | 沒有 | 貨艙全部 |

   段數與比例是【預設】，等 1-7b 試沉後校正。

**理由**：分區種類寫明，效果、條件、結算才不必各猜一次；通用分艙只要五個查得到的數字，次要的船就能一週內有得沉。

**最小範例**（只列一個分區）

<!-- 試：分區 -->
```json
{ "zone": "hangar-mid", "kind": "hangar", "shape": "box", "at": [0, 14, 5], "size": [22, 6, 60], "hp": 40,
  "effects": ["flightdeck"], "armorMm": {"front": 25, "side": 25, "rear": 25, "top": 0}, "mat": "steel",
  "whenState": [{"if": {"hangar": "armed"}, "fuel": 3, "chain": ["hangar-fwd", "avgas"], "delaySec": [20, 60]}] }
```

**怎麼驗**：改模型一個分區而不重產，要擋；手改 `hull.json` 一個數，要擋；`chain` 繞圈要擋；管線用假船產生的 `hull.json`、`sink.json` 拿附錄 A 的表檢查，0 個錯（這次跑過兩艘）；五個船種各產一艘，靜置 60 秒不翻、各中兩枚魚雷會動；大和用通用分艙要擋。

---

## 4. 兵器與無雙（第 26 題 ★）

**決定**

**一、另開一條鏈，還是同一段加補丁**

| 情況 | 寫法 |
|---|---|
| 時刻、段數、目標不同 | 兩條鏈，各走各的段 |
| 同一段，只差天氣、位置 | 段的 `byArms`，准改環境、遮蔽區、分隊的位置與隊形、`world.anchors` 的位置 |
| 只差勝負與星星 | 同一段，`goal.historic`、`goal.breakthrough` 各一套 |
| 只差任務條、油、支援、沒彈怎麼辦 | 角色的那一格寫 `{"historic": …, "breakthrough": …}`（**補**，只開放 `onPlayerLost` `onDry` `fuelRule` `bar` `support`） |
| 只差坐哪一種座位 | `preset` 也可以這樣分（**補**）：同一段史實開俯衝轟炸機、穿越開 F/A-18，按鍵不同，寫 `{"historic": "dive", "breakthrough": "modern"}` |
| 只有無雙走 | 鏈寫 `"arms": []`、`"rampageArms": […]` |

**無雙走得到的段，`byArms.historic` 和 `byArms.breakthrough` 都只准改環境與位置**。手冊只限制史實那一邊；可是改了穿越那邊的守軍，兩種兵器的敵人一樣會不同。試填塔拉瓦時撞到。

**二、無雙**：照手冊 3.6。補的規則：

- 併在一起的群與 `enter: "event"` 的群，第一次進場以後由 `scale` 接管；之後成員自己的 `spawn`、走廊的 `arriveAt` 不再作用。`launchFrom` 的群從自己開始的那一刻倒數。
- 兩段都倍增同一群（例如兩段登陸的火點）：後段的總數、已清掉、已進場從前段帶進來，不再乘一次。
- 整條鏈的目標時間合計各段，不算段與段之間那一頁。
- `rampage.byArms.historic` 准寫的只有：`playerBoost`、`timeScale`、`x3TimeScale`、`attackersScale`、`patch`（只准 `roles.<角色>.start`）、`scale` 裡的 `batch` `liveMax` `nextAt` `maxWaitSec` `gapSec` `from`。
- 進場表的數字起點：`batch`＝底數的三分之一（最少 1），`liveMax`＝那一類名額減掉固定在場的，`nextAt`＝`liveMax` 的三分之一。名額本身在 0-5a 第 24 節，由 1-9 壓力測試校正。

**三、`playerBoost` 乘在哪**

| 格 | 乘在 |
|---|---|
| `damage` | 傷害事件的 `power`、`penMm`、`holeM2` |
| `blast` | `radiusM`；給效果看的炸藥量乘三次方（半徑大一倍＝炸藥八倍），畫面才對得上 |
| `shellSpeed` | 初速、魚雷航速；有效距離跟著遠 |
| `reload` | 裝填秒數除、每分鐘發數乘、每發發熱除 |
| `salvo` | 按一次射幾枚；同時導引的上限也一起乘 |
| `aimAssist` | 準星吸附的角度、鎖定錐的寬度 |

找的順序：角色＋武器 → 角色 → 武器 → 整份；找到的那一格直接用，不再相乘。武器的鍵可以寫代號（`pacific.torpedo-mk14`）或種類（`gun` `torpedo` `bomb`…）。`schema/` 展開時算成一張表交給核心，核心不知道有這回事（0-5a 第 17 題的 `boost`）。只給玩家那一架。

**四、掛載**：`loadouts.<名稱>` 的完整寫法是 `{stores, plus, patterns, recommended, text}`，只寫清單等於只寫 `stores`。加量＝有寫 `plus` 用 `plus`，沒寫就 `stores` × 倍率、進位。倍率在 `packs/common/rules/ammo.json`：標準 1、加量 2。選「標準」有分數加成，但用過補給就不給。掛點有 `maxKg` 而加量超重的，列出來、不擋。穿越的戰役檔只准寫 `recommend`：先列哪一到三組，不是限制。挑戰卡每張預設 +15%，一場最多選三張。

**五、代用** `substitutes`：`{unit, use, text}`。戰役檔照樣寫設計上要的 `unit`，展開時才換成 `use`。等真的模型好了，刪掉那一筆就好。`use` 必須和 `unit` 同一個 `class`。結算頁最下面多一行「這一場先用 A 代替 B」。

**六、沉沒參數**：`sinkTuning.<兵器或 rampage>.<分隊>` 只收手冊 3.7 的 12 格；`counterFloodMaxM3` 不收 `null`；分隊不是船就擋；`rampage` 那一欄史實無雙不讀。

**七、規定 31 怎麼查**：檢查工具把每一條鏈 ×（史實、穿越）×（關、2 倍、3 倍）×（每一個變化、可以疊的挑戰卡、三種難度）**真的展開成最後的樣子**，再對展開後的資料逐項比，不是看原檔有沒有寫某一格。這樣補丁繞路也藏不住。9 份樣本共展開 112 種，全部跑完不到 1 秒【實測，雲端】。

| 查什麼 | 做法 |
|---|---|
| 史實無雙敵軍不減 | 兩種兵器各展開 2、3 倍，敵友每一群的機型、總數、開場狀態、命令逐格相同 |
| 不點名武器 | 走整棵條件樹，遇到 `weapon` `store` `maxShots` `maxHits` 又不在 `goal.historic` 就擋 |
| 目標時間與場長上限 | 照乘數算出每一種的秒數，上限要比它長 |
| 名額 | 照最壞情況加總，超過只列出 |

**名額照最壞情況加總，會多報**：分批來的走廊當成同時在場。珍珠港無雙列出飛機 56（放寬到 40），照時間錯開實際約 39–40【推估】。只列出、不擋，真正同場幾架由試跑量。

**理由**：敵人只有一份、差別只准寫在白名單，兩種兵器才真的在打同一場。

**最小範例**（不列顛空戰的無雙）

樣本 `britain-1940` 的 `segments.three-raids.rampage`：

```json
{
  "scale": [
    {"group": "bombers", "id": "bombers", "batch": 6, "liveMax": 24, "nextAt": 18, "lastTogether": 2, "from": "same"},
    {"group": "escorts", "batch": 3, "liveMax": 12, "nextAt": 9, "from": [{"at": "@spawn_escort", "alt": 6000}]}
  ],
  "attackersScale": 1.5,
  "mainTough": null,
  "timeCapSec": 720,
  "failAfterSec": 900,
  "patch": [
    {"remove": "groups.far-raid"},
    {"remove": "groups.far-escort"},
    {"set": "groups.others.order", "to": {"do": "patrol", "area": "@area_estuary"}}
  ],
  "byArms": {
    "historic": {
      "playerBoost": {"damage": 4, "shellSpeed": 1.5, "aimAssist": 1.5},
      "timeScale": 1.5,
      "patch": [{"set": "roles.fighter.start", "to": {"from": "air", "at": "@spawn_player_near", "alt": 5800, "speed": 110}}]
    }
  }
}
```

**怎麼驗**：規定 31 那張表每一列一份故意寫錯的樣本；`byArms.breakthrough` 改分隊數量要擋；`playerBoost` 每一格單獨開，射靶場量到的倍數和表相符；同一場展開兩次逐字相同。

---

## 5. 條件清單、時間表、指定打法（第 27 題）

**決定**

**一、怎麼判**

- **條件只由 `engine/core/` 判**。玩法零件的 `mode.json` 只列自己用哪些；`rules.js` 不登記條件、不判勝負，只記結算圖要的數字。每 6 步（0.1 秒）算一次；`sink`、`destroy` 這類靠事件的，事件發生那一步就算。
- 每個條件只回三樣：成立了沒、做到多少、要多少。任務條、結算那一行、差多少都從這裡來，座位包不自己算。
- **一段之內**，後一類在星星裡只看結束那一刻；**跨好幾段**（整條鏈的 `goal`、步驟的 `when`）照第三欄疊。每一段各記做到多少（結果的 `tally`），由 `chainState()` 疊起來（0-5a 第 17 題）：

| 種類 | 哪些 | 好幾段怎麼疊 |
|---|---|---|
| 一旦成立就鎖住 | 下面兩列以外的全部：打掉、擊落、命中、致命傷、到達、投了、撤離、沉法、近身、穿串、`player-lost`、`protect-failed`、`damage-taken`、`no-friendly-fire`、`state-time`… | 加起來；總數取最大的那一段（`state-time` 的總時間也加） |
| 會變回去 | `protect` `hull` `fuel` `usable` `survive` `returned` `escape` `heel` `hold` `inflight` `coverage` `hit-rate` `procedure` | 看最後記到的那一段；`fuel` 之後飛過航程的看航程，`returned` 見 0-5a 第 17 題 |
| 從頭到尾都要守住 | `undetected` `escort` `cease-fire` | 每一段都要成立，取最差的一段 |

- 寫了 `segment` 只看那一段（走過好幾次的，照上表疊那幾次）；寫了 `eachSegment` 是走過的每一段都要成立。那一段沒走過，條件不成立。前面的段打掉、帶過來的殘骸，不在後面的段再算一次。
- `not` 套在會變回去的條件上，星星一樣只看結束那一刻。
- 數量：`"all"` 與幾成用倍增後的總數，含還沒進場的；幾成算出小數一律進位。
- `within` 從 `after` 那件事開始數，沒寫從這一段開始。`after` 准寫：條件代號、`first-hit`、`last-hit`、`last-hit-underwater`、`first-shot`、事件的 `id`；寫別的就擋。`last-hit` 每打中一次就重新數，`last-hit-underwater` 只看水下的命中。
- `protect-failed` 沒寫數量＝讀同一套 `win` 裡 `protect` 的數字（**補**）。不然難度只改了贏的那一格，兩邊會對不上。

**二、每一條的精確判定**（手冊 3.5 打勾的；沒列的照字面）

| 條件 | 判定 | 記功勞 |
|---|---|---|
| `sink` | 船的 `life` 到 `dying` 或 `gone`；第一次到的那一步算。坐底、翻覆擱底看 `rest`，離場看 `left`，都不另外判 | 事件的 `credit` |
| `destroy` | 非船：主體分區 `destroyed`；指到船就等於 `sink`。配 `part` 改看那個分區；`state: "suppressed"` 打啞也算 | 同上 |
| `cleared` | 上面兩個，加：打停（動力 `destroyed`）、逼退、離場、提早丟彈、隊伍剩不到三成、母艦停飛後沒放出來的 | 逼退算最後讓它受壓的人；都沒有就不算任何人 |
| `doomed` | 0-5a 第 9.7 節的致命傷；只上升不退回 | 造成那一刻的那一發 |
| `disabled` | 那一類分區全部不能用；`guns` 看主砲塔。**補** `aa`（機砲與高射砲）與 `leftAtMost`（剩幾成以下就算） | 最後一座 |
| `heel` | 橫傾絕對值 ≥ 幾度，連續 1 秒 | — |
| `flightdeck-out` | 放飛分區壞、橫傾 >8 度、停電、沉沒中，任一個 | 造成的那一發 |
| `sink-class` | 0-5a 的 `sink-verdict` 裡，`sinkClass` 或 `also` 任一個等於指定的那一種。`also` 含 `cap-left`、`cap-right`，所以往左翻再爆也算左翻；定案以後才側翻的另記 `capsized-late`，不分左右、不補發。`"@order"` 看這次輪到的 | — |
| `hit` | 命中事件；啞彈看 `exploded` | — |
| `close` | 見下面三 | 只算玩家 |
| `dive` | `Release` 的 `diveDeg`（投彈前 5 秒內最大的俯角）與 `altM` 都在 `signatureDive` 內，落點離瞄準點 ≤ `missMaxM` | 只算玩家 |
| `strafe-chain` | 一趟之內（離最近目標 800 公尺內開始，全部離開 1,500 公尺外結束）打下 `count` 架，做到 `times` 趟 | 只算玩家 |
| `streak` | 兩次清掉之間 ≤ `comboSec` | 只算玩家 |
| `sequence` | 照順序；後面的先成立不算，要在前一個成立以後再發生一次 | — |
| `damage-taken` | 玩家（或那一隊）收到的事件次數；`fired-upon`＝敵彈從 50 公尺內經過或命中 | — |
| `state-time` | 狀態成立的步數 ÷ 60；`exposed`＝任何敵方雷達的情報裡有你 | — |
| `undetected` | 敵方對你的情報沒到 `suspect` | — |
| `chose` | 選過那一項。開打前與段間選的在整場紀錄，戰鬥中選的看 `choice` 那一筆；整條鏈選過的都在 `chainState.chose` | — |
| `released` | 那一種武器已投 ÷ 開場帶的；`group` 是敵方就算幾架投完 | — |
| `forced-turn` | 目標 10 秒內改變航向 ≥30 度，而且同一段時間它受壓 | 讓它受壓的人 |
| `time-bought` | 敵方主力走到目標線的預估時間，比沒受干擾晚了幾秒 | — |
| `escape` | 沒有任何敵方情報連續幾秒 | — |
| `reach` | 分隊的位置進到區域，或越過線；`atLeast` 沒寫＝1 | — |
| `usable` | 跑道、甲板還通的段數比例 | — |

**三、近身命中**：一枚彈射出時就記好離目標船體最近點幾公尺、第幾趟（0-5a 的 `Release`）。
- **一趟**：進到離任何一艘敵艦 `inM` 內開始；離**這一趟投射過的每一艘**與主要目標都超過 `outM` 才結束。由核心數，發 `pass` 事件。不量「最近的敵艦」，因為圓陣很密，每趟會多飛十幾秒。
- **`close` 成立**：`hits` 發命中、分布在 `passes` 趟以上、每一發射出時都在 `inM` 內；其中至少 `mainHitsBeforeSinking` 發是在主要目標「沉沒中」以前打中它，其餘打哪一艘敵艦都行。
- 主要目標沉後 `afterSinkSec`（**補**，預設 90）秒內打中的也算，補得到最後一顆星。勝利後還能打多久是 `mode.json` 的 `afterWinSec`，`strike` 寫 90。

**四、「由玩家親自做到」**（和 0-5a、0-5c 的 `hand` 同一格）

| 情況 | 算不算玩家的 |
|---|---|
| 玩家扣的扳機，射後不理的飛彈 | 算 |
| 玩家射出、導引到一半換武器或換目標 | 算 |
| 玩家坐的單位，自動砲手或自動分工射的 | `by: "player"` 算；`hand` 是假，近身、俯衝、穿串、穩定三連擊不算 |
| 僚機、友軍打中玩家標定的目標 | 不算，算 `ally` |
| 誘爆、油火燒過去、逼它撞上 | 算給點火或逼退的那個人 |
| 玩家已離開座位、電腦接手 | 不算 |

**五、玩法零件登記新條件**：`mode.json` 的 `conditions` 只能列引擎已有的，或用 `{id, params, as}` 把已有的組合起來取一個名字（**補**）。真的沒有的，由 `core/` 新增一條；只增不改，不算接口修改。這樣每個條件一定存得了、重播得出來，不帶畫面快跑也判得出輸贏。

**六、三套星**：`historic`、`breakthrough`、`rampage` 各一套，共用的寫 `common`；`common` 不准有星。只准史實出現的四個參數怎麼掃，見第 4 節之七。

**七、補的條件**

| 條件 | 用在哪 |
|---|---|
| `inflight` `{kind, atMost}` | 薩馬島：還有玩家的魚雷在水裡就先不結束 |
| `fire-spread` `{group, atLeast}` | 被別艘的油火引燃幾艘。**之後**，跟著海面油火（4-3b）；需要 0-5a 的 `ignite` 事件寫明火從哪一艘來 |
| `t` 可以寫 `{"sec", "after"}` | 「最後一次命中後 30 秒」，史實補刀用；「25 秒沒有新的水下命中」寫 `{"sec": 25, "after": "last-hit-underwater"}`。兩個秒數照 0-5a 實測：同舷 3 枚，最後一枚後 22–27 秒才成立致命傷 |
| `disabled` 的 `aa`、`leftAtMost`；`reach` 的 `atLeast` | 拔牙；幾艘越線 |
| `procedure` 的 `visual-frac` | 投彈航線有幾成時間用目視瞄準；**之後** |

**八、時間表的動作**：`spawn` `order` `env` `area` `area-off` `power` `light` `zone` `report` `bar` `promote` `choice` `fx` `blast` `end`。一個事件的 `do` 可以是一個，或照順序的清單（**補**）；預設只觸發一次。`env` 可以加 `overSec`，在幾秒內慢慢變（**補**）。`choice` 是戰鬥中跳出來的選擇，記成輸入紀錄的一筆 `choice`；出擊前的目標卡與段間的選擇不走這裡，記在整場紀錄（第 14 節 F9）。`end` 可以寫 `"ask": true`：核心先發 `end-ask` 事件、交戰照跑，玩家按「看結算」（`tmp.result`）才真的結束。

**九、指定打法 `orders[]`**

| 格 | 型別 | 必填 | 意思 |
|---|---|---|---|
| `id`、`text` | 代號、語言檔代號 | 必 | 題目 |
| `kind` | 代號 | 必 | 類別；同一類不連續出現 |
| `class` | 沉法代號 | 和 `when` 至少一個 | 要沉成哪一種 |
| `when` | 任意條件 | 同上 | 沉法以外的題目 |
| `target` | 分隊 | 選 | 對誰；沒寫看 `sink-class` 自己的 `group` |
| `need` | `{where, hits}` | 選 | 要幾發打在哪：`underwater` `turret` `deck` `aa` `hull`。只是掛載頁的算式，不判輸贏 |
| `loadout` | 掛載名稱 | 選 | 最順手的那一組，先選好 |
| `tips` | `[{text, when, done}]` | 選 | 提示步驟；做到就換下一步 |
| `patch` | 補丁 | 選 | 輪到這題時套，例如指定右翻就把航向換過來。只准動環境與位置 |
| `first` | 整數 | 選 | 第幾次玩固定給這一題 |
| `inTurn` | 真假 | 選，預設真 | 假＝機器人打不穩，先不放進輪流；圖鑑照留 |

- 星星寫 `{"sink-class": {"class": "@order"}}` 就是「照這一次的題目」：題目有 `class` 看沉法，只有 `when` 看 `when`，兩個都有就都要。
- 輪流：先照 `first`，之後挑完成次數最少的，類別和上一次不同；一樣少就用場的種子抽。玩家可以自己改選，或不選（最多兩顆星）。由外殼挑，這次輪到的那一筆放進 `BattleSetup.pickedOrder`，也寫進整場紀錄（0-5a 第 17 題）；沒有就是 `null`。
- 會給星的題目少於 4 種列提醒；`goal.rampage` 寫了 `orders` 就擋。

**理由**：判定只有一份，結算和星星才不會各說各的；題目是資料，加一題不動程式。

**最小範例**（一題沉法、一題拔牙、一題補刀的時機）

<!-- 試：目標 -->
```json
{ "stars": [{"win": true}, {"close": {"rule": "@passRule"}}, {"sink-class": {"class": "@order"}}],
  "orders": [
    {"id": "cap-right", "text": "order.cap-right", "kind": "capsize", "class": "cap-right", "target": "bb1",
     "need": {"where": "underwater", "hits": 3}, "loadout": "antiship-heavy", "first": 1,
     "patch": [{"set": "groups.bb1.hdg", "to": 90}],
     "tips": [{"text": "tip.same-side", "when": {"hit": {"group": "bb1", "by": "player", "atLeast": 1}}, "done": {"doomed": {"group": "bb1", "atLeast": 1}}}]},
    {"id": "defang", "text": "order.defang", "kind": "defang", "target": "bb1", "need": {"where": "turret", "hits": 6},
     "when": {"sequence": {"steps": [
       {"all": [{"disabled": {"group": "bb1", "what": "guns"}}, {"disabled": {"group": "bb1", "what": "aa", "leftAtMost": 0.33}}]},
       {"sink": {"group": "bb1"}}]}}},
    {"id": "finish-off", "text": "order.finish-off", "kind": "timing", "target": "bb1", "inTurn": false,
     "when": {"all": [{"t": {"sec": 30, "after": "last-hit"}}, {"not": {"doomed": {"group": "bb1", "atLeast": 1}}}]}} ] }
```

拔牙的「先」用 `sequence` 寫：第一步是主砲塔全停、機砲剩不到三分之一，第二步才是沉。只寫第一步的話，沒打沉也會成立。

**怎麼驗**：每個條件三個測試：剛好成立、差一點、之後變回去；手冊 3.5「較難寫的幾個」整組過檢查；上面第四點每一列各一個測試；輪流 12 次，沒有連續同類、每題都出現過；`mode.json` 登記一個引擎沒有的條件要擋。

---

## 6. 語言檔（第 28 題）

**決定**

1. 代號：小寫英文加點，`類別.對象.狀況`；第一段只准用這些：`ui` `key` `hint` `why` `report` `coach` `tip` `bar` `order` `choice` `task` `result` `dry` `card` `badge` `challenge` `unit` `ship` `pack` `sub` `label`，或戰役自己的代號。
2. **同一動作不同武器**：`key.<動作>@<變體>`，變體是武器種類或座位（`key.fire.main@torpedo`）。找的順序：動作＋變體 → 動作。
3. **不能用的原因**：`why.<動作>.<原因>`，找不到就用 `why.<原因>`。原因代號由 0-5a 第 12 題那一張表定，語言檔只翻譯。每個原因都要有共用的那一句，檢查工具逐一核對。
4. 帶數字的句子用手冊的帶入型別；單複數寫 `{n|one:…|other:…}`，中文只寫一句。每一句帶入哪些，中英文要相同，少一個就擋。
5. 任務條長句加 `@s` 短句；長度上限照手冊6（鍵名 2–4 字、提示與原因 26 字、教學 22 字、小卡 120 字、「遊戲改了」70 字）。超過的擋。
6. 按鍵與位置只准寫 `{key:…}`、`{at:…}`；句子裡出現「左邊」「右下」「按 W」這類字就擋。左舷右舷是船的方向，准。
7. **缺字**：檢查時擋；正式版真的缺了，依序退回：同包 `zh-TW` → `common` 的 `zh-TW` → 直接顯示代號，並記一筆給回報鍵。不留空白。
8. **字型**：先用系統字型，不下載。數字與單位用等寬數字。假語言（每字長三成）跑版面測試。

**理由**：原因代號由模擬出、句子由語言檔給，兩邊改字都不動程式。

**最小範例**

```json
{ "key.fire.main@torpedo": "魚雷", "why.too-close": "太近了，退到 {dist:min} 外",
  "why.fire.main.too-close": "魚雷還沒解除保險，退遠一點", "bar.shot-down": "已打下 {n} 架，還差 {left} 架", "bar.shot-down@s": "{n}／{total}" }
```

**怎麼驗**：戰役檔、座位檔、`why` 表用到的代號逐一找得到；多餘的列出來；把一個代號拿掉要擋；假語言版面截圖不破。

---

## 7. 替換表（第 29 題）

**決定**：`packs/<戰區>/overrides/<戰役>.json`。打包的最後一層套上去，不改原檔。只有六格能換：`text`（句子）、`livery`（塗裝）、`units`（兵器）、`terrain`（場景）、`anchors`（接點名稱對照）；加總開關 `on`，預設關。

- 換兵器要同一個 `class`、同一組分區名稱；換場景要對照到用過的每一個接點，少一個就擋。
- 套完再跑一次完整檢查，成績鍵不變。
- 開關只有 00 能開，而且只在使用者說了以後；不可以拿它把鎖住的場變成公開。
- 顯示的是換過以後的樣子，所以檢查「公開字樣」掃的是套完的結果。

**理由**：以後想換名字、換地圖，不必動已經驗過的戰役檔，關掉開關就退回。

**最小範例**

<!-- 試：替換表 -->
```json
{ "id": "example-1944", "schema": 1, "on": false, "text": {"example.title": "演習：北方海域"},
  "terrain": {"example-island-1943": "example-atoll"}, "anchors": {"beach_red_1": "beach_north"} }
```

**怎麼驗**：開關各打包一次，關的那一份和沒有替換表時逐字相同；少對照一個接點要擋。

---

## 8. 三種 `tier` 與鎖住的場（第 30 題）

**決定**

| `tier` | 首頁 | 網址直接開 | 檢查 | 產物 |
|---|---|---|---|---|
| `public` | 列 | 可以 | 完整 | 進公開清單 |
| `preview` | 不列；試玩頁自己的連結 | 可以，標「試玩」 | `--draft`，已整合的跑完整 | 只在 `preview/` |
| `locked` | 不列 | 只有知道代號的網址打得開 | 和 `public` 一樣完整 | 檔名是雜湊，不進任何清單 |

**鎖住的場三層把關**
1. **打包**：公開清單、首頁、時間線、致謝、更新說明、下載計畫的索引只從 `tier: "public"` 產生。鎖住的場另產一份，檔名＝代號加鹽的雜湊；離開那個網址就沒有任何檔案提到它。
2. **推之前**：`check:publish` 掃整包輸出，名單在 `tools/check/locked.json`；出現鎖住場的代號、標題、場景代號就擋。
3. **執行時**：首頁只讀公開清單，所以首頁程式根本不知道有這幾場。`?c=<代號>` 進來時，把代號算成雜湊去找檔；找不到就回首頁，不說「這一場鎖住」。

- **公開清單**（回答 0-5c）：`data/public-<雜湊>.json`，網址寫在 `index.html`。欄位：`{ schema, built, chapters: [{ id, text, scenes: [{ campaign, scene, text, card, date, fictional, arms, roles, bytes }] }], mainline: [] }`。
- **預先下載「下一場的共用包」**：只看公開主線的下一場。下一場在主線上是空位（`gap`）時，跳到再下一場，畫面與網路要求都看不出中間少了一場。
- **`?line=full`**：使用者自己的完整主線。程式去抓一個檔名是雜湊的完整主線檔；公開清單、原始碼註解、說明頁都不提這個參數。成績存在同一處，但鎖住場的成績不在一般戰績頁顯示。
- repo 本身是公開的：戰役檔裡鎖住的場只用代號，場景代號、語言代號也用代號；標題那一句放在語言檔的這一場，由 `check:publish` 保證不進公開頁。**有人讀原始碼仍看得到代號**，這一點擋不住，寫明。

**理由**：把關靠「公開的那一份根本沒有」，不靠「有但不顯示」。

**最小範例**：`{ "tier": "locked" }` 加一筆 `locked.json`：`["pacific.special-1945-b"]`。

**怎麼驗**：打包後全文搜尋鎖住場的代號、場景代號，公開那幾個檔 0 筆；把一場鎖住的誤標 `public` 而名單裡有它，要擋；公開頁走完主線，錄下的網路要求沒有鎖住場的檔。

---

## 9. 地形檔（第 31 題）

**決定**：四個檔照手冊 3.16。補的：

1. **`height.bin`**：一串 16 位元整數，一塊一塊排，塊的位置寫在 `terrain.json` 的 `height[]`。每塊自己的格距、起點、一個整數幾公尺（預設 0.05）、基準高度。查高度時從最細的塊找起，塊的邊緣 2 格內漸變。
2. **場景外圈**（主控定案）：`terrain.json` 加 `outer`：`{ radiusM, height, cover }`，一塊格距 60–250 公尺的粗地形，從細地形的邊緣接到更遠。

| 場景 | 細地形半徑 | 外圈半徑 | 外圈為了 |
|---|---|---|---|
| 珍珠港 | 12 公里 | 26 公里 | 兩座主稜在 13–25 公里外 |
| 肯特郡 | 25 公里 | 45 公里 | 兩座雷達站的真實位置 |
| 塔南博戈 | 0.75 公里 | 3 公里 | 前段的船從 1.5 公里外開進來 |

   - 模擬照樣讀它：山擋得住視線與彈，飛機撞得到，船照它的水深走。
   - **外圈不准放陸上單位、可以打壞的建物、會被改的地面**。接點只准 `spawn_` `lane_` `line_` `area_` `obs_` `moor_` `depth_` `burn_` `smoke_` `cam_`。
   - `world.radiusKm` 可以大到外圈的邊；細地形 ≤25 公里照舊。
   - 模型那邊的 `params.json` 已經有 `gridM.outer`，再加一格 `outerRadiusM`。
   - 半徑 26 公里、格距 200 公尺的外圈，原始約 0.14 MB；45 公里的約 0.4 MB【算出來的】，不影響下載。
3. **大小**：模擬用的四個檔壓縮後合計 ≤1.5 MB【預設】，超過列出。例：珍珠港 5×4 公里用 8 公尺、其餘用 30 公尺、外圈 200 公尺，原始約 2.0 MB【算出來的】。
4. **`ground.png`** 8 位元索引圖，號碼＝`ground[]` 的順序；最多 16 種。種類表預設在 `packs/common/rules/ground.json`，場景只寫不同的。
5. **標籤** `zones[]`：由 26 畫在場景的 `params.json`（**補**一格 `zones`，寫法和交戰區 `combat` 一樣，多一個 `tag`），產生時原樣抄進 `terrain.json`。畫法：拿當年的地圖或航照墊底，沿著外緣點 `poly`，一點是 `[東, 北]` 公尺，至少三點、自動接回第一點、邊不交叉；有洞或分成兩塊就拆成兩筆。建物自己在 `layout.json` 寫了 `tag` 的用自己的，沒寫的看它的中心落在哪一塊。
   種類：`military` `industry` `civil` `forbidden` `noburn`；重疊時取最嚴的：`forbidden` > `civil` > `industry` > `military`。`noburn` 可以和別的疊。
6. **港灣與建物**：都由場景的 `layout.json` 產生 `props[]`；碰撞三種 `none` `box` `line`（細長障礙：氣球纜、桅桿、電線）。停著的船不放這裡，放戰役檔的分隊。
7. **資料來源與授權**：每一塊高度在 `refs.json` 寫來源、授權網址、要標示的那一句；沒有授權欄的擋。能用哪些，照 `docs/history/scenes/README.md`（Copernicus、NOAA CUDEM、OS Terrain 50）。掃描地圖與原始高度檔不進 repo。現代與當年不同的，用 `shape.json` 改，寫理由。

**理由**：模擬只認一份高度；外圈和細地形同一種格式，世界接口不必多一個函式。

**最小範例**

<!-- 試：地形檔 -->
```json
{ "id": "tanambogo-1942", "schema": 1, "latLon": [-9.1137, 160.1865], "radiusM": 750, "tides": {"low": -0.35, "normal": 0, "high": 0.35},
  "height": [{"id": "fine", "at": [-750, -750], "stepM": 2, "nx": 751, "ny": 751, "offset": 0, "bytes": 1128002}],
  "outer": {"radiusM": 3000, "height": {"id": "outer", "at": [-3000, -3000], "stepM": 60, "nx": 101, "ny": 101, "offset": 1128002, "bytes": 20402}},
  "groundM": 2, "ground": [{"id": "coral-sand", "speed": 0.7, "sinkRate": 0.01, "mat": "coral"}], "from": "sha256-0000" }
```

**怎麼驗**：平海、有島、有外圈三份假場景過同一組世界接口測試；細地形與外圈的接縫高度差 ≤1 公尺；外圈放一個火點接點要擋；標籤的邊交叉要擋；拿掉授權欄要擋；同一份來源產兩次逐位元相同。

---

## 10. 檢查工具與字表（第 32、34 題）

**決定**

**一、一份欄位表產生全部。** `engine/schema/tables/*.js` 每一格寫：型別、必填、預設、`CAP`、說明。檢查、說明頁、`tools/new-*` 的空白檔、`LOCKED.json` 都從它來。這次的臨時檢查程式就是這樣寫的，附錄 A 是它印出來的。

**二、有哪些檢查**

| 組 | 查什麼 | 擋或列 |
|---|---|---|
| 格式 | 型別、必填、不認得的格子、代號重複、數量 | 擋 |
| 參照 | 分隊、角色、段、選項、`goto`、接點、效果、語言代號、兵器、武器 | 擋；`--draft` 時缺模型、兵器、場景只提醒 |
| 展開 | 每一種組合真的展開再驗一次（第 4 節之七）、規定 31 | 擋 |
| 能力 | 用到還沒做的 `CAP`、標「之後」的條件 | 完整擋；`--draft` 提醒並印出編號 |
| 來襲 | 走廊長度 ÷ 機種巡航速度，和 `arriveAt` 差 >10% 就錯，並說正確的秒數 | 擋 |
| 走得通 | 每條路線用那一場的車跑一次；段間進水四種組合各跑一次 | 擋／段間沉了提醒 |
| 數量 | 名額、預算、下載、面數 | 只列，寫進 `budget.md` |
| 硬保護 | 記憶體估算、每步時間 | 擋 |
| 依賴 | 哪個資料夾引用了不該引用的；`engine/` 出現包裡的字 | 擋 |
| 公開 | 對話網址、個資、路徑、人名、授權、鎖住場 | 擋 |
| 模型、場景、效果 | 25、26、27 各自的（`tools/check/models`、`scene`、`fx`） | 照手冊 |

**三、訊息長這樣**：一行一個錯，先說哪裡、再說怎麼改。

```
✗ packs/pacific/campaigns/samar-1944.json ▸ segments.charge.groups.dd-us.order.ifTargetGone
  只收 "next"、"standing"、"nearest"、"leave"，現在是 "closest"。（手冊4 3.4、07-engine 第 3 題）
△ …▸ segments.pinned.roles.skipper.bar.show  用到「之後」的條件 pinned，這一場還不能標完成
```
`✗` 會擋、`△` 是提醒、`・` 只列出。用 `id` 指位置，不說「第幾筆」。同一個錯在很多種展開都出現時只印一次，註明第一次出現在哪一種。

**四、三種指令**

| 指令 | 跑什麼 | 時間【預設目標】 |
|---|---|---|
| `npm run check` | 格式、參照、展開、依賴、字表、紅線、只跑受影響的單元測試 | ≤3 分鐘 |
| `npm run check:full` | 上面全部不挑、所有場四種組合的機器人、存檔重播、版面截圖、打包大小 | ≤60 分鐘，分機器跑 |
| `npm run balance` | 每格 200 局的勝率與星星 | 可以幾小時；不擋合併，結果開成一份報告 |

另有 `check:publish`（只掃要推的資料夾）、`--draft <檔>`（只看一份）。

**五、`docs/reviews/budget.md`** 自動產生，一段一列：

| 戰役／段 | 兵器 | 無雙 | 船／機／車／點／隊 | 三角形 | 繪製 | 貼圖 | 開打前 | 超過什麼 | 理由 |
|---|---|---|---|---|---|---|---|---|---|
| 珍珠港／`four-waves` | 兩種 | 2、3 倍 | 24／56／0／0／0 | — | — | — | — | 機 56＞40 | 沒寫（走廊錯開，實際約 40） |

沒寫理由的寫「沒寫」，不擋。每次合併和上一版比，變多的那幾格標出來。

**六、字表**（第 34 題）

- **引擎字表**：自動從各包的代號、語言檔名稱產生，加手寫清單 `tools/check/words.json`。掃 `engine/`、`modes/`、`seats/`，出現就擋。
- **人名字表**：手寫，存成雜湊，掃的時候把文字切成 2–4 個字的小段逐一比。存雜湊是因為 repo 公開，清單本身不該是一份名單。來源是 `docs/history/` 查史料時遇到的人名，06 順手加。
- **鎖住場字表**：代號看 `locked.json`；標題與地名同樣存雜湊。
- **誤判**：太短（英文 3 個字母以下、中文 1 個字）不進自動字表；英文要整個字相同才算。真的誤判寫進 `words-allow.json`：`{ word, file, why }`，只對那一個檔有效，沒寫理由不收；90 天沒再命中就列出來請人刪。

**理由**：錯誤訊息是寫給下一個 AI 看的，說清楚哪一格、怎麼改，就不必來回問。

**最小範例**：臨時檢查程式對 9 份好的樣本、35 份故意寫壞的跑過，結果在第 15 節。

**怎麼驗**：每一種錯誤一份壞樣本（1-2 放 `packs/_fake/bad/`），比對「抓到、路徑對、說得出怎麼改」；好樣本 0 個錯；字表放一個真的、一個誤判各一次。

---

## 11. 版本與鎖定；打包（第 33、35 題）

**決定（版本）**

1. **格式版本**是整數，每種格式自己一個（檔裡的 `schema`）。不升版的改法：新增選填格、新增代號、放寬範圍。**要升版的**：改名、刪除、改型別、改意思、改預設、選填變必填、收窄範圍。
2. 升級程式 `engine/schema/migrate/<格式>/<舊>-<新>.js`，一次只升一版，純函式。附一份舊檔與升完的檔當測試。引擎讀到舊檔就在記憶體裡升；`npm run migrate` 才真的改檔。
3. **引擎版本** `engine/VERSION` 三段數字：不相容升第一段（鎖住前第一段是 0，改升第二段）、加能力升第二段、修錯升第三段。只有 00 改，發佈時改。
4. **`LOCKED.json`** 自動產生：每種格式列出每一格的「名稱、型別、必填、預設」，加上 `public.d.ts` 每個公開函式與型別（去掉註解與空白），各算一個雜湊。鎖住以後 `npm run check` 拿現在的和 `LOCKED.json` 比：多了選填的可以；少了、改了的擋，除非合併請求同時附上接口修改編號。
5. **補丁衝突**：同一層的兩筆改到同一格（或一筆改父、一筆改子）就擋；不同層照手冊 3.5 的順序後面蓋前面，列出「誰蓋掉誰」。順序裡多一層：抽到的 `orders[].patch` 排在 `variants` 之後、`byDifficulty` 之前。難度只准動六項參數（同時攻擊那一項帶著 `arriveGapSec`）與 `goal` 裡的數字。
6. 交戰存檔不升級，照 0-5a 第 20 題作廢；戰績、設定、鏈的進度、**整場紀錄**（`ChainRun`，0-5a 第 17 題；含走過每一步的結果）要升級。升級與下面第 7 點的比對都在 `engine/schema/`（`fitRun`），`engine/save/` 只負責存和拿，不看內容。
7. **換版後拿整場紀錄重開這一段**，新內容裡對不上的照這張表：

| 不在了的是 | 怎麼辦 |
|---|---|
| 分隊、變化、指定打法、選擇或選項、已經走過的一步 | 丟掉那一筆，用新版的預設，記一筆備註；照樣從這一段開頭重開 |
| 場次、場景、鏈、現在這一步與它的段、角色 | 重開不了，回到那一場的開頭，提示一句 |

**決定（打包）**

1. **一場要下載的檔**

| 什麼時候 | 檔 | 預設上限 |
|---|---|---|
| 首頁 | 程式的殼、公開清單、共用語言檔 | 1 MB |
| 開打前 | 引擎、玩法零件、座位包；戰役檔、兵器與武器資料、語言檔；場景模擬四個檔；場景 `outline` `far` `mid`；兵器 `far`；共用材質半尺寸 | 合計 8 MB |
| 開打後，背景 | 照手冊 3.15 的下載計畫：原尺寸貼圖、`near`、`close`、場景 `near`、殘骸 | 同一刻 16 MB、整場累計 32 MB |

   開打前的 8 MB 大致是：程式 1.5、資料 0.3、場景 1.5＋1.0、兵器 2.5、材質 1.2【推估】。超過只列出，載入頁寫大約幾秒。
2. **戰役檔打包時不展開**，瀏覽器裡才展開（一種組合約幾毫秒）；附上這一場真的用到的兵器與武器檔，合成一個 `data/<雜湊>.json`。
3. **產物清單**照管線的 `index/<鑰匙>.json`：`{id, key, layers: {far, near, close[], wreck, seat}, tex: {half, full}}`，每個檔寫檔名、大小、面數。所有檔名都帶內容雜湊，抓壞了重抓同一個名字。**每一艘都是完整的檔**：差分只在來源（`variant.json`），產物沒有差分檔，所以同一場有母檔也有變體時，兩份都要抓，下載量照兩份算。
4. **離線程式**：只管自己那一版列出的檔；新版先整批抓好才換，換的時機是下次開頁，不在戰鬥中。快取名稱以 `ironfleet-` 開頭；`preview/` 底下完全不攔。
5. **存檔名稱**：正式版 `ironfleet_`、試玩頁 `ironfleet_pv_`，兩邊不互讀。
6. **`_fake`** 只在打包開關 `preview` 開啟時收進去；正式版收到就擋，`check:publish` 再掃一次。
7. `preview/` 由各線自己打包，不進正式版的清單、首頁、離線快取。

**理由**：檔名帶雜湊，新舊版可以同時放著，快取永遠不會拿到半新半舊。

**最小範例**

```json
{ "format": "campaign", "schema": 1, "fields": {"segments[].endWhen": ["cond|null", "conditional", null]}, "hash": "sha256-…" }
```

**怎麼驗**：改名一格、刪一格、改預設一格，各要擋；加一個選填格要過；一份版本 1 的假檔升到版本 2，和手寫的答案逐字相同；兩筆補丁改同一格要擋並說出是哪兩筆；整場紀錄裡放一個新版沒有的變化，重開後用預設、有備註；拿掉更早走過的一步，靠它帶入的改用 `ifSkipped`；拿掉現在這一段則回到那一場開頭；正式版塞進 `_fake` 要擋；發佈新版時開著的那一頁打完整場不出錯。

---

## 12. 戰場場景的接點與四圈（第 46 題 ★）

**決定**

**一、每一種接點要哪幾格**（`hdg` `up` `snap` 全部都能寫，預設 `0` `0` `"ground"`）

| 開頭 | 位置寫法 | 自己的格與預設 |
|---|---|---|
| `spawn_` | 點 | 空中的 `up` 只當參考，實際高度看戰役檔的 `alt` |
| `beach_` | 點 | **`w`** 寬、`boats` 1；`hdg` 必填，朝岸上 |
| `pier_` | 線 | **`w`**、`deckM` 2 |
| `moor_` | 點 | **`m`** 水深、`tol` 0.5；`snap` 預設水面；`hdg` 必填 |
| `rwy_` | 線（兩端） | **`w`**、`segs` 照長度每 60 公尺一段 |
| `pad_` | 點 | `r` 10 |
| `gun_` | 點 | `arcDeg` 120；`hdg` 必填 |
| `cave_` | 點 | `links` `[]`；`hdg` 必填 |
| `tgt_` | 點 | `prop`（對到擺放表的 `id`）；沒寫就是純位置 |
| `obs_` | 點 | `up` 2 |
| `wall_` | 線 | `segM` 12 |
| `line_` | 線 | — |
| `lane_` | 線 | 每點第三個數是離地高度；沒寫看戰役檔 `altM` |
| `area_` | 圓或多邊形 | 圓要 `r` |
| `depth_` | 點 | **`m`**、`tol` 0.2 |
| `dig_` | 圓或多邊形 | `depthMaxM` 3、`max` 16 |
| `burn_`、`blast_` | 點 | `sizeM` 4、`fx` 照種類（`fire.building`、`blast.he`） |
| `smoke_`（主控定案，**補**） | 點 | `r` 150、`fx` `smoke.column`。遮蔽區的 `at` 指到它，沒寫 `radiusM` 就用它的 `r` |
| `cam_` | 點 | `fov` 50；`snap` 不貼地 |

   粗體必填。`@tide_…` 是潮位名稱，寫在 `terrain.json`，不是接點。

**二、哪些欄位收 `"@接點"`**：手冊 3.16 的表，加 `blast`、`fx`、`area` 動作的 `at`、`grids[].at`、`home`、`onDry.at`、命令的 `at` `via` `route` `area`、條件的 `area`、`networks[].nodes[].target`。收什麼種類看欄位：`area` 收 `area_ line_ beach_ rwy_`；`route` `path` 收 `lane_ rwy_`；`tideM` 只收潮位名；其餘收任何有位置的。種類不對就擋。

**三、什麼時候換成座標**：補丁全部套完以後，`schema/` 用世界接口的查表一次換完，才組成 `BattleSetup`。補丁蓋的是名字，不是座標；存檔記換好的座標與名字。

**四、純海面的段自己帶接點**（**補** `world.anchors`）。開闊海域沒有場景檔，可是「拿下哪一片海」「航母繞哪裡轉」還是要名字。格式和 `anchors.json` 的一筆相同，只准 `terrain: "open-sea"` 的段寫，座標從這一段的原點算。`byArms.historic` 准改它（算位置），中途島的航母繞圈半徑史實無雙 5 公里、穿越 8 公里就靠這個。
   **半徑**：`strike` 的純海面一律預設 40 公里，`bounds.follow` 指著敵艦隊；穿越一趟要退到 4 公里外再繞回來，25 公里的圈會一直喊回頭。要小的那一場自己寫 `radiusKm`。有場景的段 ≤25 公里，有外圈的可以到外圈的邊。

**五、凍結與比對**：`frozen: true` 之後工具拿主線上一版逐條比：名稱、種類、位置、航向、`sets` 要一字不差，只准新增。高度差照手冊的門檻（交戰區 0.25 公尺、其餘 2 公尺、岸線 5 公尺；外圈用 5 公尺【預設】）。超過走改骨架單。

**六、三種看法、四圈**放 `engine/core/limits.json` 的 `view.sceneRings`，欄位與數字都由這一份定：

```json
{ "sceneRings": {
  "looks": {"ground": {"belowM": 100, "stepM": 2, "tris": [50000, 100000, 150000], "draws": [15, 25, 35]},
            "pass":   {"belowM": 3000, "stepM": 8, "tris": [40000, 80000, 120000], "draws": [14, 20, 30]},
            "high":   {"belowM": null, "stepM": 32, "tris": [20000, 30000, 50000], "draws": [8, 12, 16]}},
  "outM": {"near": [200, 300, 450], "mid": 1000, "far": 4000}, "back": 1.15, "autoStart": 2,
  "nearLoad": {"tileM": 600, "aheadSec": 20, "releaseM": 1500} } }
```
   三個數依序是省電、標準、精緻。看法照鏡頭離地高度換，回頭要多 15% 才切回。「自動」檔起步時圈往外推一倍。

**七、近圈載入**：場景切成約 600 公尺一塊；抓的順序＝玩家腳下、前進方向 20 秒內會到的、其餘照距離。離開 1.5 公里以上才准放，記憶體有餘裕就留著。沒抓到用中圈頂，玩法不受影響。

**八、彈坑**：模擬的 `marks` 是真的，畫面照它把近圈的頂點往下壓；中圈以外只貼一塊深色。海堤缺口、塌口同樣讀 `marks`。升級場景不會讓彈坑消失。

**九、跑不動時誰先讓**：照規定 22 的八步，不另排。貼地作戰先收兵器近景、再收場景；海上與空中相反。場景自己的順序：小東西 → 植被少一半 → 近圈退中圈。會擋彈、擋視線的東西永遠畫，因為模擬裡它真的在。

**理由**：場景只給名字，戰役只用名字，兩邊才能同時做；替身第一天就能讓戰役開工。

**最小範例**

<!-- 試：接點檔 -->
```json
{ "schema": 1, "frozen": false,
  "anchors": {
    "beach_red": {"at": [-820, 540], "hdg": 190, "w": 450, "boats": 3},
    "gun_01": {"at": [-640, 415], "hdg": 10, "arcDeg": 100}, "gun_02": {"at": [-600, 400], "hdg": 15},
    "lane_east": {"line": [[6000, 200, 60], [2500, 100, 20], [400, 0, 20]]},
    "smoke_row": {"at": [630, -175], "r": 220, "fx": "smoke.column"}, "area_hill": {"at": [420, -260], "r": 120} },
  "sets": {"guns_spare": ["gun_02"]} }
```

樣本 `midway-1942` 的 `segments.am-strike.world`：

```json
{"terrain": "open-sea", "latLon": [30.5, -178.6], "bounds": {"follow": "carriers"}}
```

**怎麼驗**：每一種接點少一個必填格各擋一次；種類指錯各擋一次；凍結後移動 1 公尺要擋、新增要過；同一場換替身與完成版場景，模擬雜湊相同；沿固定路線飛一次，切圈沒有破洞、不來回跳；把一塊 `near` 擋掉不給下載，照樣打得完。

---

## 13. 能力對照表：必做 56 項、留欄位 31 項

`〔物件〕格` 的物件名稱見附錄 A。「誰用到」是試填的樣本裡真的寫了那一格的；寫「兵器表」「場景」的不在戰役檔裡，等 1-2 之後各線的檔來驗。由程式從手冊4 第 2.2 節抽出 98 項核對：必做 56、留欄位 31、之後 11；前兩種共 87 列，沒有空格。

| 能力 | 是什麼 | 時機 | 哪一格 | 誰用到 |
|---|---|---|---|---|
| CAP-01 | 每個角色各有段落鏈 | 必做 | 〔戰役檔〕`chains` `segments` `result`；〔鏈〕`id` `steps` `part`；〔步驟〕`seg` `roles` `id` `when`；〔段〕`id` `endWhen`；〔角色〕`shareWith` `ifNotChosen` `play` | 範例、不列顛、杜立德等 9 份 |
| CAP-02 | 依武器模式各寫一套 | 必做 | 〔戰役檔〕`status` `arms`；〔兵器〕`historic` `breakthrough`；〔史實兵器〕`units`；〔穿越兵器〕`units`；〔鏈〕`arms`；〔段〕`byArms`；〔兵器補丁〕`historic` `breakthrough`；〔角色〕`unit` | 範例、不列顛、杜立德等 9 份 |
| CAP-03 | 段間帶入狀態與數量 | 必做 | 〔段〕`carry` `ifSkipped` `fresh`；〔數量換算〕`by` `table`；〔帶入〕`from` `group` `fields` `world` `count` `as` `between` 等；〔數什麼〕`group` `ammo` `when` `state`；〔段間進水〕`floodSec` `counterFlood` | 範例、杜立德、中途島等 6 份 |
| CAP-04 | 單位的開場狀態 | 必做 | 〔分隊〕`initial`；〔開場狀態〕`flood` `heelDeg` `trimDeg` `speedFrac` `unstable` `rudder` `power` 等；〔角色〕`initial` | 瓜島二夜、中途島、珍珠港、範例 |
| CAP-05 | 條件清單與組合 | 必做 | 〔戰役檔〕`badges`；〔鏈〕`goal`；〔段〕`sets`；〔角色〕`goal` `bar`；〔目標四格〕`common` `historic` `breakthrough`；〔目標〕`win` `lose` `stars` `partial`；〔指定打法〕`when`；〔任務條〕`text` `show` `ticks`；〔徽章〕`when`；〔兵器表〕`tons`；〔玩法零件〕`conditions`；〔組合條件〕`id` `params` `as` | 不列顛、杜立德、瓜島二夜等 9 份 |
| CAP-06 | 玩家單位沒了不等於輸 | 必做 | 〔角色〕`onPlayerLost` `onDry`；〔玩家沒了〕`do` `when` `lives` `from` `until` `needs`；〔打完了〕`when` `do` `retry` `beyond`；〔離開多遠〕`group` `m`；〔玩法零件〕`onPlayerLost` | 範例、不列顛、杜立德等 9 份 |
| CAP-07 | 一題選擇 | 必做 | 〔戰役檔〕`choices`；〔步驟〕`choices`；〔選擇〕`id` `title` `seconds` `default` `options`；〔選項〕`id` `text` `cost` `showIf` `effect`；〔航程〕`options` | 範例、不列顛、杜立德等 8 份 |
| CAP-08 | 航程結算 | 必做 | 〔戰役檔〕`transits`；〔步驟〕`transit`；〔航程〕`id` `distanceKm` `altM` `speed` `wind` `hdg` `holdSec` 等；〔引擎〕`failPerHour`；〔膽量〕`stragglePerHour` | 杜立德、鎖住場 |
| CAP-09 | 年份規則包與變化補丁 | 必做 | 〔戰役檔〕`rules` `variants`；〔指定打法〕`patch`；〔變化〕`id` `by` `set` `weight` `text` `patch`；〔規則包〕`id` `use` `notYet`；〔選變體〕`unit` `weapon` `variant`；〔兵器表〕`variants`；〔武器〕`variants` | 範例、不列顛、杜立德等 9 份 |
| CAP-10 | 戰場時間表 | 必做 | 〔段〕`events`；〔分隊〕`enter`；〔事件〕`id` `when` `do` | 範例、不列顛、杜立德等 9 份 |
| CAP-11 | 來襲走廊與到達時刻 | 必做 | 〔段〕`lanes`；〔走廊〕`id` `path` `altM` `waves`；〔波〕`group` `arriveAt` `spacingM` | 不列顛、珍珠港 |
| CAP-12 | 假想與改動的標示 | 必做 | 〔戰役檔〕`fictional` `scaleNote` `substitutes` `gameAdded`；〔鏈〕`fictional`；〔遊戲改了什麼〕`kind` `text`；〔代用〕`unit` `use` `text`；〔遊戲加的〕`id` `arms` `rampageArms` `show`；〔包〕`units`；〔兵器表〕`sources` `assumed`；〔出處〕`field` `url`；〔武器〕`sources` `assumed` | 範例、不列顛、杜立德等 9 份 |
| CAP-13 | 事件帶原因與歸屬 | 必做 | 事件欄位 `by` `cause` `credit`（0-5a 第 21 題）；條件的 `by`、`how`；`carry` 的 `cause` | 範例、不列顛、杜立德等 9 份 |
| CAP-14 | 難度、輔助、挑戰分開 | 必做 | 〔戰役檔〕`byDifficulty` `challenges`；〔挑戰卡〕`id` `rampage` `scoreMul` `patch`；〔難度〕`easy` `normal` `hard`；〔一種難度〕`ai` `bySegment` `patch`；〔電腦六項〕`reactSec` `aimErr` `fireGap` `attackers` `arriveGapSec` `intelErr` `decoy`；〔干擾彈〕`vsPlayer` `byEnemy`；〔兵器表〕`ai`；〔電腦駕駛〕`push`；座位檔 `assists`；戰績鍵 | 不列顛、杜立德、瓜島二夜等 9 份 |
| CAP-95 | 無雙開關：敵軍倍增、分批補進、彈藥無限 | 必做 | 〔戰役檔〕`rampage`；〔預選〕`rampage`；〔整場無雙〕`ammo` `choices` `refillSec` `exempt` `combo` `comboSec` `respawn` 等；〔鏈〕`rampageArms`；〔段〕`rampage`；〔目標四格〕`rampage`；〔段的無雙〕`scale` `attackersScale` `mainTough` `patch` `x3TimeScale` `timeCapSec` `failAfterSec` 等；〔倍增〕`group` `id` `base` `batch` `liveMax` `nextAt` `maxWaitSec` 等；〔依序是誰〕`unit` `name`；〔加強〕`group` `hpScale`；〔段的史實無雙〕`historic`；〔史實無雙差別〕`playerBoost` `patch` `scale` `attackersScale` `timeScale` `x3TimeScale`；〔玩家加強〕`damage` `blast` `shellSpeed` `reload` `salvo` `aimAssist` `byWeapon` 等 | 範例、不列顛、杜立德等 9 份 |
| CAP-16 | 佈景物 | 必做 | 〔分隊〕`presence` | 範例、不列顛、杜立德等 6 份 |
| CAP-17 | 背景單位 | 留欄位 | 〔分隊〕`presence` `promote` `attrition`；〔換成真的〕`withinM` `max` | 範例、不列顛、杜立德等 6 份 |
| CAP-18 | 隊伍單位 | 留欄位 | 〔兵器表〕`squad`；〔隊伍〕`members` `spacingM` `pinnedAt` | 兵器表 |
| CAP-19 | 分類名額 | 必做 | 〔分隊〕`count`；〔兵器表〕`class`；上限檔 `Limits.slots` | 範例、不列顛、杜立德等 9 份 |
| CAP-20 | 隊形 | 必做 | 〔段〕`groups`；〔分隊〕`formation`；〔隊形〕`type` `spacingM` `stragglers` `cols` `around` | 範例、不列顛、杜立德等 9 份 |
| CAP-21 | 編隊跟長機投彈 | 必做 | 〔膽量〕`leaderLost`；命令 `releaseWith` | 範例、中途島 |
| CAP-23 | 協同攻擊 | 留欄位 | 命令 `with` `side` `arriveAt` | 範例、不列顛、珍珠港、塔拉瓦 |
| CAP-24 | 目標指派與威脅排序 | 必做 | 〔分隊〕`order`；〔波〕`targets` `ifTargetGone`；命令 `target` `ifTargetGone` | 範例、不列顛、杜立德等 9 份 |
| CAP-25 | 電腦會怕 | 必做 | 〔兵器表〕`nerve`；〔膽量〕`jettisonAt` `withdrawAt` `dodgeTorpedo` | 兵器表 |
| CAP-26 | 開火紀律、隱蔽、假目標 | 留欄位 | 〔分隊〕`discipline` `concealed` `decoy`；〔開火紀律〕`holdUntilM` `holdUntilCount` | 塔拉瓦、瓜島二夜 |
| CAP-27 | 觀測點與間接火力 | 留欄位 | 〔彈種〕`guidance`；命令 `spotter` `spreadNoSpotter` | 中途島 |
| CAP-28 | 步兵配合與要支援 | 留欄位 | 〔角色〕`support`；〔支援〕`id` `kind` `uses` `delaySec` `cooldownSec` | 塔拉瓦 |
| CAP-29 | 船隊被打後的反應 | 必做 | 命令 `convoy` 的 `zigzag` `scatterWhen` | 格式有位置，沒有樣本用到 |
| CAP-30 | 光也是感測的輸入 | 必做 | 〔環境〕`moon`；〔兵器表〕`emits`；〔可被發現〕`light`；〔發光〕`id` `kind` `radiusM` `power` `zone` `on`；〔感測〕`nightFactor`；時間表動作 `light` | 範例、瓜島二夜、中途島、鎖住場 |
| CAP-31 | 敵我確認與誤擊 | 必做 | 〔戰役檔〕`relations` `friendlyFire` `intel`；〔情報設定〕`friendlyId`；〔分隊〕`side` | 範例、不列顛、杜立德等 9 份 |
| CAP-32 | 警戒狀態 | 必做 | 〔分隊〕`alert` | 範例、杜立德、珍珠港 |
| CAP-33 | 太陽方向 | 必做 | 〔世界〕`latLon`；〔兵器表〕`sensors`；〔感測〕`sunCone` `sunFactor`；〔地形檔〕`latLon` | 範例、杜立德、中途島等 5 份 |
| CAP-34 | 管制與瞭望報告 | 必做 | 時間表動作 `report`（`from` `about`）；語言檔 `report.*` | 不列顛、杜立德、瓜島二夜等 8 份 |
| CAP-35 | 雷達 | 必做 | 〔兵器表〕`sensors`；〔感測〕`kind` `mode` `blind` `updateSec` `errM` `errDeg` `minAltM` 等 | 兵器表 |
| CAP-36 | 可被發現的程度 | 必做 | 〔兵器表〕`signature` `sensors`；〔可被發現〕`eye` `radar` `sound` `heat` `states`；〔感測〕`kind` `rangeM` `arc`；〔飛彈引信〕`signature` | 兵器表 |
| CAP-37 | 隨高度變化的風 | 必做 | 〔環境〕`wind` | 範例、不列顛、杜立德等 7 份 |
| CAP-38 | 雲層與會動的遮蔽區 | 必做 | 〔段〕`env` `areas`；〔環境〕`visibilityKm` `cloud`；〔雲〕`cover` `baseM` `topM` `holes`；〔遮蔽區〕`id` `kind` `at` `radiusM` `topM` `drift` `lifeSec` 等；〔武器〕`smokeColor` | 範例、不列顛、杜立德等 9 份 |
| CAP-39 | 一場之內天色會變 | 留欄位 | 〔環境〕`time` `clock` | 範例、不列顛、杜立德等 9 份 |
| CAP-40 | 潮位與涉水深度 | 必做 | 〔世界〕`tideM`；〔兵器表〕`draft` `fordM`；〔地形檔〕`tides` | 範例、塔拉瓦 |
| CAP-41 | 水陸轉換 | 留欄位 | 〔兵器表〕`move`；〔動法〕`kind` `when` `params` | 兵器表 |
| CAP-42 | 地面種類對載具的影響 | 必做 | 〔兵器表〕`traction`；〔抓地〕`type` `climbM` `gradeDeg`；〔地形檔〕`groundM` `ground`；〔地面種類〕`id` `speed` `sinkRate` `bog` `throwTrack`；〔兩種輪子〕`tracked` `wheeled`；〔陷住〕`afterSec` `freeSec` | 場景 |
| CAP-43 | 會被打改的地面 | 留欄位 | 〔世界〕`marksMax`；〔接點〕`segM` `depthMaxM` `max`；〔帶入〕`world` `max`；〔條件〕`breach` | 塔拉瓦、杜立德 |
| CAP-44 | 覆蓋格 | 留欄位 | 〔世界〕`grids`；〔覆蓋格〕`id` `at` `sizeM` `cellM` `states` `updateSec` `fuelFrom`；〔條件〕`coverage` `hit-rate` | 格式有位置，沒有樣本用到 |
| CAP-45 | 地面區域標籤 | 留欄位 | 〔接點〕`prop`；〔地形檔〕`zones`；〔建物〕`tag`；〔標籤區〕`id` `poly` `tag` | 場景 |
| CAP-46 | 建物高度與細長障礙 | 留欄位 | 〔地形檔〕`props`；〔建物〕`id` `part` `at` `heightM` `collide` | 場景 |
| CAP-47 | 坐底與擱淺 | 必做 | `terrain.json` 的高度與潮位（水深）；`draft`；狀態種類在 0-5a 第 9、17 題 | 場景 |
| CAP-96 | 戰場場景與接點 | 必做 | 〔段〕`world`；〔世界〕`terrain` `origin` `anchors`；〔接點〕`at` `line` `poly` `r` `hdg` `up` `snap` 等；〔分隊〕`at`；〔開始〕`at`；〔倍增〕`spots`；〔地形檔〕`id` `radiusM` `height` `outer`；〔外圈〕`radiusM` `height` `cover`；〔高度塊〕`id` `stepM` `nx` `ny` `scaleM` `baseM`；〔接點檔〕`schema` `frozen` `anchors` `sets` | 範例、不列顛、杜立德等 9 份 |
| CAP-50 | 部位與目標三態 | 必做 | 〔接點〕`segs`；〔開場狀態〕`zones`；〔幾個開場就壞〕`destroyed` `suppressed`；〔砲座〕`zone`；〔武器〕`damage`；〔傷害〕`kind` `power` `radiusM` `holeM2`；〔船體〕`id` `zones`；〔分區〕`zone` `hp` `effects` `recoverSec` `parent`；〔砲座位置〕`zone`；〔建物〕`hp` | 中途島、珍珠港 |
| CAP-51 | 停火線與移動彈幕 | 留欄位 | 〔段〕`ceaseFire`；〔停火線〕`group` `table`；〔條件〕`cease-fire`；命令 `attack-area` 的 `creep` | 塔拉瓦 |
| CAP-52 | 功能壓制、停電、舵卡死 | 留欄位 | 〔開場狀態〕`power`；〔感測〕`power`；〔分區〕`suppress` `needsPower`；時間表動作 `power`；條件 `disabled` | 瓜島二夜、中途島 |
| CAP-53 | 狀態型弱點與誘爆鏈 | 必做 | 〔開場狀態〕`hangar` `parked`；〔兵器表〕`hangar`；〔分區〕`fuel` `whenState`；〔狀態弱點〕`if` `fuel` `chain` `delaySec` | 中途島 |
| CAP-54 | 沉沒參數依模式切換 | 必做 | 〔戰役檔〕`sinkTuning`；〔沉沒參數〕`historic` `breakthrough` `rampage`；〔沉沒十二格〕`clockScale` `counterFloodMaxM3` `innerBreach` `burnPumpSec`；〔沉沒檔〕`id` `from` `lengthM` `z0` `z1` `beamWlM` `draftM` 等；〔剖面〕`z`；〔艙〕`id` `side` `volM3` `perm` `xM` `capT` `to`；〔重量〕`z0` `tons`；〔集中重量〕`z` `tons`；〔砲塔重量〕`tons`；〔甲板高度圖〕`cellM` `y` | 兵器表 |
| CAP-55 | 彈藥庫引爆條件由戰役設定 | 必做 | 〔沉沒十二格〕`magazine`；〔引爆〕`direct` `igniteBy` `directHits` `fuseSec` `fire` `burnSec` `capsize` 等；〔砲座位置〕`magazine`；〔沉沒檔〕`magazines` `magazine`；〔彈藥庫〕`id` `turret` `tons` `kind` | 兵器表 |
| CAP-56 | 沉法分類與結局狀態 | 必做 | 〔目標〕`orders`；〔指定打法〕`id` `kind` `target` `class` `inTurn`；〔武器〕`nearMiss`；〔近失〕`withinM` `torpedoFrac`；〔船體〕`aimCells` `aimScatterM`；〔落點表〕`bow` `mid` `stern`；〔沉沒檔〕`classify` | 範例、不列顛、杜立德等 9 份 |
| CAP-57 | 近身、一趟、穿串的共用定義 | 必做 | 〔角色〕`passRule`；〔近身規則〕`inM` `outM` `passes` `hits` `from` `mainHitsBeforeSinking` `afterSinkSec` 等；〔玩法零件〕`passRule` `chainRule`；〔穿串規則〕`inM` `outM` | 範例、瓜島二夜、薩馬島 |
| CAP-58 | 投放條件由資料決定 | 必做 | 〔武器〕`release` `signatureDive`；〔投放條件〕`minM` `maxM` `maxSpeed` `dive` `minDepthM` `minRangeM` `maxRangeM` 等；〔標準俯衝〕`minDeg` `maxM` `minM` `missMaxM`；〔船體〕`stations` | 兵器表 |
| CAP-59 | 同一枚魚雷到處用 | 必做 | 〔砲座〕`tubes`；〔武器〕`class` `depth` `armM` | 兵器表 |
| CAP-60 | 魚雷可靠度 | 留欄位 | 〔武器〕`reliability`；〔可靠度〕`depthErrorM` `premature` `dudByAngle` `jam` | 兵器表 |
| CAP-61 | 線導、主動聲納、導引通道 | 留欄位 | 〔兵器表〕`sensors` `guideChannels`；〔武器〕`lock` `guidance` `flight` `steer` `multi`；〔多發分配〕`count` `spread`；〔鎖定〕`kinds` `minM` `maxM` `coneDeg` `timeSec` `keepDeg` `needSight` 等；〔導引〕`type` `fovDeg` `n` `maxG` `maskSec` `relock` `decoyClass` 等；〔飛行〕`thrust` `burnSec` `maxSpeed` `dragK` `lifeSec` `minSpeed` `dropSec` 等；〔末段爬高〕`altM` `atM`；〔飛彈引信〕`hp` | 兵器表 |
| CAP-62 | 齊射與跨射修正 | 留欄位 | 〔兵器表〕`fireControl`；〔射控〕`eye` `radar` `targets`；〔武器〕`dye` `salvo` `dispersion` `spotting`；〔齊射〕`guns` `intervalSec`；〔散布〕`rangeFrac` `deflFrac`；〔條件〕`straddle` | 兵器表 |
| CAP-63 | 彈種與穿甲結果 | 留欄位 | 〔武器〕`ammo`；〔彈種〕`id` `kind` `pen` `armMinMm` `damage`；〔分區〕`armorMm`；〔各面裝甲〕`front` `side` `rear` `top` | 兵器表 |
| CAP-65 | 防空對所有敵方選目標 | 必做 | 〔兵器表〕`mounts`；〔武器〕`floorM` `lowAlt`；〔低空變弱〕`belowM` `factor`；〔船體〕`joints` `muzzles` `mounts`；〔砲座位置〕`id` `part` | 兵器表 |
| CAP-66 | 自動砲手 | 必做 | 〔兵器表〕`mounts`；〔砲座〕`part` `weapon` `crew` `arc` `bundle` | 兵器表 |
| CAP-67 | 砲群式高射砲 | 留欄位 | 〔兵器表〕`battery`；〔砲群〕`guns` `salvoSec` `spreadM` `ceilingM` | 兵器表 |
| CAP-68 | 撞擊也是武器 | 留欄位 | 〔傷害〕`kind`；命令 `ram` | 格式有位置，沒有樣本用到 |
| CAP-69 | 火勢與搶修 | 留欄位 | 〔開場狀態〕`fires`；〔起火〕`size`；〔傷害〕`igniteP`；〔分區〕`fire` `repairSec` | 瓜島二夜、中途島、珍珠港 |
| CAP-70 | 大爆炸與遲到的震波 | 留欄位 | 〔分區〕`effects`；時間表動作 `blast`（位置、炸藥量、遲到秒數） | 範例、杜立德、中途島、塔拉瓦 |
| CAP-71 | 節點網路 | 留欄位 | 〔世界〕`networks`；〔接點〕`links`；〔節點網路〕`id` `nodes` `links` `reviveSec`；〔節點〕`id` `target` `hub`；〔條件〕`seal` | 場景 |
| CAP-72 | 飛機斷裂塊數 | 必做 | 〔兵器表〕`breakParts`；〔船體〕`cuts`；〔切面〕`axis` `at` | 兵器表 |
| CAP-73 | 貨物決定沉法與海面油火 | 必做 | 〔兵器表〕`cargo`；〔沉沒檔〕`tanks`；〔油槽〕`id` `tons` `kind`；條件的 `cargo`；`tons` | 兵器表 |
| CAP-94 | 一次投幾顆、隔多久 | 留欄位 | 〔史實兵器〕`loadouts`；〔穿越兵器〕`recommend`；〔分隊〕`loadout`；〔指定打法〕`loadout`；〔兵器表〕`loadouts`；〔掛載〕`stores` `plus` `patterns`；〔掛一樣〕`station` `store` `count`；〔投法〕`id` `count` `intervalSec` `stations`；〔掛點〕`kinds` `maxKg` | 範例、杜立德、中途島等 5 份 |
| CAP-74 | 動作、格子、版面分開 | 必做 | 〔角色〕`seat` `preset`；〔兵器表〕`seats` `equips`；〔座位樣式〕`seat` `preset` `sight` `eye` `takeover`；〔船體〕`eyes`；〔玩法零件〕`seats` | 範例、不列顛、杜立德等 9 份 |
| CAP-75 | 座位的自動分工 | 留欄位 | 座位檔預設的 `auto`（0-5c 第 37 題）；戰役檔用 `shareWith` | 範例、瓜島二夜、中途島、薩馬島 |
| CAP-76 | 同座位的第二個畫面 | 留欄位 | 座位檔 `views`（0-5c 第 37 題）；兵器表 `seats[].eye` | 座位檔 |
| CAP-78 | 防空座位 | 留欄位 | 〔砲座〕`heat` `clip`；〔發熱〕`perShot` `coolPerSec` `stopAt`；〔彈夾〕`rounds` `reloadSec` | 兵器表 |
| CAP-79 | 俯衝轟炸的機體 | 留欄位 | 〔兵器表〕`dive`；〔俯衝機體〕`maxAngleDeg` `brakeSpeed` `pullupG` `fogRate` | 兵器表 |
| CAP-80 | 螺旋槳機體特性 | 必做 | 〔兵器表〕`prop`；〔螺旋槳機〕`stall` `ceilingM` `negGCut` | 兵器表 |
| CAP-81 | 多具引擎與可拋掛載 | 留欄位 | 〔兵器表〕`engines`；〔引擎〕`id` `power` `failPerHour` `zone`；〔掛一樣〕`drop` | 兵器表 |
| CAP-82 | 滑跑起飛與降落 | 留欄位 | 〔角色〕`start` `finish`；〔開始〕`from` `on` | 範例、不列顛、杜立德等 9 份 |
| CAP-83 | 油量與回家距離 | 必做 | 〔開場狀態〕`fuel`；〔角色〕`fuelRule` `home`；〔兵器表〕`fuel`；〔油〕`kg` `burn` `aiLeaveAt` | 範例、杜立德、中途島、鎖住場 |
| CAP-85 | 搭載、跳板、先後順序 | 必做 | 〔倍增〕`launchFrom`；〔兵器表〕`carries`；〔搭載〕`what` `count` `order` `parallel` `intervalSec` `prepSec` `clearSec` 等；〔船體〕`layout` | 中途島 |
| CAP-86 | 任意數量的目標與護航 | 必做 | `groups[]` 不限數量；`passRule`、條件、命令的 `group` 都收清單 | 全部 |
| CAP-87 | 反潛能力寫成資料 | 必做 | 〔兵器表〕`asw`；〔反潛〕`listenM` `pingM` `blindDeg` `pattern` `total` `depths` `loseM` 等 | 兵器表 |
| CAP-89 | 模型按層分檔下載 | 必做 | 〔兵器表〕`model`；產物清單 `layers`、下載計畫（第 11 節） | 兵器表 |
| CAP-97 | 共用的爆炸與特效 | 必做 | 〔接點〕`sizeM` `fx`；〔兵器表〕`fx`；〔單位效果〕`engine` `wake` `crash` `breakup`；〔武器〕`chargeKg` `massKg` `calMm` `fx`；〔武器效果〕`launch` `trail` `burst` `dud`；〔彈種〕`chargeKg` `fx`；〔船體〕`points` `chunks`；〔分區〕`kind` `mat` `fx`；〔分區效果〕`suppressed` `destroyed` `chain` `chunks`；〔演哪個〕`id` `at` `chargeKg` `delaySec` `sec`；〔點〕`at` `dir` `sizeM` `zone`；〔分塊〕`zone` `nodes`；〔地面種類〕`mat`；〔建物〕`mat`；時間表動作 `fx`；`packs/common/fx/` 的效果編號 | 中途島 |
| CAP-98 | 自動調整畫質、放寬預算與名額、記憶體保護 | 必做 | 〔段〕`budget`；〔放寬〕`item` `to` `when` `minFps` `why` | 不列顛、杜立德、瓜島二夜等 7 份 |
| CAP-93 | 兩邊都能當玩家 | 留欄位 | 〔戰役檔〕`sides`；〔陣營〕`playable`；〔鏈〕`side`；〔角色〕`side` | 範例、不列顛、杜立德等 9 份 |

「之後」11 項（CAP-15、22、48、49、64、77、84、88、90、91、92）手冊寫明不動格式，核對過：其中 CAP-22 用 `convoy` 的參數、CAP-64 用 `fuze`、CAP-84 用 `keep-in-box`，也都有位置。

---

## 14. 回答 0-6 的 11 條

| # | 要什麼 | 決定 | 寫在哪 |
|---|---|---|---|
| F1 | `orders` 每一筆的欄位 | **收** | 第 5 節之九，12 格 |
| F2 | 某類砲座剩不到幾成 | **收，改寫**：不另立條件，`disabled` 加 `"what": "aa"` 與 `leftAtMost` | 第 5 節之七 |
| F3 | 彈打光退到離某分隊 N 公尺外補一次 | **收**：`resupply` 多一種地點 `beyond: {group, m}`；次數 `times` 本來就有；飛機不看速度；`when` 寫 `{"not": {"doomed": …}}` | 下面的範例 |
| F3b | 中彈後幾秒沒有新命中、還沒致命 | **收**：`t` 可以寫 `{"sec": 30, "after": "last-hit"}`，只看水下的寫 `last-hit-underwater`，和 `not doomed` 組合 | 第 5 節之七 |
| F4 | 火從哪一艘燒到哪一艘 | **收，時機「之後」**：條件 `fire-spread`，跟海面油火（4-3b）一起做；現在先用「一趟打中兩艘」：`{"hit": {…, "samePass": true, "distinct": true, "atLeast": 2}}` | 第 5 節之七 |
| F5 | 無雙近身加分、分數權重放哪 | **收**：共用的在 `packs/common/rules/score.json`；`mode.json` 的 `score` 只寫不同的；次要戰果用 `badges[].score` | 附錄 A〔分數〕〔徽章〕 |
| F6 | 掛載頁「這一題要幾發」的算式 | **收**：`orders[].need` | 第 5 節之九 |
| F7 | 推薦掛載、標準與加量幾發寫哪 | **收**：都在兵器表 `loadouts`；戰役檔只用 `arms.<兵器>.recommend` 點名一到三組 | 第 4 節之四 |
| F8 | 變化的第一次固定用哪個 | **收**：`variants[].first`、`orders[].first`。由外殼照戰績裡的次數挑，挑到的寫進整場紀錄的 `variants`、`pickedOrder`，重播不看戰績 | 附錄 A〔變化〕 |
| F9 | 出擊前選目標，同時換主目標、勝利條件、指定打法 | **不用改**：鏈的第一步放 `choices`，`effect` 可以改目標段的 `goal`（連 `orders`）。無雙不選目標卡的，另寫一條 `"arms": []` 的鏈。**選了哪張記在整場紀錄**，是走過的一步（`{"kind": "choice", "choice": "target-card", "picked": "tankers"}`），段間的選擇也是；都是開打前的事，不記成紀錄裡的 `choice` | 下面的範例 |
| F10 | 時間到只改天氣與省時間分數 | **收**：`env` 動作加 `overSec`；分數曲線 `goal.<格>.timeScore: [[秒, 分], …]`，不寫就用共用的 | 第 5 節之八 |

**F3 的寫法**：照順序看，第一個成立的那一筆生效；補過一次以後第一筆不再成立，就換武器。

<!-- 試：打完了清單 -->
```json
[ {"when": {"not": {"doomed": {"group": "bb1", "atLeast": 1}}}, "do": "resupply",
   "beyond": {"group": "bb1", "m": 5000}, "sec": 5, "times": 1, "text": "dry.one-more"},
  {"do": "other-weapon", "weapon": "common.gun-20", "text": "dry.guns", "retry": true} ]
```

- 「打光」＝玩家重武器全空：扣掉機砲機槍、空對空、干擾彈以外的有限武器都用完，而且沒有還在飛的。
- 「離開」量的是離那一隊最近的那一個單位；待滿 `sec` 秒、沒被打就補滿原來那份掛載。
- 補給不算換機，也不算重來；`restarts` 不加。要不要影響星星由 `goal` 決定；分數上，補過就不給「標準」的加成。

**F9 的寫法**

<!-- 試：選擇 -->
```json
{ "id": "target-card", "title": "choice.target.title", "seconds": null, "default": "carrier",
  "options": [
    {"id": "carrier", "text": "choice.target.carrier"},
    {"id": "tankers", "text": "choice.target.tankers", "cost": "choice.target.tankers-cost",
     "effect": [{"set": "segments.dusk.roles.pilot.goal.breakthrough", "to": {
       "win": {"sink": {"group": "tankers", "by": "player", "atLeast": 2}},
       "stars": [{"win": true}, {"hit": {"group": "tankers", "by": "player", "atLeast": 2, "samePass": true, "distinct": true}}, {"not": {"player-lost": true}}]}}]} ] }
```

---

## 15. 試填結果

臨時檢查程式放在 repo 以外；9 份檔在 `docs/plans/08-samples/`，1-2 可以直接拿去當測試。

| 檔 | 哪一場 | 展開幾種 | 錯 | 提醒 |
|---|---|---|---|---|
| `alpha-1944` | 範例 | 13 | 0 | 0 |
| `britain-1940` | 不列顛 | 6 | 0 | 0 |
| `doolittle-1942` | 杜立德 | 16 | 0 | 0 |
| `guadalcanal-night2-1942` | 瓜島二夜 | 6 | 0 | 0 |
| `midway-1942` | 中途島 | 18 | 0 | 6（`pinned`、`dodged`） |
| `pearl-harbor-1941` | 珍珠港 | 9 | 0 | 5（名額） |
| `samar-1944` | 薩馬島 | 6 | 0 | 0 |
| `special-1945-b` | 鎖住場 | 20 | 0 | 5（`procedure`、`keep-in-box`） |
| `tarawa-1943` | 塔拉瓦 | 18 | 0 | 2（`cease-fire`、`breach`） |

合計展開 112 種，**錯 0**。提醒都是用到標「之後」的條件，或照最壞情況算的名額。

- `midway-1942`：航母的補給、三條鏈、上下午兩段、潛艦三段、戰艦夜戰。
- `pearl-harbor-1941`：兩種兵器不同時刻；四波走廊；選擇決定走哪一段。
- `tarawa-1943`：兩段登陸，帶火點狀態，中間重選角色；只玩後段。
- `samar-1944`：玩家沉了不等於輸；同一艘兩個角色；背景單位。
- `doolittle-1942`：航程結算；可以再進場一次；另一個角色是護航。
- `special-1945-b`：鎖住場，最多三次進場、第二目標、選降落地；只用代號，日期是佔位的假值，場景與目標名稱都不寫。
- `guadalcanal-night2-1942`：同一艘船兩個角色、友艦開場停電、夜戰。
- `britain-1940`：歐洲包、三個陣營、英制顯示、替身。
- `alpha-1944`：手冊4 第 3.2–3.4 節的範例拼起來。範例裡只列代號的地方補了內容（含一題「拔牙」：先打停主砲塔與機砲、再擊沉），**已經寫出來的格子一個字沒改**。

**故意寫壞的 35 份**：33 份擋下、2 份照規定只列出（走不完、沒有人判的路線都擋；規則的參考程式在 `docs/plans/07-chain/`）。其中 2 份第一次跑時漏掉，補了規則才擋下。0-5d 另外手填一份假戰役（三方、兩個角色、選擇加航程）來試，找出檢查程式 4 個問題，其中 `beyond` 被誤擋是真的錯，都修好了，那一份現在 0 個錯：

| 寫壞什麼 | 結果 |
|---|---|
| 欄位打錯字、缺必填、條件名稱不存在、少一顆星、代號重複 | 擋 |
| 穿越或無雙的星星點名彈種；穿越限制掛載 | 擋（規定 31） |
| 史實無雙改敵軍；無雙走得到卻沒寫 `rampage`；`liveMax` 小於 `batch` | 擋 |
| 補丁路徑走不到；`goto` 不在鏈上；預設選項寫了 `showIf` | 擋 |
| 敏感場開連殺；一般場寫 `exempt` | 擋（`exempt` 第一次漏了，補上） |
| 中間段沒有 `endWhen`；邊界折返比提醒還近；丙類沒寫最低貢獻；接點名字不合規矩 | 擋（接點名第一次只有提醒，改成擋） |
| `endWhen` 沒有時間保底；保底的 `t` 從某件事起算；座位預設沒有那個座位檔；航程算風卻沒寫航向 | 擋（0-5d 之後加的 4 份） |
| 步驟代號和別的段同名；帶入指到這條鏈後面才走的段 | 擋（第 2 輪審核之後加的） |
| 補給沒寫在哪裡補；純海面用了沒宣告的接點 | 擋 |
| 兵器表的滾轉率填成弧度（`rollRate` 1.4） | 擋，並說換成度是多少（第 1 輪審核之後加的） |
| 命令打自己人或盟友 | 列提醒，不擋 |
| 超過名額沒寫理由 | 照規定 22 只列出 |

---

## 16. 格式增補清單（給 0-5d 一次看完）

0-5d 全部收，其中第 1、9、11、15、20、22 條改過再收，下表是改過的樣子。都是選填，除了標 ◎ 的條件式必填。退回的方法都是刪掉那一格。

| # | 加什麼 | 為什麼非加不可 | 退回 |
|---|---|---|---|
| 1 | ◎ `segments[].endWhen`，一定含時間保底；收場值 `"done"` | 整條鏈一套星時，中間段沒有收場的寫法 | 每段補一份假的 `goal` |
| 2 | `segments[].sets` | 「四艘航母」「所有目標」到處要重列 | 每處寫清單 |
| 3 | `world.anchors`（純海面） | 海上也要有名字的區域；兩種兵器繞圈半徑不同 | 寫死座標、另開一段 |
| 4 | 接點 `smoke_`；場景 `outer` | 場景查證發現的；主控定案 | — |
| 5 | `roles.<角色>.initial`、`start.on`、`start.depth` | 玩家開場帶傷、少油；從哪一艘的甲板起飛；潛艦幾公尺 | 用補丁與事件 |
| 6 | 角色五格可以分兵器寫；**`preset` 也可以**（換成 0-5c 的代號以後才看出來要） | 同一段兩種兵器，只差任務條、沒彈怎麼辦、坐哪一種座位 | 拆成兩個角色 |
| 7 | `variants` 的 `by` `set` `weight` `text` `first` | 抽一個、選一個、第一次固定 | 全部各抽各的 |
| 8 | `choices` 的 `seconds: null`、`cost` | 出擊前不倒數；代價那一句 | 寫進同一句 |
| 9 | `events[].do` 可以是清單；`env` 的 `overSec`；`end` 的 `ask`（先發 `end-ask`） | 同一刻好幾件事；天氣慢慢變；讓玩家自己按看結算 | 拆成好幾個事件 |
| 10 | `orders[]` 的 12 格 | 手冊只有名字 | 必要 |
| 11 | 條件 `inflight`、`fire-spread`；`disabled` 的 `aa` `leftAtMost`；`t` 的 `after`，`after` 多收 `last-hit-underwater`；`reach` 的 `atLeast`；`procedure` 的 `visual-frac` | 第 5 節之七 | 各有退路，見第 14 節 |
| 12 | `onDry` 的 `beyond`、`retry` | 補給一次；換武器時同時給重來鍵 | 寫兩個固定補給點 |
| 13 | `carry[].count` 的 `ammo`、`when` | 剩彈幾成、某件事有沒有做到，換算成下一段的數量 | 只數分隊 |
| 14 | `chains[].part` | 只玩後段的鏈，成績不和整條混 | 成績鍵另取名 |
| 15 | `badges`、`goal.<格>.timeScore`、`mode.json` 的 `score`；挑戰卡預設 +15%、最多三張 | 次要戰果與分數 | 只算星星 |
| 16 | `groups[]` 的 `name` `livery` `loadout`；隊形 `cols` `around` | 艦名、電腦帶什麼、環形護衛圍著誰 | 每艘一個兵器代號 |
| 17 | `transits[].holdSec`、◎ `hdg`（算風時必填）；`support[].cooldownSec` | 原地等待耗油；沒有航向算不出順風逆風；無雙只剩冷卻 | — |
| 18 | `arms.<兵器>.recommend` | 先列哪幾組，不是限制 | 只看兵器表 |
| 19 | 無雙走得到的段，`byArms.breakthrough` 也只准改環境與位置 | 不然兩種兵器的敵人不同 | 只限制史實 |
| 20 | 武器獨立檔；`lock` `guidance` `flight` `fuzeSpec`；`loadouts` 的完整寫法；砲座 `rounds` `tubes` `reloadSec` `bundle`；武器 `multi` `floorM` `lowAlt` | 0-5a 第 12 題；史實有限的彈 | — |
| 21 | 分區 `kind`；裝甲分面；`sink.json` 三格；`initial.unstable` | 0-5a、0-5c 要的 | — |
| 22 | `mode.json` 的 `chainRule` 與組合條件（取代 `rules.js` 自己登記條件）；`passRule.afterSinkSec` | 一趟打飛機的距離和打船不同；沉了以後補得到近身那顆星 | 用預設；設 0 |

第 1 輪審核之後再加兩格，也是選填：

| # | 加什麼 | 為什麼非加不可 | 退回 |
|---|---|---|---|
| 23 | 兵器表 `ai.push` | 電腦的急轉加成原本沒有地方寫；`assist` 只在玩家坐著時作用，不能借 | 刪掉，電腦一律 0 |
| 24 | 場景 `params.json` 的 `zones` | 區域標籤原本沒寫由哪個檔畫 | 直接手寫在 `terrain.json`，但那是產物 |
| 25 | `segments[].fresh` | 前面走過的段也有的隊伍，漏寫 `carry` 就悄悄變回全新，看不出是故意還是忘了 | 刪掉，漏寫只列提醒 |

**和手冊字面不同的取捨**（主控可以改）

1. 命令名稱照 0-5a 第 3 題（`goto`、`set-depth`、`withdraw` 的 `via`…），難度參數照 0-5a 第 7 題，寫實際秒數與機率，不寫乘數。
2. `ifTargetGone` 命令和走廊同一組四種：`next`、`standing`、`nearest`、`leave`，走廊照抄、不換算。
3. 難度六項，其中同時攻擊那一項帶著 `arriveGapSec`。代號 `easy`、`normal`、`hard`，畫面叫「擬真」。
4. 傷害種類用 `pierce`（穿甲）；彈種的 `ap` 是另一格，留著。
5. 角度照第 0 節三條：內容包一律度，模型產物弧度。`hull.json`、`sink.json` 的欄位名稱照模型管線（第 3 節第 7 點），產物清單沒有差分檔。

---

## 17. 要改骨架

下面 4 處 0-5d 已經改進骨架。

| 哪裡 | 改什麼 | 為什麼 |
|---|---|---|
| 第 3 節資料表 | 「戰役檔、`unit.json`…」那一列加 **`weapon.json`、`pack.json`、`timeline.json`、公開清單** | 骨架沒列，會沒有主人；都歸 08 |
| 第 4 節 | `packs/common/rules/` 列出來：`score.json`、`ammo.json`、`ground.json`、`sink.json`（共用沉法表）；歸 08，數字由用的線改 | 現在沒寫誰管 |
| 第 5 節 戰場邊界 | `warnKm` `returnKm` 的預設：半徑不到 30 公里時＝半徑的 0.8、0.9 倍 | 預設 25、30 公里比小場景還大，邊界永遠碰不到 |
| 第 5 節 場景範圍 | 「細地形 ≤25 公里」後面加「外圈粗地形可以更遠，`world.radiusKm` 可以到外圈」 | 主控定案的外圈 |

## 18. 我需要別人給的

括號是 0-5d 定案的編號，做法以 `07-crosscheck.md` 為準。

| 找誰 | 需要 | 做什麼用 |
|---|---|---|
| 0-5a | `BattleSetup` 加 `endWhen`、`sets`（代號 → 分隊編號）、`pickedOrder`（2）；`outcome` 多一種 `"done"`（4） | 段的結束、指定打法 |
| 0-5a | `end-ask` 事件（6）；命令與走廊直接執行四種 `ifTargetGone`（10） | 看結算、目標沒了 |
| 0-5a | `Release` 帶 `diveDeg`、`altM`（22）；`pass` 照第 5 節之三數（24）；`also` 含左右翻（27） | 俯衝、近身、沉法 |
| 0-5a | `ignite` 帶火從哪一艘來（40）；`dry` 只在重武器全空、沒有彈在飛時發（32）；`onDry.beyond`（31） | `fire-spread`、補給一次 |
| 0-5a | 吃水、涉水、爬坎、爬坡讀展開後的表，不另立名稱 | 同一個數字只寫一次 |
| 0-5c | 外殼挑目標卡、變化、題目，寫進整場紀錄（7、69）；`budget.item` 對照表（51）；座位檔的 `needs` 用兵器表 `equips` 的代號 | F8、F9、放寬 |
| 0-5c | 現代機護航沒有自己的座位預設：`air.escort` 是從螺旋槳那一套延伸的。樣本先用 `modern` | 杜立德與鎖住場的護航角色 |
| 0-6 | F2、F3、F4 照第 14 節改（56） | 設計書和格式同一種寫法 |
| 26 | `params.json` 加 `outerRadiusM`、`zones`（區域標籤）；接點單裡的煙點用 `smoke_` | 外圈、標籤、煙 |
| 25 | `suppress`、`repairSec` 沒寫時輸出 `null`（現在是 0）；沒有俯仰關節的小砲座把仰角上下限寫進 `mounts[].elev`（弧度） | 和第 3 節一致；模擬不讀零件的 `params.json`，不寫就只能用預設仰角 |

## 19. 還沒驗證的

| 項目 | 什麼時候知道 |
|---|---|
| 檢查只驗到「填得進去、互相對得上」；**沒有任何一場真的跑過** | 1-7 灰模起 |
| 兵器、武器、場景只驗了小範例；船體與沉沒檔用管線產生的兩艘假船驗過，沒有用真的一艘 | 1-2、1-6、1-7 |
| 無雙進場表的數字、名額同場幾架 | 1-9、各場灰模的機器人 |
| 開打前 8 MB 的拆法、`npm run check` 3 分鐘內跑完 | 1-2、0-9 |
| 通用分艙的段數與比例、各動法的預設參數 | 1-7b、2 階段起 |
| 外圈在手機上看起來接不接得順 | 場景第一個替身 |
| 樣本裡的位置、數量、秒數照手冊8 抄或估，**不是定案的戰役檔** | 各場動工時重寫 |

---

## 20. 做法比較

先寫標準，再填結果。數字標【實測】的是在雲端用 9 份試填檔和 35 份故意寫壞的檔跑出來的。

### 一、戰役檔怎麼寫

- **甲、整份手填**：開一個空檔，照欄位表一格一格寫。
- **乙、產生器給空白檔，再手填**：`tools/new-campaign` 照場次、類型產生必填的格子，之後直接改 JSON。主線上只有 JSON。
- **丙、寫程式產生**：每一場一支小程式，共用函式組出 JSON；主線上放程式，JSON 是產物。

這次試填用的是丙：9 份程式合計約 101 KB，產生的 JSON 約 241 KB【實測】。

| 標準（重要的在前） | 甲 | 乙 | 丙 |
|---|---|---|---|
| 只有一份來源（憲法 13） | 是 | 是 | **不是**：有人直接改 JSON，下次重跑就蓋掉 |
| 錯誤訊息指的地方就是要改的地方 | 是 | 是 | 不是：訊息指 JSON，要回頭找程式哪一行 |
| 漏填必填格 | 靠檢查抓 | 一開始就有 | 一開始就有 |
| 工具能直接改（改名、升版、替換表） | 能 | 能 | 不能，程式沒辦法自動改寫 |
| 要寫的量 | 最多 | 比甲少一點 | 最少，約 JSON 的四成【實測】 |
| 同樣的分隊重複寫 | 會。326 筆分隊裡有 106 筆和同一檔前面的一字不差【實測】 | 同左 | 不會 |

**選乙。** 甲輸在漏填要多來回一次。丙輸在來源變成兩份，而且升版、替換表這些工具都改不動程式；它省下的字數和重複是真的優點。

**看到什麼就改選**：前三場真的戰役做完時算一次。重複的分隊超過三分之一，而且真的發生過「改了一處、漏了另一處」，就先加一個選填格「和某一段的某一隊相同」；還是不夠才換丙。

### 二、欄位怎麼檢查

- **甲、自己一份欄位表加小程式**：每一格寫型別、必填、預設、`CAP`、說明；檢查、說明頁、空白檔都從它產生。
- **乙、標準的 JSON Schema 加現成套件**（這次用 `ajv` 試）。

比法：把同一份欄位表用程式轉成 JSON Schema 交給 `ajv`，兩邊跑同樣的檔。

| 標準（重要的在前） | 甲 | 乙 |
|---|---|---|
| 好樣本不誤擋 | 9 份全過【實測】 | 9 份全過【實測】 |
| 壞樣本抓到幾份 | 35 份抓 33，另 2 份照規定只列出【實測】 | 35 份抓 5【實測】：只抓到打錯字、不存在的名稱、少一顆星、多寫一格、接點名的寫法 |
| 抓不到的能不能補 | — | 「某格有寫就必填另一格」補得到。跨檔參照、補丁展開後再查、規定 31、時間保底，還是要另外寫一支程式，等於兩套 |
| 訊息看不看得懂 | 說哪一格、只收什麼、現在是什麼 | 一個寫錯的條件名稱報 12 筆英文，第一筆說的是「缺少 all」，不是真正的錯【實測】 |
| 要多帶什麼 | 不用套件；欄位表約 300 行、檢查約 190 行 | 一個套件，加約 140 KB 的規格檔【實測】 |
| 9 份跑多久 | 約 0.3 秒，含展開 112 種【實測】 | 約 0.1 秒，不含展開；另外編譯 0.4 秒【實測】 |
| 編輯器自動提示 | 沒有 | 有 |
| 自己維護的風險 | 檢查程式自己可能有錯，靠壞樣本顧著 | 型別那一層由套件顧 |

**選甲。** 乙輸在最容易出錯的那些事（參照、展開、規定 31）它管不到，要另外再寫一支。它的速度與編輯器提示比較好；要提示的話，從甲的欄位表轉一份 JSON Schema 出來就有，這次約 40 行就轉成了，不必二選一。

**看到什麼就改選**：檢查程式自己的錯（好檔被擋、壞檔放過）一個階段超過三次，而且錯在型別那一層，就把型別那一層換成乙，參照與展開留在甲。

---

## 附錄 A：完整欄位表

由臨時檢查程式的同一份表印出來。角度：型別寫「度」的是人填的檔，寫「弧度」的只有模型產物（向左為正）；條件、命令參數裡的 `hdg`、`angleDeg`、`heel` 的 `atLeast` 都是度。必填欄：「必」一定要寫、「選」可以不寫，其他文字是什麼情況才必填。

**〔戰役檔〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 跨包代號 | 必 | — | — | `<包>.<戰役>`，鎖住後不改 |
| `schema` | 整數 ≥1 | 必 | — | — | 格式版本（第 33 題） |
| `version` | 字串 | 必 | — | — | 內容版本，三段數字 |
| `tier` | `"public"`／`"preview"`／`"locked"` | 必 | — | — | 第 30 題 |
| `status` | 物件：場次 → 物件：兵器 → `"design"`／`"trial"`／`"done"` | 必 | — | 02 | 每個場次 × 它有的兵器各一格 |
| `date` | `"YYYY-MM-DD"` | 必 | — | — |  |
| `allowSwap` | `false` | 選 | `false` | — | 現在只收 `false` |
| `defaults` | 〔預選〕 | 選 | 第一條能用 `breakthrough` 的鏈 | — |  |
| `fictional` | 真假值 | 選 | `false` | 12 |  |
| `sides` | 清單［〔陣營〕］（2–） | 必 | — | 93 |  |
| `relations` | 清單［`[代號，代號，`"enemy"`／`"ally"`／`"neutral"`]`］（1–） | 必 | — | 31 | 每一對只寫一次 |
| `friendlyFire` | `"off"`／`"warn"`／`"penalty"` | 選 | `"warn"` | 31 |  |
| `intel` | 〔情報設定〕 | 選 | `{"friendlyId":"always"}` | 31 |  |
| `rules` | 清單［跨包代號］ | 選 | `[]` | 09 | 照順序套 |
| `arms` | 〔兵器〕 | 必 | — | 02 |  |
| `rampage` | 〔整場無雙〕 | 必 | — | 95 | 至少 `{"ammo":"infinite"}` |
| `chains` | 清單［〔鏈〕］（1–） | 必 | — | 01 |  |
| `segments` | 清單［〔段〕］（1–） | 必 | — | 01 |  |
| `transits` | 清單［〔航程〕］ | 選 | `[]` | 08 |  |
| `choices` | 清單［〔選擇〕］ | 選 | `[]` | 07 |  |
| `variants` | 清單［〔變化〕］ | 選 | `[]` | 09 |  |
| `byDifficulty` | 〔難度〕 | 選 | `{}` | 14 |  |
| `challenges` | 清單［〔挑戰卡〕］ | 選 | `[]` | 14 |  |
| `badges` | 清單［〔徽章〕］ | 選 | `[]` | 05 | **補**：這一場自己的徽章與次要戰果 |
| `sinkTuning` | 〔沉沒參數〕 | 選 | `{}` | 54 |  |
| `scaleNote` | 清單［〔遊戲改了什麼〕］ | 有史實必 | `[]` | 12 |  |
| `substitutes` | 清單［〔代用〕］ | 選 | `[]` | 12 |  |
| `gameAdded` | 清單［〔遊戲加的〕］ | 選 | `[]` | 12 |  |
| `result` | 〔整場結果〕 | 多段必 | `{"win":"last","stars":"whole"}` | 01 |  |
| `text` | 代號 | 必 | — | — | 語言檔名 |
| `card` | 代號 | 必 | — | — | 小卡檔名 |

**〔預選〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `chain` | 代號 | 必 | — | — |  |
| `role` | 代號 | 必 | — | — |  |
| `arms` | `"historic"`／`"breakthrough"` | 必 | — | — |  |
| `rampage` | `0`／`2`／`3` | 選 | `0` | 95 |  |

**〔陣營〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — |  |
| `playable` | 真假值 | 選 | `false` | 93 | 至少一方是 `true` |

**〔情報設定〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `friendlyId` | `"always"`／`"by-sensor"` | 選 | `"always"` | 31 |  |

**〔兵器〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `historic` | 〔史實兵器〕 | 非假想必 | — | 02 |  |
| `breakthrough` | 〔穿越兵器〕 | 必 | — | 02 |  |

**〔史實兵器〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `units` | 物件：角色 → 跨包代號 | 必 | — | 02 |  |
| `loadouts` | 物件：角色 → 清單［代號］（1–） | 選 | 兵器表的全部 | 94 | 只在無雙關生效 |
| `wip` | 清單［代號］ | 選 | `[]` | — |  |

**〔穿越兵器〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `units` | 物件：角色 → 跨包代號 | 必 | — | 02 |  |
| `recommend` | 物件：角色 → 清單［代號］（1–3） | 選 | 兵器表標 `recommended` 的 | 94 | **補**：掛載頁先列哪幾組，第一個是預設；不是限制 |
| `ammo` | 清單［`"standard"`／`"plus"`］（1–） | 選 | 兩種都有 | — | 倍率見第 26 題 |
| `ammoDefault` | `"standard"`／`"plus"` | 選 | `"plus"` | — |  |
| `wip` | 清單［代號］ | 選 | `[]` | — |  |

**〔整場無雙〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `ammo` | `"infinite"` | 必 | — | 95 |  |
| `choices` | 清單［`2`／`3`］（2–2） | 選 | `[2,3]` | 95 | 只收 `[2,3]` |
| `refillSec` | 數字 ≥0，或 物件：武器代號或 `default` → 數字 ≥0 | 選 | `2` | 95 |  |
| `exempt` | 清單［跨包代號］ | 選 | `[]` | 95 | 只准 11戊、11己與 `_fake` |
| `combo` | 真假值 | 選 | `true` | 95 | 11乙、11丁、11戊、11己固定 `false` |
| `comboSec` | 數字 ≥1 | 選 | `10` | 95 |  |
| `respawn` | 〔換機〕 | 選 | `{"limit":null,"delaySec":3}` | 95 |  |
| `x3TimeScale` | 數字 ≥1 | 選 | `1.5` | 95 |  |
| `timeCapSec` | 數字 ≥1 | 選 | `540`；有 `landing` 段 `660` | 95 |  |
| `failAfterSec` | 數字 ≥1，或 〔兩種倍數〕 | 選 | `600`；有 `landing` 段 `720` | 95 |  |
| `byArms` | 〔整場史實無雙〕 | 選 | `{"historic":{"timeScale":1.5}}` | 95 |  |

**〔換機〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `limit` | 整數 ≥0，或 `null` | 選 | `null` | — |  |
| `delaySec` | 數字 ≥0 | 選 | `3` | — |  |

**〔兩種倍數〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `x2` | 數字 ≥1 | 必 | — | — |  |
| `x3` | 數字 ≥1 | 必 | — | — |  |

**〔整場史實無雙〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `historic` | 〔時間乘數〕 | 選 | `{"timeScale":1.5}` | — |  |

**〔時間乘數〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `timeScale` | 數字 ≥1 | 選 | `1.5` | — |  |
| `x3TimeScale` | 數字 ≥1 | 選 | 整場的 | — |  |

**〔鏈〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 01 |  |
| `scene` | 場次編號 | 必 | — | — |  |
| `arms` | 清單［`"historic"`／`"breakthrough"`］ | 必 | — | 02 |  |
| `rampageArms` | 清單［`"historic"`／`"breakthrough"`］ | 選 | 和 `arms` 相同 | 95 |  |
| `steps` | 清單［〔步驟〕］（1–） | 必 | — | 01 |  |
| `side` | 代號 | 選 | `playable` 的那一方 | 93 |  |
| `fictional` | 真假值 | 選 | 跟整場 | 12 |  |
| `goal` | 〔目標四格〕 | 選 | `null` | 05 | 整條鏈一套星 |
| `part` | 代號，或 `null` | 選 | `null` | 01 | **補**：只玩後段的鏈，寫那一段的代號 |

**〔步驟〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `seg` | 代號 | 三選一 | — | 01 |  |
| `choices` | 代號 | 三選一 | — | 07 |  |
| `transit` | 代號 | 三選一 | — | 08 |  |
| `roles` | 清單［代號］（1–） | `seg` 必 | — | 01 |  |
| `id` | 代號 | 選 | 用 `seg`、`choices`、`transit` 的名字 | 01 | **步驟代號**：一條鏈裡不可重複，也不可以和別的段同名；同一段走兩次就要寫 |
| `when` | 條件 | 選 | `null` | 01 |  |

**〔段〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 01 |  |
| `play` | `"strike"`／`"air"`／`"sub"`／`"gunnery"`／`"landing"`／`"bombing"`／`"armor"` | 必 | — | — |  |
| `env` | 〔環境〕 | 必 | — | 38 |  |
| `world` | 〔世界〕 | 必 | — | 96 |  |
| `areas` | 清單［〔遮蔽區〕］ | 選 | `[]` | 38 |  |
| `groups` | 清單［〔分隊〕］ | 必 | — | 20 |  |
| `sets` | 物件：集合名 → 清單［代號］（1–） | 選 | `{}` | 05 | **補**：幾個分隊合起來叫一個名字 |
| `lanes` | 清單［〔走廊〕］ | 選 | `[]` | 11 |  |
| `events` | 清單［〔事件〕］ | 選 | `[]` | 10 |  |
| `roles` | 物件：角色 → 〔角色〕 | 必 | — | — |  |
| `byArms` | 〔兵器補丁〕 | 選 | `{}` | 02 |  |
| `carry` | 清單［〔帶入〕］ | 選 | `[]` | 03 |  |
| `ifSkipped` | 物件：代號 → 任意，或 `null` | 有 `carry` 必 | `null` | 03 |  |
| `fresh` | 清單［字串］ | 選 | `[]` | 03 | **補**：前面的段也有、這一段故意從新的開始的分隊與角色。同名又沒寫 `carry` 也沒寫這裡就擋 |
| `ceaseFire` | 〔停火線〕，或 `null` | 選 | `null` | 51 |  |
| `endWhen` | 條件，或 `null` | 角色沒有自己的 `goal`、而且後面還有別的段時必 | `null` | 01 | **補**：成立就打完這一段（`ended: "over"`），角色沒有自己的 `goal` 就是 `"done"`、不給星；最外層一定要有時間保底 `t` |
| `budget` | 清單［〔放寬〕］ | 選 | `[]` | 98 |  |
| `rampage` | 〔段的無雙〕，或 `null` | 無雙走得到必 | `null` | 95 |  |

**〔兵器補丁〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `historic` | 補丁清單 | 選 | `[]` | 02 | 路徑從這一段算起 |
| `breakthrough` | 補丁清單 | 選 | `[]` | 02 | 同上 |

**〔環境〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `date` | `"YYYY-MM-DD"` | 選 | 整場的 `date` | — |  |
| `time` | `"HH:MM"` | 必 | — | 39 |  |
| `clock` | 數字 ≥0 | 選 | `1` | 39 |  |
| `moon` | 數字 0–1 | 選 | 依日期算 | 30 |  |
| `sea` | 整數 0–6 | 選 | `2` | — |  |
| `visibilityKm` | 數字 ≥0.1 | 選 | `20` | 38 |  |
| `cloud` | 〔雲〕，或 `null` | 選 | `null`＝無雲 | 38 |  |
| `wind` | 清單［`[數字 ≥0，度 0–360，數字 ≥0]`］（0–5） | 選 | `[]`＝無風 | 37 |  |

**〔雲〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `cover` | 數字 0–1 | 必 | — | 38 |  |
| `baseM` | 數字 ≥0 | 必 | — | 38 |  |
| `topM` | 數字 ≥0 | 必 | — | 38 | 大於 `baseM` |
| `holes` | 整數 ≥0 | 選 | `0` | 38 |  |

**〔世界〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `terrain` | 代號 | 必 | — | 96 | 場景代號或 `"open-sea"` |
| `origin` | `"@area_…"`／`"@spawn_…"`／`"@rwy_…"` | 選 | 場景中心 | 96 | 純海面不寫 |
| `latLon` | `[度 -90–90，度 -180–180]` | 純海面必 | 場景的 | 33 |  |
| `radiusKm` | 數字 ≥1 | 有場景必 | 純海面 `40` | — | 有場景 ≤25；有外圈的可以到外圈的邊 |
| `bounds` | 〔邊界〕 | 選 | `{}` | — | 骨架第 5 節 |
| `tideM` | 數字，或 `"@tide_…"` | 選 | `0` | 40 |  |
| `anchors` | 物件：接點名 → 〔接點〕 | 選 | `{}` | 96 | **補**：只准純海面；段自己的範圍與線 |
| `grids` | 清單［〔覆蓋格〕］ | 選 | `[]` | 44 |  |
| `networks` | 清單［〔節點網路〕］ | 選 | `[]` | 71 |  |
| `marksMax` | 整數 ≥0 | 選 | `64` | 43 |  |

**〔邊界〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `follow` | 分隊、角色或 `sets` 的代號，或 `null` | 選 | `null`＝戰場中心 | — | 整隊的中心 |
| `warnKm` | 數字 ≥1 | 選 | `25`；半徑不到 30 時＝半徑 × 0.8 | — | 不超過半徑 |
| `returnKm` | 數字 ≥1 | 選 | `30`；半徑不到 30 時＝半徑 × 0.9 | — | `warnKm` < `returnKm` ≤ 半徑 |

**〔接點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `at` | 任意 | 四選一 | — | 96 |  |
| `line` | 任意 | 四選一 | — | 96 |  |
| `poly` | 任意 | 四選一 | — | 96 |  |
| `r` | 數字 ≥1 | 配 `at` | — | 96 |  |
| `hdg` | 度 0–360 | 選 | `0` | 96 |  |
| `up` | 數字 ≥0 | 選 | `0` | 96 |  |
| `snap` | `"ground"`／`"water"` | 選 | `"ground"` | 96 |  |
| `w` | 數字 ≥0 | 選 | 見第 46 題 | 96 |  |
| `boats` | 整數 ≥1 | 選 | 見第 46 題 | 96 |  |
| `deckM` | 數字 ≥0 | 選 | 見第 46 題 | 96 |  |
| `m` | 數字 | 選 | 見第 46 題 | 96 |  |
| `tol` | 數字 ≥0 | 選 | 見第 46 題 | 96 |  |
| `segs` | 整數 ≥1 | 選 | 見第 46 題 | 50 |  |
| `arcDeg` | 度 1–360 | 選 | 見第 46 題 | 96 | 射界總寬，正中朝 `hdg` |
| `links` | 清單［字串］ | 選 | `[]` | 71 |  |
| `prop` | 字串 | 選 | 見第 46 題 | 45 |  |
| `segM` | 數字 ≥1 | 選 | 見第 46 題 | 43 |  |
| `depthMaxM` | 數字 ≥0 | 選 | 見第 46 題 | 43 |  |
| `max` | 整數 ≥1 | 選 | 見第 46 題 | 43 |  |
| `sizeM` | 數字 ≥0 | 選 | 見第 46 題 | 97 |  |
| `fx` | 效果編號 | 選 | 見第 46 題 | 97 |  |
| `fov` | 度 10–120 | 選 | 見第 46 題 | — |  |

**〔覆蓋格〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 44 |  |
| `at` | 位置 | 必 | — | 44 |  |
| `sizeM` | 數字 ≥1 | 必 | — | 44 |  |
| `cellM` | 數字 ≥1 | 必 | — | 44 |  |
| `states` | 清單［代號］（2–） | 必 | — | 44 |  |
| `updateSec` | 數字 ≥0.1 | 選 | `1` | 44 |  |
| `fuelFrom` | `"zones"`，或 `null` | 選 | `null` | 44 |  |

**〔節點網路〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 71 |  |
| `nodes` | 清單［〔節點〕］（1–） | 必 | — | 71 |  |
| `links` | 清單［`[代號，代號]`］ | 必 | — | 71 |  |
| `reviveSec` | 數字 ≥0 | 必 | — | 71 |  |

**〔之字〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `periodSec` | 數字 ≥1 | 必 | — | 22 |  |
| `deg` | 度 1–90 | 必 | — | 22 | 一次轉幾度 |

**〔節點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 71 |  |
| `target` | 分隊、角色或 `sets` 的代號，或 `"@cave_…"`／`"@tgt_…"` | 必 | — | 71 |  |
| `hub` | 真假值 | 選 | `false` | 71 |  |

**〔遮蔽區〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 38 |  |
| `kind` | `"rain"`／`"cloud-hole"`／`"smoke"`／`"dust"` | 必 | — | 38 |  |
| `at` | 位置 | 必 | — | 38 |  |
| `radiusM` | 數字 ≥1 | 選 | `smoke_` 接點的 `r` | 38 | 接點沒有 `r` 就必填 |
| `topM` | 數字 ≥0 | 選 | 雲底；煙 `400` | 38 |  |
| `drift` | `[數字，數字]` | 選 | `[0,0]` | 38 | 東、北，公尺／秒 |
| `lifeSec` | 數字 ≥0，或 `null` | 選 | `null`＝到這一段結束 | 38 |  |
| `blocks` | 清單［`"eye"`／`"radar"`／`"lock"`］ | 選 | `["eye","lock"]`；`cloud-hole` `[]` | 38 |  |

**〔分隊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — |  |
| `side` | 代號 | 必 | — | 31 |  |
| `unit` | 跨包代號 | 必 | — | — |  |
| `count` | 整數 ≥1，或 〔數量換算〕 | 選 | `1` | 19 | **補**：換算可以得 0 |
| `name` | 語言檔代號 | 選 | 兵器的名稱 | — | **補**：這一艘的艦名 |
| `at` | 位置，或位置的清單 | 不在走廊裡必 | 走廊入口 | 96 |  |
| `hdg` | 度 0–360 | 選 | 接點的；沒有就 `0` | — |  |
| `alt` | 數字 ≥0 | 飛機必 | `0` | — |  |
| `speed` | 數字 ≥0 | 選 | 兵器表的巡航 | — |  |
| `formation` | 〔隊形〕 | 選 | `{"type":"line","spacingM":…}` | 20 |  |
| `order` | 命令 | 選 | `{"do":"hold"}` | 24 |  |
| `initial` | 〔開場狀態〕 | 選 | `{}` | 04 |  |
| `enter` | `"start"`／`"event"` | 選 | `"start"` | 10 | 在走廊裡的照到達時刻 |
| `presence` | `"full"`／`"backdrop"`／`"decor"` | 選 | `"full"` | 16、17 |  |
| `promote` | 〔換成真的〕，或 `null` | 選 | `null` | 17 |  |
| `attrition` | 數字 ≥0 | 選 | `0` | 17 |  |
| `alert` | `"unaware"`／`"suspicious"`／`"alert"` | 選 | `"alert"` | 32 |  |
| `discipline` | 〔開火紀律〕，或 `null` | 選 | `null` | 26 |  |
| `concealed` | 真假值 | 選 | `false` | 26 |  |
| `decoy` | 真假值 | 選 | `false` | 26 |  |
| `livery` | 代號 | 選 | 兵器表的 | — | **補**：同型不同國籍、部隊 |
| `loadout` | 代號 | 選 | `"default"` | 94 | **補**：電腦開的帶什麼 |

**〔數量換算〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `by` | 字串 | 必 | — | 03 | `carry[].as` 的名字 |
| `table` | 清單［`[數字，數字 ≥0]`］（1–） | 必 | — | 03 | 左邊由小到大 |

**〔隊形〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `type` | `"column"`／`"line"`／`"ring"`／`"echelon"`／`"vee"`／`"convoy"`／`"stair"` | 必 | — | 20 |  |
| `spacingM` | 數字 ≥1 | 選 | 船 `600`、機 `60`、車 `30` | 20 |  |
| `stragglers` | 整數 ≥0 | 選 | `0` | 20 |  |
| `cols` | 整數 ≥1 | 選 | 照數量開平方 | 20 | `convoy` 用；**補** |
| `around` | 分隊、角色或 `sets` 的代號 | 選 | 自己的中心 | 20 | `ring` 用；**補**：圍著誰 |

**〔開場狀態〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `flood` | 清單［〔進水〕］ | 選 | `[]` | 04 |  |
| `heelDeg` | 度 -90–90 | 選 | `0` | 04 | 負＝左 |
| `trimDeg` | 度 -30–30 | 選 | `0` | 04 | 負＝艏低 |
| `speedFrac` | 數字 0–1 | 選 | `1` | 04 |  |
| `unstable` | 真假值 | 選 | `false` | 04 | **補**：起始狀態本來就站不穩，關掉那道檢查 |
| `rudder` | `"ok"`／`"jam-left"`／`"jam-right"`／`"jam-mid"` | 選 | `"ok"` | 04 |  |
| `power` | `"on"`／`"off"` | 選 | `"on"` | 04、52 |  |
| `zones` | 物件：分區 → `"ok"`／`"suppressed"`／`"destroyed"` | 選 | `{}` | 50 |  |
| `fires` | 清單［〔起火〕］ | 選 | `[]` | 04、69 |  |
| `members` | 〔幾個開場就壞〕 | 選 | `{}` | 04 | **補**：一隊很多個時用 |
| `hangar` | `"empty"`／`"planes"`／`"armed"` | 選 | 兵器表的 | 53 |  |
| `parked` | 整數 ≥0 | 選 | `0` | 53 |  |
| `ammo` | 數字 0–1，或 物件：武器 → 整數 ≥0 | 選 | `1` | 04 |  |
| `fuel` | 數字 0–1 | 選 | `1` | 83 |  |

**〔進水〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `zone` | 字串 | 必 | — | — | `sink.json` 的艙 |
| `frac` | 數字 0–1 | 必 | — | — |  |

**〔幾個開場就壞〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `destroyed` | 整數 ≥0 | 選 | `0` | 50 | 前幾個 |
| `suppressed` | 整數 ≥0 | 選 | `0` | 50 | 再來幾個 |

**〔起火〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `zone` | 字串 | 必 | — | — |  |
| `size` | 數字 0–1 | 必 | — | 69 |  |

**〔換成真的〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `withinM` | 數字 ≥1 | 必 | — | 17 |  |
| `max` | 整數 ≥1，或 `null` | 選 | `null`＝不限 | 17 |  |

**〔開火紀律〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `holdUntilM` | 數字 ≥0，或 `null` | 選 | `null` | 26 |  |
| `holdUntilCount` | 整數 ≥1，或 `null` | 選 | `null` | 26 |  |

**〔走廊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 11 |  |
| `path` | 一串位置，或 `"@lane_…"` | 必 | — | 11 |  |
| `altM` | 清單［數字 ≥0］（1–） | 飛機必 | 接點的 `up` | 11 | 和 `path` 一樣多，或一個數 |
| `waves` | 清單［〔波〕］（1–） | 必 | — | 11 |  |

**〔波〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 代號 | 必 | — | 11 |  |
| `arriveAt` | 數字 ≥0 | 必 | — | 11 | 第一架到路徑終點的秒數 |
| `spacingM` | 數字 ≥0 | 選 | `200` | 11 |  |
| `targets` | 清單［分隊、角色或 `sets` 的代號］（1–） | 必 | — | 24 |  |
| `ifTargetGone` | `"next"`／`"standing"`／`"nearest"`／`"leave"` | 選 | `"next"` | 24 | 和命令同一組，照抄 |

**〔事件〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 10 |  |
| `when` | 條件 | 必 | — | 10 |  |
| `do` | 動作，或 清單［動作］（1–） | 必 | — | 10 | **補**：可以寫清單，照順序做 |

**〔角色〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `side` | 代號 | 沒 `shareWith` 必 | 對方的 | 93 |  |
| `seat` | `"air"`／`"sub"`／`"ship"`／`"tank"`／`"bomber"`／`"infantry"` | 必 | — | 74 |  |
| `preset` | 代號（可分兵器） | 必 | — | 74 | 0-5c 的座位檔代號；兩種兵器坐不同座位時分開寫（**補**） |
| `unit` | `"@arms"`，或 跨包代號 | 選 | `"@arms"` | 02 |  |
| `shareWith` | 代號，或 `null` | 選 | `null` | 01 |  |
| `start` | 〔開始〕 | 沒 `shareWith` 必 | 對方的 | 82 |  |
| `initial` | 〔開場狀態〕 | 選 | `{}` | 04 | **補**：玩家自己的載具開場帶傷、少油少彈 |
| `finish` | `"none"`／`"land"`／`"deck-land"` | 選 | `"none"` | 82 |  |
| `goal` | 〔目標四格〕，或 `"@角色"` | 必；整條鏈一套星時可以不寫 | — | 05 |  |
| `onPlayerLost` | 〔玩家沒了〕（可分兵器） | 沒 `shareWith` 必 | `{"do":"end"}` | 06 |  |
| `onDry` | 〔打完了〕，或 清單［〔打完了〕］（1–）（可分兵器） | 史實有限武器必 | `{"do":"other-weapon"}` | 06 |  |
| `ifNotChosen` | `"ai"`／`"absent"` | 選 | `"ai"` | 01 |  |
| `order` | 命令 | 選 | `{"do":"hold"}` | — |  |
| `play` | `"strike"`／`"air"`／`"sub"`／`"gunnery"`／`"landing"`／`"bombing"`／`"armor"` | 選 | 跟段一樣 | 01 |  |
| `bar` | 〔任務條〕，或 `null`（可分兵器） | 選 | `null` | 05 |  |
| `fuelRule` | `"off"`／`"on"`（可分兵器） | 選 | `"off"` | 83 |  |
| `home` | 分隊、角色或 `sets` 的代號，或 位置，或 `null` | 選 | `null` | 83 |  |
| `support` | 清單［〔支援〕］（可分兵器） | 選 | `[]` | 28 |  |
| `passRule` | 〔近身規則〕 | 選 | `mode.json` 的 | 57 |  |
| `highlight` | 〔招牌瞬間〕 | 選 | `mode.json` 的 | — |  |
| `second` | 〔招牌瞬間〕 | 選 | `mode.json` 的 | — |  |
| `livery` | 代號 | 選 | 兵器表的 | — | **補** |

**〔開始〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `from` | `"air"`／`"runway"`／`"deck"`／`"catapult"`／`"sea"`／`"ground"` | 選 | `"air"` | 82 | **補**：`sea`、`ground` 列進清單 |
| `at` | 位置 | 沒 `on` 必 | — | 96 |  |
| `on` | 分隊、角色或 `sets` 的代號 | `deck`、`catapult` 必 | — | 82 | **補**：哪一艘的甲板 |
| `hdg` | 度 0–360 | 選 | 接點的；沒有就 `0` | — |  |
| `alt` | 數字 ≥0 | `air` 必 | `0` | — |  |
| `speed` | 數字 ≥0 | 選 | 兵器表的巡航；`runway`、`deck` `0` | — | 公尺／秒 |
| `depth` | 數字 ≥0 | 選 | `0` | — | **補**：潛艦開場深度，公尺 |

**〔目標四格〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `common` | 〔目標〕 | 選 | `{}` | 05 | 不准有 `stars` |
| `historic` | 〔目標〕 | 無雙關走得到史實必 | — | 05 |  |
| `breakthrough` | 〔目標〕 | 無雙關走得到穿越必 | — | 05 |  |
| `rampage` | 〔目標〕，或 `"@段"` | 無雙走得到必 | — | 95 |  |

**〔目標〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `win` | 條件 | 必（可在 `common`） | — | 05 |  |
| `lose` | 條件 | 選 | 結束時還沒贏＝輸 | 05 |  |
| `stars` | 清單［條件］（3–3） | 三格各必；`common` 不准 | — | 05 | 第一個是 `{"win":true}` |
| `partial` | 清單［〔另給星〕］ | 選 | `[]` | 05 |  |
| `orders` | 清單［〔指定打法〕］ | 選 | `[]` | 56 | 無雙不准寫 |
| `timeScore` | 清單［`[數字 ≥0，數字 ≥0]`］（2–） | 選 | `mode.json` 的 `score` | — | **補**：幾秒贏給幾分，中間內插 |

**〔另給星〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `when` | 條件 | 必 | — | — |  |
| `stars` | 整數 1–2 | 必 | — | — |  |
| `text` | 語言檔代號 | 必 | — | — |  |

**〔指定打法〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 56 |  |
| `text` | 語言檔代號 | 必 | — | — |  |
| `kind` | 代號 | 必 | — | 56 | **補**：類別；同一類不連續出現 |
| `target` | 分隊代號，或清單 | 選 | `sink-class` 自己寫的 `group` | 56 | **補**：要沉的是誰 |
| `class` | `"magazine-1"`／`"magazine-2"`／`"magazine-3"`／`"capsize-explode"`／`"stern"`／`"bow"`／`"even"`／`"cap-left"`／`"cap-right"`／`"break"`／`"hangar"`／`"burn-out"` | 選 | `null` | 56 | **補**：給 `"@order"` 讀 |
| `when` | 條件 | `class`、`when` 至少一個 | — | 05 |  |
| `need` | 〔要幾發〕 | 選 | `null` | — | **補**：掛載頁那一行算式讀它；只是說明，不是條件 |
| `tips` | 清單［〔提示步驟〕］ | 選 | `[]` | — | **補**：照順序，做到的跳過 |
| `loadout` | 代號 | 選 | 第一個推薦的 | 94 | **補**：最順手的掛載名 |
| `patch` | 補丁清單 | 選 | `[]` | 09 | **補**：抽到這一題時套；只准環境與位置，路徑從這一段算起 |
| `first` | 整數 ≥1 | 選 | — | — | **補**：第幾次玩固定給這一題 |
| `inTurn` | 真假值 | 選 | `true` | 56 | **補**：`false`＝打不穩，先不放進輪流；圖鑑照留 |

**〔要幾發〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `where` | `"underwater"`／`"turret"`／`"deck"`／`"aa"`／`"hull"` | 必 | — | — |  |
| `hits` | 整數 ≥1 | 必 | — | — |  |

**〔提示步驟〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `text` | 語言檔代號 | 必 | — | — |  |
| `when` | 條件 | 選 | `null` | — | 這時才提示 |
| `done` | 條件 | 選 | `null`＝下一步的 `when` 成立 | — | 做到就換下一步 |

**〔玩家沒了〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `do` | `"end"`／`"next-unit"`／`"ai-takeover"`／`"watch"` | 必 | — | 06 |  |
| `when` | `"now"`／`"next-seg"` | `next-unit` 必 | — | 06 |  |
| `lives` | 整數 ≥1，或 `null` | `next-unit` 必 | — | 06 |  |
| `from` | `"@same"`，或 代號 | `next-unit` 必 | — | 06 |  |
| `until` | `"end"`，或 條件 | 選 | `"end"` | 06 |  |
| `needs` | 條件 | `ai-takeover` 必 | — | 06 |  |

**〔打完了〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `when` | 條件 | 選 | — | 06 | 清單最後一筆不寫 |
| `do` | `"other-weapon"`／`"return"`／`"resupply"`／`"next-unit"`／`"retry"`／`"finish"` | 必 | — | 06 |  |
| `text` | 語言檔代號 | 選 | 共用句 | — |  |
| `weapon` | 跨包代號 | `other-weapon` 必 | — | — |  |
| `at` | 分隊、角色或 `sets` 的代號，或 位置 | `resupply` 沒寫 `beyond` 必 | — | — |  |
| `retry` | 真假值 | 選 | `false` | 06 | **補**：同時再出一個「重來」鍵，只給 `other-weapon` |
| `sec` | 數字 ≥0 | `resupply` 必 | — | — |  |
| `times` | 整數 ≥1，或 `null` | 選 | `null`＝不限 | — | 一場最多幾次 |
| `beyond` | 〔離開多遠〕 | `resupply` 沒寫 `at` 必 | — | 06 | **補**：離那一隊幾公尺外的任何地方都算 |
| `lives` | 整數 ≥1，或 `null` | `next-unit` 必 | — | — |  |
| `from` | `"@same"`，或 代號 | `next-unit` 必 | — | — |  |

**〔離開多遠〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 分隊代號，或清單 | 必 | — | 06 |  |
| `m` | 數字 ≥0 | 必 | — | 06 | 離最近的那一個算 |

**〔任務條〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `text` | 語言檔代號 | 必 | — | 05 |  |
| `show` | 條件 | 必 | — | 05 | 有數量的一個條件 |
| `ticks` | 清單［數字］ | 選 | `[]` | 05 |  |

**〔支援〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 28 |  |
| `kind` | `"illum"`／`"barrage"`／`"dozer"`／`"seal"` | 必 | — | 28 |  |
| `uses` | 整數 ≥1，或 〔數量換算〕 | 必 | — | 28 |  |
| `delaySec` | 數字 ≥0 | 選 | `10` | 28 |  |
| `cooldownSec` | 數字 ≥0 | 選 | `20` | 28 | **補**：無雙只剩這個 |

**〔近身規則〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `inM` | 數字 ≥1 | 選 | `2500` | 57 |  |
| `outM` | 數字 ≥1 | 選 | `4000` | 57 | 大於 `inM` |
| `passes` | 整數 ≥1 | 選 | `2` | 57 |  |
| `hits` | 整數 ≥1 | 選 | `2` | 57 |  |
| `from` | `"nearest-hull-point"` | 選 | 同左 | 57 | 不能改 |
| `mainHitsBeforeSinking` | 整數 ≥0 | 選 | `1` | 57 | 主要目標沉沒中以前至少打中它幾發 |
| `afterSinkSec` | 數字 ≥0 | 選 | `90` | 57 | **補**：主要目標沉後幾秒內打中別艘也算 |
| `diveCounts` | 真假值 | 選 | `true` | 57 |  |
| `nearMissCounts` | 真假值 | 選 | `true` | 57 |  |
| `strafeMounts` | 整數 ≥1 | 選 | `3` | 57 |  |

**〔招牌瞬間〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | `mode.json` 必 | — | — |  |
| `when` | 條件 | `mode.json` 必 | — | — |  |
| `min` | 整數 ≥0 | 選 | `3`；第二個 `0` | — |  |

**〔帶入〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `from` | 代號 | 必 | — | 03 | 段的代號（最近走過的那一次），或步驟代號（指定那一步）；至少有一條鏈會先走過它 |
| `group` | 代號 | 三選一 | — | 03 |  |
| `fields` | 清單［`"zones"`／`"flood"`／`"heel"`／`"fires"`／`"ammo"`／`"fuel"`／`"speed"`／`"alive"`／`"cause"`］（1–） | `group` 必 | — | 03 | `alive`＝0-5a 的 `life` `rest` `left` 三格一起帶 |
| `world` | 清單［`"marks"`／`"fires"`／`"props"`／`"slicks"`／`"wrecks"`／`"grids"`／`"networks"`］（1–） | 三選一 | — | 03、43 |  |
| `max` | 整數 ≥1 | 選 | `marksMax` | 43 |  |
| `count` | 〔數什麼〕 | 三選一 | — | 03 |  |
| `as` | 字串 | `count` 必 | — | 03 |  |
| `between` | 〔段間進水〕 | 選 | `{"floodSec":0,"counterFlood":"none"}` | 03 |  |
| `worst` | 〔開場狀態〕，或 `null` | 選 | `null` | 03 |  |

**〔數什麼〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 分隊代號，或清單 | 三選一 | — | 03 | 數這幾隊有幾個 |
| `ammo` | 分隊、角色或 `sets` 的代號 | 三選一 | — | 03 | **補**：這個角色的彈剩幾成（0–1） |
| `when` | 條件 | 三選一 | — | 03 | **補**：成立記 1，不成立記 0 |
| `state` | `"alive"`／`"ok"`／`"suppressed"`／`"destroyed"`／`"sunk"`／`"withdrawn"`／`"cleared"` | 選 | `"alive"` | 03 | `sunk`＝`life` 到 `dying` 或 `gone`；`withdrawn` 看 `left` |

**〔段間進水〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `floodSec` | 數字 ≥0 | 選 | `0` | 03 |  |
| `counterFlood` | `"finish"`／`"none"` | 選 | `"none"` | 03 |  |

**〔停火線〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 分隊、角色或 `sets` 的代號 | 必 | — | 51 |  |
| `table` | 清單［`[數字 ≥0，數字 0–1]`］（2–） | 必 | — | 51 | 公尺、恢復比例 |

**〔放寬〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `item` | `"slots.ship"`／`"slots.air"`／`"slots.vehicle"`／`"slots.fixed"`／`"slots.squad"`／`"attackers.ship"`／`"attackers.air"`／`"attackers.vehicle"`／`"attackers.fixed"`／`"inflight.missile"`／`"inflight.bomb"`／`"inflight.torpedo"`／`"tris"`／`"draws"`／`"close"`／`"closeSegs"`／`"scene"`／`"particles"`／`"textures"`／`"downloadStart"`／`"downloadHold"`／`"downloadTotal"` | 必 | — | 98 |  |
| `to` | 數字 ≥0，或 `"unlimited"` | 必 | — | 98 |  |
| `when` | `"always"`／`"signature"`／`"cinematic"`／`"near-main"`／`"low"` | 選 | `"always"` | 98 |  |
| `minFps` | 整數 24–60 | 選 | 玩家的偏好；過場 `30` | 98 |  |
| `why` | 字串 | 必 | — | 98 | 空白＝錯 |

**〔段的無雙〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `scale` | 清單［〔倍增〕］ | 必 | — | 95 |  |
| `attackersScale` | 數字 1–2 | 選 | `1.5` | 95 |  |
| `mainTough` | 〔加強〕，或 `null` | 選 | `null` | 95 |  |
| `patch` | 補丁清單 | 選 | `[]` | 95 | 路徑從這一段算起 |
| `x3TimeScale` | 數字 ≥1 | 選 | 整場的 | 95 |  |
| `timeCapSec` | 數字 ≥1 | 選 | 整場的 | 95 |  |
| `failAfterSec` | 數字 ≥1，或 〔兩種倍數〕 | 選 | 整場的 | 95 |  |
| `byArms` | 〔段的史實無雙〕 | 有史實必 | — | 95 |  |

**〔倍增〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 分隊代號，或清單 | 必 | — | 95 |  |
| `id` | 代號 | `group` 是清單必 | `group` 的代號 | 95 |  |
| `base` | 整數 ≥1 | 選 | 原來的數量 | 95 |  |
| `batch` | 整數 ≥1 | 必 | — | 95 |  |
| `liveMax` | 整數 ≥1 | 必 | — | 95 |  |
| `nextAt` | 整數 ≥0 | 選 | `liveMax` 的三分之一，捨去 | 95 | 小於 `liveMax` |
| `maxWaitSec` | 數字 ≥0，或 `null` | 選 | `40` | 95 |  |
| `gapSec` | 數字 ≥0 | 選 | `5` | 95 |  |
| `from` | `"same"`，或 清單［進場點］，或 `"@集合"` | 選 | `"same"` | 95 |  |
| `queue` | 清單［〔依序是誰〕］ | 選 | `[]` | 95 |  |
| `lastTogether` | 整數 ≥1 | 選 | `1` | 95 |  |
| `launchFrom` | 分隊、角色或 `sets` 的代號，或 `null` | 選 | `null` | 85、95 |  |
| `stoppedSec` | 數字 ≥0，或 `null` | 選 | `20` | 95 |  |
| `spots` | 清單［進場點］，或 `"@集合"` | 選 | `[]` | 95、96 |  |
| `allowMain` | 語言檔代號 | 倍增主要目標必 | — | 95 |  |

**〔進場點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `at` | 位置 | 必 | — | — |  |
| `hdg` | 度 0–360 | 選 | 接點的 | — |  |
| `alt` | 數字 ≥0 | 選 | 分隊的 | — |  |
| `speed` | 數字 ≥0 | 選 | 分隊的 | — |  |

**〔依序是誰〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `unit` | 跨包代號 | 必 | — | 95 |  |
| `name` | 語言檔代號 | 選 | 兵器的名稱 | 95 |  |

**〔加強〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `group` | 分隊代號，或清單 | 必 | — | 95 |  |
| `hpScale` | 數字 1–3 | 必 | — | 95 |  |

**〔段的史實無雙〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `historic` | 〔史實無雙差別〕 | 必 | — | 95 |  |

**〔史實無雙差別〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `playerBoost` | 〔玩家加強〕 | 有敵群倍增必 | — | 95 |  |
| `patch` | 補丁清單 | 選 | `[]` | 95 | 只准 `roles.<角色>.start` |
| `scale` | 物件：群 → 〔倍增差別〕 | 選 | `{}` | 95 |  |
| `attackersScale` | 數字 1–2 | 選 | 共用的 | 95 |  |
| `timeScale` | 數字 ≥1 | 選 | 整場的 | 95 |  |
| `x3TimeScale` | 數字 ≥1 | 選 | 整場的 | 95 |  |

**〔倍增差別〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `batch` | 整數 ≥1 | 選 | 共用的 | — |  |
| `liveMax` | 整數 ≥1 | 選 | 共用的 | — |  |
| `nextAt` | 整數 ≥0 | 選 | 共用的 | — |  |
| `maxWaitSec` | 數字 ≥0，或 `null` | 選 | 共用的 | — |  |
| `gapSec` | 數字 ≥0 | 選 | 共用的 | — |  |
| `from` | `"same"`，或 清單［進場點］ | 選 | 共用的 | — |  |

**〔玩家加強〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `damage` | 數字 1–5 | 選 | `1` | 95 |  |
| `blast` | 數字 1–3 | 選 | `1` | 95 |  |
| `shellSpeed` | 數字 1–2 | 選 | `1` | 95 |  |
| `reload` | 數字 1–3 | 選 | `1` | 95 |  |
| `salvo` | 整數 1–4 | 選 | `1` | 95 |  |
| `aimAssist` | 數字 1–2 | 選 | `1` | 95 |  |
| `byWeapon` | 物件：武器代號或種類 → 〔加強六格〕 | 選 | `{}` | 95 |  |
| `byRole` | 物件：角色 → 〔玩家加強〕 | 選 | `{}` | 95 |  |

**〔加強六格〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `damage` | 數字 1–5 | 選 | 往外層找 | — |  |
| `blast` | 數字 1–3 | 選 | 往外層找 | — |  |
| `shellSpeed` | 數字 1–2 | 選 | 往外層找 | — |  |
| `reload` | 數字 1–3 | 選 | 往外層找 | — |  |
| `salvo` | 整數 1–4 | 選 | 往外層找 | — |  |
| `aimAssist` | 數字 1–2 | 選 | 往外層找 | — |  |

**〔選擇〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 07 |  |
| `title` | 語言檔代號 | 必 | — | 07 |  |
| `seconds` | 數字 ≥5，或 `null` | 選 | `20`；第一步 `null` | 07 | **補**：`null`＝不倒數 |
| `default` | 代號 | 必 | — | 07 |  |
| `options` | 清單［〔選項〕］（2–3） | 必 | — | 07 |  |

**〔選項〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 07 |  |
| `text` | 語言檔代號 | 必 | — | 07 |  |
| `cost` | 語言檔代號 | 選 | — | 07 | **補**：代價那一句 |
| `showIf` | 條件 | 選 | `null` | 07 | 預設選項不准寫 |
| `effect` | 效果清單 | 選 | `[]` | 07 |  |

**〔航程〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 08 |  |
| `distanceKm` | 數字 ≥0 | 必 | — | 08 |  |
| `altM` | 數字 ≥0 | 飛機必 | `0` | 08 |  |
| `speed` | `"@cruise"`／`"@econ"`／`"@max"`，或 數字 ≥1 | 選 | `"@cruise"` | 08 |  |
| `wind` | 真假值 | 選 | `true` | 08 | 用下一段的風 |
| `hdg` | 度 0–360 | `wind` 不是 `false` 就必 | — | 08 | **補**：航向，算順風逆風 |
| `holdSec` | 數字 ≥0 | 選 | `0` | 08 | **補**：原地等幾秒，照樣耗油 |
| `roll` | 清單［`"engine"`／`"straggler"`］ | 選 | `[]` | 08 |  |
| `options` | 代號，或 `null` | 選 | `null` | 07、08 | 途中問的那一題 |

**〔變化〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 09 |  |
| `by` | `"seed"`／`"player"` | 選 | `"seed"` | 09 | **補** |
| `set` | 代號 | 選 | 自己一組 | 09 | **補**：同組只抽一個 |
| `weight` | 數字 ≥0 | 選 | `1` | 09 | **補** |
| `first` | 整數 ≥1 | 選 | — | — | **補**：第幾次玩固定用這一個 |
| `text` | 語言檔代號 | `player` 必 | — | 09 |  |
| `patch` | 補丁清單 | 必 | — | 09 | 路徑從整份檔算起 |

**〔挑戰卡〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 14 |  |
| `text` | 語言檔代號 | 選 | `challenge.<id>` | — |  |
| `rampage` | 清單［`0`／`2`／`3`］（1–） | 選 | `[0,2,3]` | 14 |  |
| `scoreMul` | 數字 1–2 | 選 | `1.15` | 14 | 一場最多選三張 |
| `patch` | 補丁清單 | 必 | — | 14 |  |

**〔難度〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `easy` | 〔一種難度〕 | 選 | `{}` | 14 |  |
| `normal` | 〔一種難度〕 | 選 | `{}` | 14 |  |
| `hard` | 〔一種難度〕 | 選 | `{}` | 14 | 畫面叫「擬真」 |

**〔一種難度〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `ai` | 〔電腦六項〕 | 選 | `{}` | 14 |  |
| `bySegment` | 物件：段 → 〔電腦六項〕 | 選 | `{}` | 14 |  |
| `patch` | 補丁清單 | 選 | `[]` | 14 | 只准改 `goal` 裡的數字 |

**〔電腦六項〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `reactSec` | 數字 ≥0 | 選 | 簡單 `2`、普通 `1.2`、擬真 `0.7` | 14 | 發現到動手幾秒 |
| `aimErr` | 數字 0–5 | 選 | `1.5`／`1`／`0.7` | 14 | 瞄準誤差乘數 |
| `fireGap` | 數字 0.2–5 | 選 | `1.3`／`1`／`0.85` | 14 | 開火間隔乘數 |
| `attackers` | 〔同時攻擊〕 | 選 | 0-5a 第 7 題 | 14 | 同時攻擊玩家的數目 |
| `arriveGapSec` | 數字 ≥0 | 選 | `12`／`6`／`2` | 14 | 兩群之間差幾秒到 |
| `intelErr` | 數字 0–5 | 選 | `1.5`／`1`／`0.6` | 14 | 情報誤差乘數 |
| `decoy` | 〔干擾彈〕 | 選 | 0-5a 第 7 題 | 14 |  |

**〔干擾彈〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `vsPlayer` | 數字 0–1 | 選 | `.45`／`.32`／`.2` | 14 | 騙走打玩家的機率 |
| `byEnemy` | 數字 0–1 | 選 | `.15`／`.22`／`.3` | 14 | 騙走玩家射的機率 |

**〔同時攻擊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `air` | 整數 ≥0 | 選 | 上限檔 | — |  |
| `ship` | 整數 ≥0 | 選 | 上限檔 | — |  |
| `vehicle` | 整數 ≥0 | 選 | 上限檔 | — |  |
| `fixed` | 整數 ≥0 | 選 | 上限檔 | — |  |

**〔沉沒參數〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `historic` | 物件：分隊 → 〔沉沒十二格〕 | 選 | `{}` | 54 |  |
| `breakthrough` | 物件：分隊 → 〔沉沒十二格〕 | 選 | `{}` | 54 |  |
| `rampage` | 物件：分隊 → 〔沉沒十二格〕 | 選 | `{}` | 54 | 只給穿越無雙 |

**〔沉沒十二格〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `clockScale` | 數字 ≥0.01 | 選 | `sink.json` | 54 |  |
| `counterFloodMaxM3` | 數字 ≥0 | 選 | `sink.json` | 54 | 不收 `null` |
| `innerBreach` | 數字 0–1 | 選 | `sink.json` | 54 |  |
| `magazine` | 〔引爆〕 | 選 | `sink.json` | 55 |  |
| `burnPumpSec` | 數字 ≥0 | 選 | `sink.json` | 54 |  |

**〔引爆〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `direct` | 真假值 | 選 | `true` | 55 |  |
| `igniteBy` | 清單［`"bomb"`／`"missile"`／`"shell-ap"`／`"shell-he"`／`"torpedo"`／`"rocket"`］ | 選 | `["bomb","missile","shell-ap"]` | 55 |  |
| `directHits` | 整數 ≥1 | 選 | `3` | 55 |  |
| `fuseSec` | 數字 ≥0 | 選 | `40` | 55 |  |
| `fire` | 真假值 | 選 | `true` | 55 |  |
| `burnSec` | 數字 ≥0 | 選 | `100` | 55 |  |
| `capsize` | 真假值 | 選 | `false` | 55 |  |
| `tiltDeg` | 度 0–180 | 選 | `120` | 55 |  |

**〔徽章〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — |  |
| `text` | 語言檔代號 | 必 | — | — |  |
| `scene` | 場次編號 | 選 | 全部場次 | — |  |
| `arms` | 清單［`"historic"`／`"breakthrough"`］ | 選 | 兩種 | — |  |
| `rampage` | 清單［`0`／`2`／`3`］（1–） | 選 | `[0,2,3]` | — |  |
| `when` | 條件 | 必 | — | 05 |  |
| `score` | 數字 ≥0 | 選 | `0` | — | 加幾分 |
| `show` | 真假值 | 選 | `true` | — | `false`＝只加分、不列徽章 |

**〔遊戲改了什麼〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"time"`／`"distance"`／`"count"`／`"behavior"`／`"tough"`／`"outcome"`／`"place"`／`"none"` | 必 | — | 12 |  |
| `text` | 語言檔代號 | 必 | — | 12 |  |
| `real` | 數字 | 選 | — | — |  |
| `game` | 數字 | 選 | — | — |  |

**〔代用〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `unit` | 跨包代號 | 必 | — | 12 | **補**：設計上要的 |
| `use` | 跨包代號 | 必 | — | 12 | **補**：先拿來頂的 |
| `text` | 語言檔代號 | 必 | — | 12 | **補** |

**〔遊戲加的〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 12 |  |
| `arms` | 清單［`"historic"`／`"breakthrough"`］ | 必 | — | 12 |  |
| `rampageArms` | 清單［`"historic"`／`"breakthrough"`］ | 選 | 和 `arms` 相同 | 12 |  |
| `show` | `"once"`／`"always"` | 必 | — | 12 |  |

**〔整場結果〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `win` | `"last"` | 選 | `"last"` | — |  |
| `stars` | `"whole"`／`"average"` | 選 | `"whole"` | — |  |

**〔包〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — | 資料夾名 |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `version` | 字串 | 必 | — | — | 三段數字 |
| `engine` | 字串 | 必 | — | — | 最低引擎版本，例如 `"0.3.0"` |
| `name` | 語言檔代號 | 必 | — | — | 戰區名 |
| `needs` | 清單［代號］ | 選 | `["common"]` | — | 要哪些包 |
| `units` | 〔顯示單位〕 | 選 | 公制 | 12 | 第一次進來時的顯示單位 |
| `fake` | 真假值 | 選 | `false` | — | 只有 `_fake` 是 `true`；正式版打包看到就擋 |

**〔顯示單位〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `dist` | `"km"`／`"mi"`／`"nmi"` | 選 | `"km"` | — |  |
| `speed` | `"kmh"`／`"mph"`／`"kt"` | 選 | `"kmh"` | — |  |
| `alt` | `"m"`／`"ft"` | 選 | `"m"` | — |  |

**〔時間線〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `chapters` | 清單［〔章〕］（1–） | 必 | — | — |  |
| `mainline` | 清單［〔主線一格〕］ | 選 | `[]` | — | 照順序 |

**〔章〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — |  |
| `text` | 語言檔代號 | 必 | — | — |  |
| `scenes` | 清單［字串］（1–） | 必 | — | — | `"<戰役代號>/<場次>"`；鎖住的不准出現 |
| `first` | 字串 | 選 | 清單第一個 | — | 推薦先玩 |

**〔主線一格〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `scene` | 字串 | 必 | — | — |  |
| `role` | 代號 | 選 | 那一場的 `defaults` | — |  |
| `arms` | `"historic"`／`"breakthrough"` | 選 | `"historic"`（有的話） | — |  |

**〔規則包〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 09 |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `use` | 清單［〔選變體〕］ | 選 | `[]` | 09 |  |
| `notYet` | 清單［跨包代號］ | 選 | `[]` | 09 |  |
| `liveryYear` | 整數 1900–2100 | 選 | — | — |  |

**〔選變體〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `unit` | 跨包代號 | 二選一 | — | 09 |  |
| `weapon` | 跨包代號 | 二選一 | — | 09 |  |
| `variant` | 字串 | 必 | — | 09 |  |

**〔兵器表〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 跨包代號 | 必 | — | — |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `class` | `"ship"`／`"air"`／`"vehicle"`／`"fixed"`／`"squad"`／`"sub"` | 必 | — | 19 |  |
| `kind` | 代號 | 必 | — | — | 種類：`fighter` `bomber` `battleship` `carrier` `destroyer` `tank`… |
| `move` | 清單［〔動法〕］（1–） | 必 | — | 41 |  |
| `prop` | 〔螺旋槳機〕，或 `null` | 選 | `null` | 80 |  |
| `dive` | 〔俯衝機體〕，或 `null` | 選 | `null` | 79 |  |
| `engines` | 清單［〔引擎〕］ | 有動力必 | `[]` | 81 |  |
| `traction` | 〔抓地〕，或 `null` | 履帶、輪式必 | `null` | 42 |  |
| `draft` | 數字 ≥0 | 船必 | `0` | 40 | 公尺 |
| `fordM` | 數字 ≥0 | 車必 | `0` | 40 |  |
| `fuel` | 〔油〕，或 `null` | 選 | `null`＝不算油 | 83 |  |
| `ai` | 〔電腦駕駛〕 | 選 | `{"push":0}` | 14 | 電腦開的時候怎麼開；和 `assist`（玩家坐著時才作用）分開；**補** |
| `nerve` | 〔膽量〕 | 選 | `{}` | 25 |  |
| `signature` | 〔可被發現〕 | 選 | 全部 `1`，`light` `0` | 36 |  |
| `emits` | 清單［〔發光〕］ | 選 | `[]` | 30 |  |
| `sensors` | 清單［〔感測〕］ | 必 | — | 33、35、36、61 |  |
| `stations` | `"@hull"` | 選 | `"@hull"` | — | 掛點一律讀 `hull.json` |
| `loadouts` | 物件：掛載名 → 清單［〔掛一樣〕］，或 〔掛載〕 | 選 | `{}` | 94 | 有掛點的要有 `default` |
| `mounts` | 清單［〔砲座〕］ | 選 | `[]` | 65、66 |  |
| `battery` | 〔砲群〕，或 `null` | 選 | `null` | 67 |  |
| `asw` | 〔反潛〕，或 `null` | 選 | `null` | 87 |  |
| `guideChannels` | 整數 ≥1，或 `null` | 選 | `null`＝不限 | 61 | 這個單位全部要導引的武器合計，同時幾枚 |
| `fireControl` | 〔射控〕，或 `null` | 選 | `null` | 62 |  |
| `carries` | 清單［〔搭載〕］（1–），或 `null` | 選 | `null` | 85 |  |
| `squad` | 〔隊伍〕，或 `null` | 選 | `null` | 18 |  |
| `cargo` | `"none"`／`"oil"`／`"ammo"`／`"general"`／`"troops"` | 選 | `"none"` | 73 |  |
| `tons` | 數字 ≥0，或 `null` | 船必 | `null` | 05 | 總噸數 |
| `hangar` | `"empty"`／`"planes"`／`"armed"` | 選 | `"planes"` | 53 | 航母用 |
| `breakParts` | 清單［字串］ | 選 | 飛機五塊；多引擎七塊 | 72 |  |
| `seats` | 清單［〔座位樣式〕］ | 選 | `[]`＝只能下命令 | 74 |  |
| `assist` | 物件：代號 → 數字 | 選 | `{}` | — | 規定 13 |
| `variants` | 物件：代號 → 任意 | 選 | `{}` | 09 |  |
| `model` | 跨包代號 | 必 | — | 89 |  |
| `livery` | 代號 | 選 | `"default"` | — |  |
| `look` | 〔外觀〕 | 選 | `{}` | — | 底圖、漆色、貼花；**補** |
| `equips` | 清單［代號］ | 選 | `[]` | 74 | 裝備代號，座位零件的 `needs` 對它；**補** |
| `sound` | 代號 | 必 | — | — |  |
| `fx` | 〔單位效果〕 | 選 | `{}` | 97 |  |
| `sources` | 清單［〔出處〕］ | 必 | — | 12 |  |
| `assumed` | 清單［字串］ | 必 | — | 12 | 沒查證的格子，寫路徑；可以寫整塊 |

**〔動法〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"fixed-wing"`／`"surface"`／`"sub"`／`"tracked"`／`"wheeled"`／`"walk"`／`"static"` | 必 | — | 41 |  |
| `when` | `"water"`／`"land"` | 兩筆以上必 | 不寫 | 41 |  |
| `params` | 物件：代號 → 數字，或 真假值 | 必 | — | 41 | 名稱、單位、合理範圍照第 2 節的參數表，超出就擋 |

**〔螺旋槳機〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `stall` | 數字 ≥1 | 必 | — | 80 | 公尺／秒 |
| `ceilingM` | 數字 ≥1 | 必 | — | 80 |  |
| `negGCut` | 數字 ≥0，或 `null` | 選 | `null`＝不熄火 | 80 | 秒 |

**〔俯衝機體〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `maxAngleDeg` | 度 1–90 | 必 | — | 79 |  |
| `brakeSpeed` | 數字 ≥1 | 必 | — | 79 | 公尺／秒 |
| `pullupG` | 數字 ≥1 | 必 | — | 79 |  |
| `fogRate` | 數字 0–1 | 選 | `0` | 79 |  |

**〔引擎〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 81 |  |
| `power` | 數字 ≥0 | 必 | — | 81 | 佔全部推力幾成 |
| `failPerHour` | 數字 ≥0 | 選 | `0.002` | 08、81 | 航程結算用；**補** |
| `zone` | 字串 | 選 | — | 81 | 哪一個分區壞了它就停；**補** |

**〔抓地〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `type` | `"tracked"`／`"wheeled"` | 必 | — | 42 |  |
| `climbM` | 數字 ≥0 | 必 | — | 42 |  |
| `gradeDeg` | 度 0–60 | 必 | — | 42 |  |

**〔油〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kg` | 數字 ≥0 | 必 | — | 83 |  |
| `burn` | 清單［`[數字 0–1，數字 ≥0]`］（1–） | 必 | — | 83 | 油門、每秒幾公斤 |
| `aiLeaveAt` | 數字 0–1 | 選 | `0.25` | 83 |  |

**〔電腦駕駛〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `push` | 數字 0–1 | 選 | `0` | 14 | 急轉加成填多少；和玩家的同一份力學。0＝照真實，1＝全加；**補** |

**〔膽量〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `jettisonAt` | 數字 0–1，或 `null` | 選 | `null` | 25 |  |
| `withdrawAt` | 數字 0–1，或 `null` | 選 | `null` | 25 |  |
| `dodgeTorpedo` | 真假值 | 選 | `false` | 25 |  |
| `stragglePerHour` | 數字 ≥0 | 選 | `0.01` | 08 | 航程結算用；**補** |
| `leaderLost` | 數字 1–5 | 選 | `2` | 21 | 長機沒了，投彈散布乘幾倍；**補** |

**〔可被發現〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `eye` | 數字 ≥0 | 選 | `1` | 36 |  |
| `radar` | 數字 ≥0 | 選 | `1` | 36 |  |
| `sound` | 數字 ≥0 | 選 | `1` | 36 |  |
| `light` | 數字 ≥0 | 選 | `0` | 30 |  |
| `heat` | 數字 ≥0 | 選 | `1` | 36 |  |
| `states` | 物件：姿態 → 物件：感測 → 數字 ≥0 | 選 | `{}` | 36 | 姿態乘數，如 `periscope` `surfaced` `firing`；**補** |

**〔發光〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 30 |  |
| `kind` | `"searchlight"`／`"muzzle"`／`"lamp"` | 必 | — | 30 |  |
| `radiusM` | 數字 ≥0 | 必 | — | 30 |  |
| `power` | 數字 ≥0 | 選 | `1` | 30 |  |
| `zone` | 字串 | 選 | — | 30 | 打掉就不亮 |
| `on` | 真假值 | 選 | `false` | 30 |  |

**〔感測〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"eye"`／`"radar"`／`"sonar"` | 必 | — | 35、36 | 導引頭寫在武器檔 |
| `mode` | `"passive"`／`"active"` | `sonar` 必 | — | 35 | **補** |
| `rangeM` | 數字 ≥0 | 必 | — | 36 |  |
| `arc` | 度 10–360 | 選 | `360` | 36 | 看得到的扇形總寬，正中朝前 |
| `blind` | 清單［`[度 0–360，度 0–360]`］ | 選 | `[]` | 35 | 死角［起角，止角］；0＝正前方，順時針 |
| `updateSec` | 數字 ≥0 | 選 | `0`＝每次 | 35 |  |
| `errM` | 數字 ≥0 | 選 | `0` | 35 |  |
| `errDeg` | 度 0–180 | 選 | `0` | 35 |  |
| `minAltM` | 數字 ≥0 | 選 | `0` | 35 | 雷達看得到的最低高度；**補** |
| `clutter` | 數字 ≥0 | 選 | `0` | 35 | 海浪與地面雜訊；**補** |
| `selfNoiseKn` | 數字 ≥0 | 選 | `0` | 35 | 聲納：自己多快就聽不到；**補** |
| `power` | 真假值 | 選 | 雷達、聲納 `true` | 35、52 | 停電就沒有 |
| `sunCone` | `0`，或 度 2–90 | 選 | `0`＝不受影響 | 33 | 太陽四周幾度內看不清楚 |
| `sunFactor` | 數字 0–1 | 選 | `1` | 33 |  |
| `nightFactor` | 數字 ≥0 | 選 | `1` | 30 | **補** |

**〔掛載〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `stores` | 清單［〔掛一樣〕］（1–） | 必 | — | 94 |  |
| `plus` | 清單［〔掛一樣〕］（1–） | 選 | `stores` × 加量倍率 | 94 | **補**：加量另外配 |
| `recommended` | 真假值 | 選 | `false` | — | **補**：放進推薦 |
| `text` | 語言檔代號 | 選 | — | — | **補**：掛載名稱 |
| `patterns` | 清單［〔投法〕］（1–） | 選 | `[{"id":"single","count":1,"intervalSec":0,"stations":null}]` | 94 |  |

**〔掛一樣〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `station` | 字串 | 必 | — | 94 |  |
| `store` | 跨包代號 | 必 | — | 94 |  |
| `count` | 整數 ≥1 | 必 | — | 94 |  |
| `drop` | 真假值 | 選 | `false` | 81 | 可以整個拋掉（副油箱） |

**〔投法〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 94 |  |
| `count` | 整數 ≥1，或 `"all"` | 必 | — | 94 |  |
| `intervalSec` | 數字 ≥0 | 選 | `0` | 94 |  |
| `stations` | 清單［字串］（1–），或 `null` | 選 | `null` | 94 |  |

**〔砲座〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `part` | 跨包代號 | 必 | — | 66 | 共用零件；也是武器代號，除非另寫 `weapon` |
| `weapon` | 跨包代號 | 選 | `part` | 66 | **補** |
| `zone` | 字串 | 必 | — | 50 |  |
| `crew` | `"player"`／`"auto"` | 選 | `"auto"` | 66 |  |
| `arc` | `[度 -360–360，度 -360–360]` | 選 | `hull.json` 的 | 66 | 射界［起角，止角］，以那座砲的正面為 0、順時針為正 |
| `rounds` | 整數 ≥1，或 `null` | 選 | `null`＝不會用完 | — | **補**：史實有限的彈 |
| `tubes` | 整數 ≥1 | 選 | `1` | 59 | **補**：幾管、幾聯裝 |
| `reloadSec` | 數字 ≥0 | 選 | 武器的 | — | **補** |
| `heat` | 〔發熱〕，或 `null` | 選 | `null` | 78 |  |
| `bundle` | 整數 ≥1 | 選 | `8`；`crew` 是 `"player"` 時 `1` | 66 | 電腦的自動武器，一枚代表同一座砲連續幾發；**補** |
| `clip` | 〔彈夾〕，或 `null` | 選 | `null` | 78 |  |

**〔發熱〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `perShot` | 數字 ≥0 | 必 | — | 78 |  |
| `coolPerSec` | 數字 ≥0 | 必 | — | 78 |  |
| `stopAt` | 數字 ≥0 | 必 | — | 78 |  |

**〔彈夾〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `rounds` | 整數 ≥1 | 必 | — | 78 |  |
| `reloadSec` | 數字 ≥0 | 必 | — | 78 |  |

**〔砲群〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `guns` | 整數 ≥1 | 必 | — | 67 |  |
| `salvoSec` | 數字 ≥0 | 必 | — | 67 |  |
| `spreadM` | 數字 ≥0 | 必 | — | 67 |  |
| `ceilingM` | 數字 ≥0 | 必 | — | 67 |  |

**〔反潛〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `listenM` | 數字 ≥0 | 必 | — | 87 | 聽音距離 |
| `pingM` | 數字 ≥0 | 必 | — | 87 | 回音距離 |
| `blindDeg` | 度 0–360 | 必 | — | 87 | 艦艉死角 |
| `pattern` | 整數 ≥1 | 必 | — | 87 | 一輪幾枚 |
| `total` | 整數 ≥1 | 必 | — | 87 | 總共幾枚 |
| `depths` | 清單［數字 ≥0］（1–） | 必 | — | 87 | 深度檔，公尺 |
| `loseM` | 數字 ≥0 | 必 | — | 87 | 失去接觸 |
| `againSec` | 數字 ≥0 | 必 | — | 87 | 多久再來 |
| `searchSec` | 數字 ≥0 | 選 | `600` | 87 | 搜多久放棄；**補** |

**〔射控〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `eye` | 數字 ≥0 | 選 | `1` | 62 |  |
| `radar` | 數字 ≥0，或 `null` | 選 | `null`＝沒有 | 62 |  |
| `targets` | 整數 ≥1 | 選 | `1` | 62 | 同時分打幾個目標；**補** |

**〔搭載〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `what` | 跨包代號 | 必 | — | 85 | 載什麼 |
| `count` | 整數 ≥1 | 必 | — | 85 |  |
| `order` | `"fifo"`／`"lifo"` | 選 | `"fifo"` | 85 |  |
| `parallel` | 整數 ≥1 | 選 | `1` | 85 | 一次放幾個；**補** |
| `intervalSec` | 數字 ≥0 | 必 | — | 85 | 起飛 25、跳板 6 起跳 |
| `prepSec` | 數字 ≥0 | 選 | `0` | 85 | 整備；**補** |
| `clearSec` | 數字 ≥0，或 `null` | 選 | 甲板 `40`；跳板 `null`＝不會自己清 | 85 | 前面卡住幾秒後推開；**補** |
| `exit` | `"deck"`／`"catapult"`／`"ramp"`／`"drop"` | 必 | — | 85 | **補** |
| `blocking` | 真假值 | 選 | `ramp` `true`、其餘 `false` | 85 |  |

**〔隊伍〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `members` | 整數 ≥1 | 必 | — | 18 |  |
| `spacingM` | 數字 ≥0 | 必 | — | 18 |  |
| `pinnedAt` | 數字 0–1 | 必 | — | 18 |  |

**〔座位樣式〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `seat` | `"air"`／`"sub"`／`"ship"`／`"tank"`／`"bomber"`／`"infantry"` | 必 | — | 74 |  |
| `preset` | 代號 | 必 | — | 74 | 0-5c 的座位檔代號 |
| `sight` | 代號 | 選 | 那個預設的 | 74 | 瞄準具樣式；**補** |
| `eye` | 字串 | 選 | `"eye"` | 74 | 眼睛的節點名；**補** |
| `takeover` | 真假值 | 選 | `false` | 74 | 可不可以中途坐進去；**補** |

**〔外觀〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `base` | 代號 | 選 | 模型的 | — |  |
| `paint` | 代號 | 選 | 塗裝的 | — |  |
| `decals` | 清單［代號］ | 選 | `[]` | — |  |

**〔單位效果〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `engine` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `wake` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `crash` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `breakup` | 效果編號 | 選 | 那一類的預設 | 97 |  |

**〔出處〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `field` | 字串 | 必 | — | 12 | 路徑 |
| `url` | 字串 | 必 | — | 12 |  |

**〔武器〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 跨包代號 | 必 | — | — |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `class` | `"gun"`／`"bomb"`／`"rocket"`／`"missile"`／`"torpedo"`／`"depth"`／`"shell"`／`"flak"`／`"store"` | 必 | — | 59 | `store`＝副油箱、任務物件；**補** |
| `damage` | 〔傷害〕，或 `null` | 會傷人必 | `null` | 50 |  |
| `chargeKg` | 數字 ≥0 | 必 | — | 97 |  |
| `massKg` | 數字 ≥0 | 選 | — | 97 |  |
| `calMm` | 數字 ≥0 | `gun` `shell` `flak` 必 | — | 97 | **補**：開火事件要用 |
| `speed` | 數字 ≥1 | 會飛的必 | — | — | 初速或航速，公尺／秒；**補** |
| `rpm` | 數字 ≥0 | 連發的必 | — | — | **補** |
| `reloadSec` | 數字 ≥0 | 單發的必 | — | — | **補** |
| `dye` | 代號 | 選 | — | 62 |  |
| `smokeColor` | `"black"`／`"white"` | 選 | `"white"` | 38 |  |
| `fx` | 〔武器效果〕 | 選 | `{}` | 97 |  |
| `release` | 〔投放條件〕，或 `null` | 選 | `null`＝不限 | 58 |  |
| `signatureDive` | 〔標準俯衝〕，或 `null` | 選 | `null` | 58 |  |
| `lock` | 〔鎖定〕，或 `null` | 選 | `null`＝不用鎖 | 61 | 欄位照 0-5a 第 12 題；**補** |
| `guidance` | `"ir"`／`"radar"`／`"semi"`／`"antiship"`／`"ground"`／`"coord"`／`"wire"`／`"acoustic"`／`"none"`，或 〔導引〕，或 `null` | 選 | `null` | 61 | **補**：只寫一個字＝`{"type":…}` |
| `flight` | 〔飛行〕，或 `null` | 有導引必 | `null` | 61 | **補** |
| `fuzeSpec` | 〔飛彈引信〕，或 `null` | 選 | `null` | 64 | **補** |
| `dragK` | 數字 ≥0 | 選 | `0` | — | 彈的阻力（×速度²）；**補** |
| `sides` | 清單［`"near"`／`"port"`／`"starboard"`／`"alternate"`］ | 選 | `[]` | — |  |
| `wrap` | 〔繞行〕，或 `null` | 選 | `null` | — |  |
| `steer` | 真假值 | 選 | `false` | 61 |  |
| `nearMiss` | 〔近失〕，或 `null` | 選 | `null` | 56 |  |
| `multi` | 〔多發分配〕，或 `null` | 選 | `null`＝一次一個 | 61 | **補**：一次鎖好幾個目標 |
| `floorM` | 數字 ≥0 | 選 | `0` | 65 | **補**：目標低於幾公尺就打不到 |
| `lowAlt` | 〔低空變弱〕，或 `null` | 選 | `null` | 65 | **補** |
| `fuze` | 〔引信〕 | 選 | `{"kind":"contact"}` | 64 |  |
| `depth` | 清單［數字 ≥0］ | 選 | `[]` | 59 | 魚雷、深水炸彈的深度檔 |
| `armM` | 數字 ≥0 | 選 | `0` | 59 |  |
| `reliability` | 〔可靠度〕 | 選 | `{"depthErrorM":0,"premature":0,"dudByAngle":[],"jam":0}` | 60 |  |
| `salvo` | 〔齊射〕，或 `null` | 選 | `null`＝單發 | 62 |  |
| `dispersion` | 〔散布〕 | 選 | `{"rangeFrac":0,"deflFrac":0}` | 62 |  |
| `spotting` | 數字 0–1 | 選 | `1` | 62 |  |
| `ammo` | 清單［〔彈種〕］ | 選 | `[]`＝只有一種 | 63 |  |
| `variants` | 物件：代號 → 任意 | 選 | `{}` | 09 |  |
| `sources` | 清單［〔出處〕］ | 必 | — | 12 |  |
| `assumed` | 清單［字串］ | 必 | — | 12 |  |

**〔多發分配〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `count` | 整數 ≥2 | 必 | — | 61 | 一次鎖幾個 |
| `spread` | `"targets"`／`"cells"` | 選 | `"targets"` | 61 | 一枚一個目標，或照落點表打同一艘的不同格 |

**〔低空變弱〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `belowM` | 數字 ≥0 | 必 | — | 65 | 目標低於幾公尺 |
| `factor` | 數字 0–1 | 必 | — | 65 | 命中剩幾成 |

**〔傷害〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"pierce"`／`"blast"`／`"frag"`／`"underwater"`／`"burn"`／`"ram"` | 必 | — | 50、68 |  |
| `power` | 數字 ≥0 | 必 | — | 50 |  |
| `radiusM` | 數字 ≥0 | 選 | 照 `chargeKg` 算 | 50 | 有效半徑；**補** |
| `holeM2` | 數字 ≥0 | 選 | `0` | 50 | 水下破口，平方公尺；**補** |
| `igniteP` | 數字 0–1 | 選 | `0` | 69 | 起火機率；**補** |

**〔武器效果〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `launch` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `trail` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `burst` | 效果編號 | 選 | 那一類的預設 | 97 |  |
| `dud` | 效果編號 | 選 | 那一類的預設 | 97 |  |

**〔鎖定〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kinds` | 清單［`"ship"`／`"air"`／`"vehicle"`／`"fixed"`／`"squad"`／`"sub"`］（1–） | 必 | — | 61 |  |
| `minM` | 數字 ≥0 | 選 | `0` | 61 |  |
| `maxM` | 數字 ≥1 | 必 | — | 61 |  |
| `coneDeg` | 度 5–180 | 必 | — | 61 | 離機頭幾度以內，單邊 |
| `timeSec` | 數字 ≥0 | 必 | — | 61 |  |
| `keepDeg` | 度 5–180 | 選 | `coneDeg` × 1.3，最多 180 | 61 | 超過幾度脫鎖，單邊 |
| `needSight` | 真假值 | 選 | `true` | 61 |  |
| `parts` | 真假值 | 選 | `false` | 61 | 能指定部位 |
| `after` | `"auto"`／`"hold"` | 選 | `"auto"` | 61 |  |

**〔導引〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `type` | `"ir"`／`"radar"`／`"semi"`／`"antiship"`／`"ground"`／`"coord"`／`"wire"`／`"acoustic"`／`"none"` | 必 | — | 61 |  |
| `fovDeg` | 度 5–180 | 選 | `68.8` | 61 | 導引頭看得到離正前方幾度以內，單邊 |
| `n` | 數字 ≥0 | 選 | `4` | 61 | 比例導引係數 |
| `maxG` | 數字 ≥0 | 選 | `20` | 61 |  |
| `maskSec` | 數字 ≥0 | 選 | `0` | 61 |  |
| `relock` | 真假值 | 選 | `false` | 61 |  |
| `decoyClass` | `"flare"`／`"chaff"`／`"noise"` | 選 | — | 61 |  |
| `decoyResist` | 數字 0–1 | 選 | `0` | 61 |  |
| `beamSec` | 數字 ≥0 | 選 | — | 61 |  |
| `beamMinM` | 數字 ≥0 | 選 | — | 61 |  |
| `channels` | 整數 ≥1，或 `null` | 選 | `null`＝不限 | 61 | 這一種武器同時幾枚；和兵器的 `guideChannels` 兩道都要過 |

**〔飛行〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `thrust` | 數字 ≥0 | 必 | — | 61 |  |
| `burnSec` | 數字 ≥0，或 `null` | 選 | `null`＝到最高速 | 61 |  |
| `maxSpeed` | 數字 ≥0，或 `null` | 選 | `null`＝看阻力 | 61 |  |
| `dragK` | 數字 ≥0 | 選 | `0` | 61 |  |
| `lifeSec` | 數字 ≥0 | 選 | `maxM` ÷ 速度 × 1.5 | 61 |  |
| `minSpeed` | 數字 ≥0 | 選 | `0` | 61 |  |
| `dropSec` | 數字 ≥0 | 選 | `0` | 61 |  |
| `cruiseAltM` | 數字 ≥0，或 `null` | 選 | `null`＝直飛 | 61 |  |
| `terminalM` | 數字 ≥0 | 選 | — | 61 |  |
| `terminalAltM` | 數字 ≥0 | 選 | — | 61 |  |
| `popup` | 〔末段爬高〕，或 `null` | 選 | `null` | 61 |  |

**〔末段爬高〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `altM` | 數字 ≥0 | 必 | — | 61 |  |
| `atM` | 數字 ≥0 | 必 | — | 61 |  |

**〔飛彈引信〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `proxM` | 數字 ≥0 | 選 | `0`＝要碰到 | 64 |  |
| `armSec` | 數字 ≥0 | 選 | `0` | 64 |  |
| `hp` | 數字 ≥0，或 `null` | 選 | `null`＝打不掉 | 61 |  |
| `signature` | 物件：代號 → 數字 ≥0 | 選 | `{}` | 36 |  |

**〔投放條件〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `minM` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `maxM` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `maxSpeed` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `dive` | `[度 0–90，度 0–90]` | 選 | 不限 | 58 | 俯角［最小，最大］ |
| `minDepthM` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `minRangeM` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `maxRangeM` | 數字 ≥0 | 選 | 不限 | 58 |  |
| `onFail` | `"blocked"`／`"dud"`／`"stuck"`／`"wide"` | 選 | `"blocked"` | 58 | **補**：四種失敗 |

**〔標準俯衝〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `minDeg` | 度 0–90 | 必 | — | 58 | 投彈前 5 秒內最大的俯角 |
| `maxM` | 數字 ≥0 | 必 | — | 58 |  |
| `minM` | 數字 ≥0 | 選 | `0` | 58 |  |
| `missMaxM` | 數字 ≥0 | 選 | `30` | 58 |  |

**〔繞行〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `extraM` | 數字 ≥0 | 必 | — | — |  |
| `minRangeM` | 數字 ≥0 | 必 | — | — |  |

**〔近失〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `withinM` | 數字 ≥0 | 必 | — | 56 |  |
| `torpedoFrac` | 數字 0–1 | 必 | — | 56 |  |

**〔引信〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"contact"`／`"proximity"`／`"time"`／`"depth"`／`"capsize"`／`"magnetic"` | 選 | `"contact"` | 64 |  |
| `m` | 數字 ≥0 | 選 | — | 64 | 定深多深、高射砲彈近炸多近；導引飛彈寫在 `fuzeSpec` |
| `sec` | 數字 ≥0 | 選 | `0` | 64 | 延遲或定時 |

**〔可靠度〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `depthErrorM` | 數字 ≥0 | 選 | `0` | 60 |  |
| `premature` | 數字 0–1 | 選 | `0` | 60 |  |
| `dudByAngle` | 清單［`[度 0–90，數字 0–1]`］ | 選 | `[]` | 60 | 離垂直幾度、不爆的機率 |
| `jam` | 數字 0–1 | 選 | `0` | 60 |  |

**〔齊射〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `guns` | 整數 ≥1 | 必 | — | 62 |  |
| `intervalSec` | 數字 ≥0 | 選 | `0` | 62 |  |

**〔散布〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `rangeFrac` | 數字 ≥0 | 選 | `0` | 62 |  |
| `deflFrac` | 數字 ≥0 | 選 | `0` | 62 |  |

**〔彈種〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 63 |  |
| `kind` | `"he"`／`"ap"`／`"illum"`／`"aa"`／`"smoke"` | 選 | `"he"` | 63 |  |
| `pen` | 清單［`[數字 ≥0，數字 ≥0]`］（1–），或 `null` | 選 | `null`＝不看裝甲 | 63 | 距離、毫米；命中時照飛行距離內插成 `penMm` |
| `armMinMm` | 數字 ≥0 | 選 | `0` | 63 |  |
| `guidance` | `"coord"`，或 `null` | 選 | `null` | 27 |  |
| `chargeKg` | 數字 ≥0 | 選 | 武器的 | 97 |  |
| `damage` | 〔傷害〕 | 選 | 武器的 | 63 |  |
| `fx` | 〔武器效果〕 | 選 | 武器的 | 97 |  |

**〔船體〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 跨包代號 | 必 | — | 50 |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `from` | 〔來源雜湊〕 | 必 | — | — | 自動；和模型比對用；**補** |
| `generated` | 字串 | 選 | — | — | 「自動產生」那一句 |
| `size` | 〔外框〕 | 必 | — | — | 整個模型的外框 |
| `zones` | 清單［〔分區〕］（1–） | 必 | — | 50 |  |
| `joints` | 物件：節點 → 〔關節〕 | 選 | `{}` | 65 | 會轉的零件 |
| `muzzles` | 物件：名稱 → 〔砲口〕 | 選 | `{}` | 65 |  |
| `stations` | 物件：名稱 → 〔掛點〕 | 選 | `{}` | 58 | 來源檔裡叫 `hardpoints` |
| `mounts` | 清單［〔砲座位置〕］ | 選 | `[]` | 65 |  |
| `layout` | 物件：代號 → 任意 | 選 | `{}` | 85 | 甲板高度、停機位、起飛點、跳板 |
| `points` | 物件：名稱 → 〔點〕 | 選 | `{}` | 97 |  |
| `chunks` | 物件：名稱 → 〔分塊〕 | 選 | `{}` | 97 |  |
| `eyes` | 物件：名稱 → 〔標記〕 | 選 | `{}` | 74 | 座位眼睛 |
| `marks` | 物件：名稱 → 〔標記〕 | 選 | `{}` | — | 標誌貼在哪 |
| `kits` | 物件：名稱 → 〔標記〕 | 選 | `{}` | — | 現代化套件裝在哪 |
| `cuts` | 物件：切面名稱 → 〔切面〕 | 船、飛機必 | `{}` | 72 | 名稱 → 位置 |
| `outline` | 〔船形〕 | 船必 | — | — | 粗船形，給命中與擋視線用 |
| `aimCells` | 〔落點表〕 | 船必 | 那一段最大一艙的中央 | 56 |  |
| `aimScatterM` | 數字 ≥0 | 選 | `6`；艙短的船縮小 | 56 |  |

**〔外框〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `lo` | `[數字，數字，數字]` | 必 | — | — |  |
| `hi` | `[數字，數字，數字]` | 必 | — | — |  |

**〔來源雜湊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `zonesSrc` | 字串 | 必 | — | — |  |
| `params` | 字串 | 必 | — | — |  |
| `zoneList` | 字串 | 必 | — | — |  |

**〔分區〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `zone` | 字串 | 必 | — | 50 |  |
| `kind` | 代號 | 必 | — | 97 | 哪一種分區（`turret` `aa` `magazine` `engine` `rudder` `bridge` `hangar` `flightdeck` `wing` `track`…），效果預設查它；**補** |
| `shape` | `"box"`／`"sphere"`／`"capsule"`／`"section"` | 必 | — | — |  |
| `at` | `[數字，數字，數字]` | 必 | — | — | 右、上、前後，公尺 |
| `size` | `[數字 ≥0，數字 ≥0，數字 ≥0]` | `box` 必 | — | — | 寬、高、長 |
| `r` | 數字 ≥0 | `sphere`、`capsule` 必 | — | — | 半徑 |
| `to` | `[數字，數字，數字]` | `capsule` 必 | — | — | 另一端 |
| `z0` | 數字 | `section` 必 | — | — | 前後範圍，負＝船頭 |
| `z1` | 數字 | `section` 必 | — | — |  |
| `y0` | 數字 | 選 | — | — | 上下範圍 |
| `y1` | 數字 | 選 | — | — |  |
| `hp` | 數字 ≥0 | 必 | — | 50 |  |
| `effects` | 清單［任意］ | 選 | `[]` | 50、70 |  |
| `recoverSec` | 數字 ≥0 | 選 | `0` | 50 |  |
| `suppress` | 數字 ≥0，或 `null` | 選 | `null`＝不會暫時失效 | 52 | 吃多少傷害就暫時失效 |
| `armorMm` | 數字 ≥0，或 〔各面裝甲〕 | 選 | `0` | 63 | **補**：可以分面 |
| `needsPower` | 真假值 | 選 | `false` | 52 |  |
| `fire` | 數字 0–1 | 選 | `0` | 69 |  |
| `repairSec` | 數字 ≥0，或 `null` | 選 | `null`＝不能搶修 | 69 |  |
| `fuel` | 數字 ≥0 | 選 | `0` | 53 | 平時的可燃物 |
| `manual` | 真假值 | 選 | `false` | — | 位置是手填的 |
| `whenState` | 清單［〔狀態弱點〕］ | 選 | `[]` | 53 |  |
| `mat` | `"steel"`／`"wood"`／`"concrete"`／`"sand"`／`"coral"`／`"soil"`／`"mud"`／`"rock"`／`"grass"`／`"fuel"` | 選 | `"steel"` | 97 |  |
| `fx` | 〔分區效果〕 | 選 | 那一種分區的預設 | 97 |  |
| `parent` | 字串，或 `null` | 選 | `null` | 50 |  |

**〔各面裝甲〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `front` | 數字 ≥0 | 必 | — | 63 |  |
| `side` | 數字 ≥0 | 必 | — | 63 |  |
| `rear` | 數字 ≥0 | 必 | — | 63 |  |
| `top` | 數字 ≥0 | 必 | — | 63 |  |

**〔狀態弱點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `if` | 物件：代號 → 任意 | 必 | — | 53 |  |
| `fuel` | 數字 ≥0 | 選 | `0` | 53 |  |
| `chain` | 清單［字串］ | 選 | `[]` | 53 |  |
| `delaySec` | `[數字 ≥0，數字 ≥0]` | 選 | `[20,60]` | 53 |  |

**〔分區效果〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `suppressed` | 清單［〔演哪個〕］ | 選 | 預設 | 97 |  |
| `destroyed` | 清單［〔演哪個〕］ | 選 | 預設 | 97 |  |
| `chain` | 清單［〔演哪個〕］ | 選 | 預設 | 97 |  |
| `chunks` | 字串，或 `null` | 選 | `null` | 97 |  |

**〔演哪個〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 效果編號 | 必 | — | 97 |  |
| `at` | 字串，或 清單［字串］（1–） | 選 | 這一區的第一個點 | 97 |  |
| `chargeKg` | 數字 ≥0 | 選 | 模擬的 | 97 |  |
| `delaySec` | 數字 ≥0，或 `[數字 ≥0，數字 ≥0]` | 選 | `0` | 97 |  |
| `sec` | 數字 ≥0，或 `null` | 選 | 效果自己的 | 97 |  |

**〔關節〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `parent` | 字串 | 選 | — | — | 裝在哪一個會轉的零件上 |
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `axis` | `[數字，數字，數字]` | 必 | — | — | 轉軸方向 |
| `min` | 弧度 | 必 | — | — | 繞 Y 軸的，正＝向左 |
| `max` | 弧度 | 必 | — | — |  |
| `rate` | 弧度／秒 ≥0 | 選 | — | — |  |
| `base` | 弧度 | 選 | `0` | — | 模型裡原來朝哪 |

**〔砲口〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `joint` | 字串 | 選 | — | — | 跟著哪一個零件轉 |
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `dir` | `[數字，數字，數字]` | 選 | 朝前 | — | 方向向量 |

**〔掛點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `dir` | `[數字，數字，數字]` | 選 | 朝前 | — | 方向向量 |
| `kinds` | 清單［代號］ | 選 | 不限 | 94 | 收哪幾種 |
| `maxKg` | 數字 ≥0 | 選 | 不限 | 94 | 能掛多重 |

**〔標記〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `dir` | `[數字，數字，數字]` | 選 | 朝前 | — | 方向向量 |
| `up` | `[數字，數字，數字]` | 選 | 朝上 | — | 只有標誌用 |
| `size` | 數字 ≥0 | 選 | — | — | 只有標誌用，公尺 |

**〔切面〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `axis` | `"x"`／`"y"`／`"z"` | 必 | — | 72 | 垂直於哪一軸 |
| `at` | 數字 | 必 | — | 72 | 在那一軸的哪裡 |

**〔船形〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `levels` | 清單［數字］（2–） | 必 | — | — | 幾個高度 |
| `rows` | 清單［清單［數字］（3–）］（2–） | 必 | — | — | 每一站：前後位置、甲板高、龍骨高、各高度的半寬 |

**〔砲座位置〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | 65 |  |
| `part` | 跨包代號；同一包可以省包名 | 必 | — | 65 |  |
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `yaw` | 弧度 -6.3–6.3 | 必 | — | — | 朝哪：0＝艏，正＝向左 |
| `arc` | `[弧度 -6.3–6.3，弧度 -6.3–6.3]`，或 `null` | 必 | — | — | 射界［最小，最大］，從 `yaw` 算，正＝向左；`null`＝不限 |
| `elev` | `[弧度 -1.6–1.6，弧度 -1.6–1.6]` | 選 | 有俯仰關節的用 `joints`；沒有的 `[-0.09, 1.48]` | — | 仰角上下限 |
| `zone` | 字串，或 `null` | 必 | — | 50 |  |
| `magazine` | 字串，或 `null` | 選 | — | 55 | 吃哪一個彈藥庫分區 |
| `muzzles` | 清單［任意］ | 選 | `[]` | — | 砲口名稱，或相對砲座的位置 |

**〔點〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `at` | `[數字，數字，數字]` | 必 | — | 97 |  |
| `dir` | `[數字，數字，數字]` | 選 | 朝上 | 97 |  |
| `sizeM` | 數字 ≥0 | 必 | — | 97 |  |
| `zone` | 字串，或 `null` | 必 | — | 97 |  |

**〔分塊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `zone` | 字串 | 必 | — | 97 |  |
| `nodes` | 清單［字串］（1–） | 必 | — | 97 |  |
| `lo` | `[數字，數字，數字]` | 必 | — | — | 外框 |
| `hi` | `[數字，數字，數字]` | 必 | — | — |  |
| `pivot` | `[數字，數字，數字]` | 選 | — | — | 倒塌的支點 |
| `fall` | `[數字，數字，數字]` | 選 | — | — | 往哪倒 |

**〔落點表〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `bow` | 清單［數字］（1–） | 必 | — | 56 |  |
| `mid` | 清單［數字］（1–） | 必 | — | 56 |  |
| `stern` | 清單［數字］（1–） | 必 | — | 56 |  |

**〔沉沒檔〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 跨包代號 | 必 | — | 54 |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `from` | 〔沉沒來源〕 | 必 | — | 54 |  |
| `generated` | 字串 | 選 | — | — | 「自動產生」那一句 |
| `estimated` | 清單［字串］ | 必 | — | — | 哪幾格是推估的 |
| `lengthM` | 數字 ≥1 | 必 | — | 54 |  |
| `z0` | 數字 | 必 | — | 54 | 船頭 |
| `z1` | 數字 | 必 | — | 54 | 船尾 |
| `beamWlM` | 數字 ≥1 | 必 | — | 54 | 水線寬 |
| `draftM` | 數字 ≥0.1 | 必 | — | 54 | 0-5a 叫 `draft` |
| `massT` | 數字 ≥1 | 必 | — | 54 | 排水量，噸 |
| `gmM` | 數字 ≥0 | 必 | — | 54 | 定傾中心高 |
| `rollSec` | 數字 ≥1 | 必 | — | 54 | 橫搖週期 |
| `levels` | 清單［數字］（2–） | 必 | — | 54 | `half` 量在哪幾個高度 |
| `stations` | 清單［〔剖面〕］（3–） | 必 | — | 54 | 從船頭排到船尾 |
| `compartments` | 清單［〔艙〕］（1–） | 必 | — | 54 |  |
| `cuts` | 清單［數字］（3–） | 必 | — | 54 | 可以斷在哪；和 `hull.json` 的 `cuts` 同一組數字 |
| `segments` | 清單［〔船段〕］ | 必 | — | 54 | 斷開後的幾段 |
| `weights` | 清單［〔重量〕］（1–） | 必 | — | 54 |  |
| `spotWeights` | 清單［〔集中重量〕］ | 選 | `[]` | 54 |  |
| `turrets` | 清單［〔砲塔重量〕］ | 選 | `[]` | 54 |  |
| `magazines` | 清單［〔彈藥庫〕］ | 必 | — | 55 |  |
| `tanks` | 清單［〔油槽〕］ | 選 | `[]` | 73 |  |
| `openings` | 物件：艙，或 `*`＝全部 → 清單［任意］ | 必 | — | 54 | 開口：每個艙有哪些 |
| `deckMap` | 〔甲板高度圖〕 | 必 | — | 54 |  |
| `clockScale` | 數字 ≥0.01 | 必 | — | 54 |  |
| `counterFloodMaxM3` | 數字 ≥0 | 必 | — | 54 |  |
| `innerBreach` | 數字 0–1 | 必 | — | 54 |  |
| `magazine` | 〔引爆〕 | 選 | 見第 26 題 | 55 |  |
| `burnPumpSec` | 數字 ≥0 | 選 | `0` | 54 |  |
| `classify` | 物件：代號 → 任意 | 選 | `{}` | 56 |  |
| `floodT` | 數字 ≥1 | 必 | — | 54 | 進水超過幾噸＋甲板入水＝沉沒中；**補** |
| `capsizeDeg` | 度 1–90 | 選 | `35` | 54 | **補** |
| `holdSec` | 數字 ≥0 | 選 | `3` | 54 | 連續幾秒才算；**補** |
| `physics` | 物件：代號 → 任意 | 選 | `{}` | 54 | 那一艘自己的物理數字，名稱照搬 |
| `knobs` | 物件：代號 → 數字 | 選 | `{}` | 54 |  |
| `cases` | 任意 | 選 | `{}` | — | 試沉的情境 |

**〔沉沒來源〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `kind` | `"own"`／`"generic"` | 必 | — | — | 專屬或通用分艙 |
| `hash` | 字串 | 必 | — | — |  |

**〔剖面〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `z` | 數字 | 必 | — | 54 | 前後位置 |
| `deck` | 數字 ≥0 | 必 | — | — | 甲板半寬 |
| `wl` | 數字 ≥0 | 必 | — | — | 水線半寬 |
| `deckY` | 數字 | 必 | — | — | 甲板高 |
| `keelY` | 數字 | 必 | — | — | 龍骨高 |
| `flat` | 數字 ≥0 | 選 | `0` | — | 平底半寬 |
| `n` | 數字 ≥0 | 選 | `2` | — | 船底多方 |
| `half` | 清單［數字 ≥0］ | 選 | — | — | `levels` 每個高度的半寬 |

**〔艙〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | 54 |  |
| `name` | 字串 | 選 | 同 `id` | — |  |
| `z0` | 數字 | 必 | — | — | 前後起點 |
| `z1` | 數字 | 必 | — | — | 前後終點 |
| `side` | `"C"`／`"P"`／`"S"` | 必 | — | 54 | 中、左舷、右舷 |
| `y0` | 數字 | 必 | — | — | 下 |
| `y1` | 數字 | 必 | — | — | 上 |
| `volM3` | 數字 ≥0 | 必 | — | 54 | 容積 |
| `perm` | 數字 0–1 | 必 | — | 54 | 灌得進幾成 |
| `xM` | 數字 | 必 | — | 54 | 中心離中線幾公尺，正＝右 |
| `capT` | 數字 ≥0 | 必 | — | 54 | 灌滿幾噸 |
| `to` | 清單［字串］ | 必 | — | 54 | 和哪幾艙相鄰；兩邊有一邊寫就算 |

**〔船段〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | — |  |
| `z0` | 數字 | 必 | — | — |  |
| `z1` | 數字 | 必 | — | — |  |

**〔重量〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `z0` | 數字 | 必 | — | 54 |  |
| `z1` | 數字 | 必 | — | — |  |
| `tons` | 數字 ≥0 | 必 | — | 54 |  |

**〔集中重量〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `z` | 數字 | 必 | — | 54 |  |
| `tons` | 數字 ≥0 | 必 | — | 54 |  |

**〔砲塔重量〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | — |  |
| `at` | `[數字，數字，數字]` | 必 | — | — |  |
| `tons` | 數字 ≥0 | 必 | — | 54 |  |
| `r` | 數字 ≥0 | 必 | — | — | 半徑 |

**〔彈藥庫〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | 55 | 和一個艙同名 |
| `z0` | 數字 | 必 | — | — |  |
| `z1` | 數字 | 必 | — | — |  |
| `turret` | 字串，或 `null` | 必 | — | 55 | 哪一座砲塔的；`null`＝炸彈庫這類 |
| `tons` | 數字 ≥0 | 必 | — | 55 | 彈藥幾噸 |
| `kind` | 字串 | 選 | `"shell"` | 55 |  |

**〔油槽〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 字串 | 必 | — | 73 |  |
| `z0` | 數字 | 必 | — | — |  |
| `z1` | 數字 | 必 | — | — |  |
| `side` | `"C"`／`"P"`／`"S"` | 選 | `"C"` | — |  |
| `tons` | 數字 ≥0 | 必 | — | 73 |  |
| `kind` | 字串 | 選 | `"fuel"` | 73 |  |

**〔甲板高度圖〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `cellM` | 數字 ≥0.1 | 必 | — | 54 | 一格幾公尺 |
| `x0` | 數字 | 必 | — | — |  |
| `z0` | 數字 | 必 | — | — | 左前角 |
| `nx` | 整數 ≥1 | 必 | — | — |  |
| `nz` | 整數 ≥1 | 必 | — | — |  |
| `y` | 清單［清單［數字，或 `null`］］ | 必 | — | 54 | 一排一排由前到後；沒東西的格是 `null` |

**〔地形檔〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 96 |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `latLon` | `[度 -90–90，度 -180–180]` | 必 | — | 33 | 北緯、東經 |
| `radiusM` | 數字 ≥1 | 必 | — | 96 |  |
| `tides` | 物件：代號 → 數字 | 選 | `{}` | 40 |  |
| `height` | 清單［〔高度塊〕］（1–） | 必 | — | 96 |  |
| `groundM` | 數字 ≥1 | 必 | — | 42 | `ground.png` 一格幾公尺 |
| `ground` | 清單［〔地面種類〕］（1–） | 必 | — | 42 | 順序＝圖上的號碼 |
| `outer` | 〔外圈〕，或 `null` | 選 | `null` | 96 | **補**：場景外圍的粗地形 |
| `props` | 清單［〔建物〕］ | 選 | `[]` | 46 |  |
| `zones` | 清單［〔標籤區〕］ | 選 | `[]` | 45 |  |
| `from` | 字串 | 必 | — | — | 來源雜湊 |

**〔外圈〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `radiusM` | 數字 ≥1 | 必 | — | 96 | 從原點算，大於細地形的 `radiusM`；最多 60000 |
| `height` | 〔高度塊〕 | 必 | — | 96 | 一塊，`stepM` 60–250 |
| `cover` | 代號 | 選 | 那個場景的底色 | 96 | 遠處的地面貼圖 |

**〔高度塊〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 96 |  |
| `at` | `[數字，數字]` | 必 | — | — | 西南角 |
| `stepM` | 數字 ≥0.5 | 必 | — | 96 |  |
| `nx` | 整數 ≥2 | 必 | — | 96 |  |
| `ny` | 整數 ≥2 | 必 | — | 96 |  |
| `offset` | 整數 ≥0 | 必 | — | — | 在 `height.bin` 的第幾個位元組 |
| `bytes` | 整數 ≥1 | 必 | — | — |  |
| `scaleM` | 數字 ≥0.001 | 選 | `0.05` | 96 | 一個整數幾公尺 |
| `baseM` | 數字 | 選 | `0` | 96 |  |

**〔地面種類〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 42 |  |
| `speed` | 數字 0–1，或 〔兩種輪子〕 | 選 | `1` | 42 |  |
| `sinkRate` | 數字 ≥0 | 選 | `0` | 42 |  |
| `bog` | 〔陷住〕，或 `null` | 選 | `null` | 42 |  |
| `throwTrack` | 度／秒 ≥2，或 `null` | 選 | `null` | 42 | 轉得比這個快會脫履帶 |
| `mat` | `"sand"`／`"coral"`／`"soil"`／`"mud"`／`"rock"`／`"grass"`／`"concrete"` | 選 | `"soil"` | 97 |  |

**〔兩種輪子〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `tracked` | 數字 0–1 | 必 | — | 42 |  |
| `wheeled` | 數字 0–1 | 必 | — | 42 |  |

**〔陷住〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `afterSec` | 數字 ≥0 | 必 | — | 42 | 停多久會陷 |
| `freeSec` | 數字 ≥0 | 必 | — | 42 | 按住倒車多久脫身 |

**〔建物〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 46 |  |
| `part` | 跨包代號 | 必 | — | 46 |  |
| `at` | `[數字，數字]` | 必 | — | 46 |  |
| `hdg` | 度 0–360 | 選 | `0` | — |  |
| `heightM` | 數字 ≥0 | 選 | 模型的 | 46 |  |
| `collide` | `"none"`／`"box"`／`"line"` | 選 | `"box"` | 46 |  |
| `hp` | 數字 ≥0，或 `null` | 選 | `null`＝打不壞 | 50 |  |
| `mat` | `"steel"`／`"wood"`／`"concrete"`／`"soil"` | 選 | `"concrete"` | 97 | **補** |
| `tag` | 代號，或 `null` | 選 | `null` | 45 |  |

**〔標籤區〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 45 |  |
| `poly` | 清單［`[數字，數字]`］（3–） | 必 | — | 45 | ［東，北］公尺，至少三點，自動接回第一點；邊不可以交叉 |
| `tag` | `"military"`／`"industry"`／`"civil"`／`"forbidden"`／`"noburn"` | 必 | — | 45 |  |

**〔接點檔〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `schema` | 整數 ≥1 | 必 | — | 96 |  |
| `frozen` | 真假值 | 選 | `false` | 96 |  |
| `anchors` | 物件：接點名 → 〔接點〕 | 必 | — | 96 |  |
| `sets` | 物件：集合名 → 清單［字串］（1–） | 選 | `{}` | 96 |  |

**〔玩法零件〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | `"strike"`／`"air"`／`"sub"`／`"gunnery"`／`"landing"`／`"bombing"`／`"armor"` | 必 | — | — |  |
| `schema` | 整數 ≥1 | 必 | — | — | **補** |
| `seats` | 清單［代號］（1–） | 必 | — | 74 |  |
| `needs` | 清單［`"sea"`／`"land"`／`"sky"`］ | 選 | `[]` | — |  |
| `conditions` | 清單［代號，或 〔組合條件〕］（1–） | 必 | — | 05 |  |
| `passRule` | 〔近身規則〕，或 `null` | 選 | `null` | 57 |  |
| `chainRule` | 〔穿串規則〕 | 選 | `{"inM":800,"outM":1500}` | 57 | **補**：打飛機的一趟 |
| `afterWinSec` | 數字 ≥0 | 選 | `0` | — | 贏了以後還能打幾秒；`strike` 寫 `90` |
| `highlight` | 〔招牌瞬間〕 | 必 | — | — |  |
| `second` | 〔招牌瞬間〕 | 必 | — | — |  |
| `nextContact` | 清單［代號］（1–） | 必 | — | — | 規定 24 |
| `onPlayerLost` | 〔玩家沒了〕 | 選 | `{"do":"end"}` | 06 | 產生器先填的 |
| `score` | 〔分數〕 | 選 | `packs/common/rules/score.json` | — | **補**：只寫和共用不同的 |

**〔分數〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `win` | 數字 ≥0 | 選 | `1000` | — |  |
| `star` | 數字 ≥0 | 選 | `500` | — | 每顆 |
| `time` | 數字 ≥0 | 選 | `500` | — | 省時間最多 |
| `timeRampage` | 數字 ≥0 | 選 | `1000` | — |  |
| `streakFrom` | 整數 ≥2 | 選 | `3` | — | 連殺從第幾個起 |
| `streakEach` | 數字 ≥0 | 選 | `50` | — |  |
| `closePass` | 數字 ≥0 | 選 | `100` | — | 無雙每一趟近身命中 |
| `standardAmmo` | 數字 ≥1 | 選 | `1.1` | — | 選標準的倍率；補給過就不給 |
| `x3` | 數字 ≥1 | 選 | `1.2` | — | 3 倍的倍率 |

**〔組合條件〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | 05 |  |
| `params` | 清單［代號］ | 選 | `[]` | 05 |  |
| `as` | 任意 | 必 | — | 05 | 已有條件組成，`"$參數"` 代入 |

**〔穿串規則〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `inM` | 數字 ≥1 | 選 | `800` | 57 |  |
| `outM` | 數字 ≥1 | 選 | `1500` | 57 |  |

**〔替換表〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | 代號 | 必 | — | — | 戰役檔的名字 |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `on` | 真假值 | 選 | `false` | — |  |
| `text` | 物件：語言檔代號 → 字串 | 選 | `{}` | — |  |
| `livery` | 物件：分隊或角色 → 代號 | 選 | `{}` | — |  |
| `units` | 物件：原來的兵器 → 跨包代號 | 選 | `{}` | — |  |
| `terrain` | 物件：原來的場景 → 代號 | 選 | `{}` | — |  |
| `anchors` | 物件：原來的接點 → 字串 | 選 | `{}` | — |  |

**〔武器量〕**

| 格 | 型別 | 必填 | 預設 | 能力 | 說明 |
|---|---|---|---|---|---|
| `id` | `"ammo-scale"` | 必 | — | — |  |
| `schema` | 整數 ≥1 | 必 | — | — |  |
| `standard` | 數字 ≥1 | 必 | — | — |  |
| `plus` | 數字 ≥1 | 必 | — | — |  |

### 條件的參數

每個條件都收：`by` `within` `after` `segment` `eachSegment`。標「篩」的另收打中篩選：`withinM` `beyondM` `of` `aspect` `angleDeg` `aboveM` `sameSalvo` `samePass` `distinct` `part` `state` `missMaxM` `clean` `pincer` `friendsBeyondM` `playerState` `aim` `how` `weapon` `store` `maxShots` `maxHits`。

| 條件 | 自己的參數 | 篩 | 鎖住前要 |
|---|---|---|---|
| `win` | — |  | ✓ |
| `sink` | `group` `atLeast` `atMost` `atLeastFrac` `cargo` | ✓ | ✓ |
| `destroy` | `group` `atLeast` `atMost` `atLeastFrac` | ✓ | ✓ |
| `cleared` | `group` `atLeast` `atMost` `atLeastFrac` |  | ✓ |
| `doomed` | `group` `atLeast` `atMost` `atLeastFrac` |  | ✓ |
| `disabled` | `group` `atLeast` `atMost` `atLeastFrac` `what` `leftAtMost` |  | ✓ |
| `heel` | `group` `atLeast` |  | ✓ |
| `flightdeck-out` | `group` `atLeast` `atMost` `atLeastFrac` |  | ✓ |
| `sink-class` | `group` `atLeast` `atMost` `atLeastFrac` `class` |  | ✓ |
| `hit` | `group` `atLeast` `atMost` `atLeastFrac` `exploded` | ✓ | ✓ |
| `straddle` | `group` `bySalvo` | ✓ | 之後（CAP-62） |
| `close` | `rule` `group` `atLeast` | ✓ | ✓ |
| `dive` | `rule` `group` `atLeast` `atMost` `atLeastFrac` | ✓ | ✓ |
| `strafe-chain` | `group` `count` `times` | ✓ | ✓ |
| `streak` | `group` `count` `windowSec` |  | ✓ |
| `sequence` | `steps` |  | ✓ |
| `shoot-down` | `group` `atLeast` `atMost` `atLeastFrac` | ✓ | ✓ |
| `protect` | `group` `atLeast` `atMost` `atLeastFrac` `notIn` |  | ✓ |
| `protect-failed` | `group` `atLeast` `atMost` `atLeastFrac` `notIn` |  | ✓ |
| `damage-taken` | `group` `kind` `atMost` |  | ✓ |
| `state-time` | `who` `state` `atLeast` `atMost` `atMostFrac` `maxRun` `altM` `area` |  | ✓ |
| `usable` | `target` `atLeastFrac` |  | ✓ |
| `hull` | `group` `atLeastFrac` |  | ✓ |
| `restarts` | `atMost` |  | ✓ |
| `player-lost` | — |  | ✓ |
| `survive` | `group` |  | ✓ |
| `returned` | `ditchNear` |  | ✓ |
| `escape` | `sec` |  | ✓ |
| `undetected` | `until` `from` |  | ✓ |
| `released` | `store` `group` `atLeast` `atMost` `atLeastFrac` |  | ✓ |
| `chose` | `choice` `option` |  | ✓ |
| `enemy-withdraw` | `group` `atLeast` `atMost` `atLeastFrac` `countKills` |  | ✓ |
| `forced-turn` | `group` `atLeast` `atMost` `atLeastFrac` `countKills` `attacking` |  | ✓ |
| `time-bought` | `group` `atLeast` |  | ✓ |
| `deny-arrival` | `group` `area` `around` `withinM` `holdSec` |  | ✓ |
| `escort` | `group` `maxM` `awaySec` |  | ✓ |
| `reach` | `group` `area` `atLeast` `atMost` `atLeastFrac` |  | ✓ |
| `capture` | `area` `sec` |  | ✓ |
| `hold` | `area` `sec` |  | ✓ |
| `survive-until` | `sec` |  | ✓ |
| `cease-fire` | `group` `withinM` |  | 之後（CAP-51） |
| `tonnage` | `group` `atLeast` |  | ✓ |
| `fuel` | `atLeast` |  | ✓ |
| `no-friendly-fire` | `atMost` |  | ✓ |
| `no-hit-tag` | `tag` `atMost` |  | ✓ |
| `t` | `sec` |  | ✓ |
| `pinned` | `group` `sec` |  | 之後（中途島） |
| `dodged` | `kind` `atLeast` |  | 之後（中途島） |
| `coverage` | `area` `grid` `atLeastFrac` `fresh` |  | 之後（CAP-44） |
| `hit-rate` | `area` `atLeastFrac` |  | 之後（CAP-44） |
| `procedure` | `what` `atMost` `atLeast` |  | 之後（階段 10） |
| `seal` | `group` `area` `atLeast` |  | 之後（CAP-71） |
| `breach` | `group` `area` `atLeast` |  | 之後（CAP-43） |
| `keep-in-box` | `box` `of` `sec` `breaks` |  | 之後（CAP-84） |
| `fire-spread` | `group` `atLeast` `atMost` `atLeastFrac` |  | 之後（海面油火，4-3b；**補**） |
| `inflight` | `kind` `atMost` `atLeast` |  | ✓（**補**） |

### 命令與時間表動作的參數

每個命令都收：`with` `arriveAt` `spotter` `spreadNoSpotter` `releaseWith` `speedFrac` `ifTargetGone`。

| 命令 | 自己的參數 |
|---|---|
| `goto` | `at` `hdg` `speed` `alt` |
| `follow-route` | `route` `loop` |
| `follow` | `target` `slot` |
| `patrol` | `area` `alt` |
| `escort` | `target` `maxM` |
| `attack` | `target` `part` `side` `weapon` |
| `attack-area` | `area` `at` `rounds` `creep` |
| `intercept` | `target` `within` |
| `set-depth` | `depthM` |
| `convoy` | `route` `zigzag` `scatterWhen` |
| `retreat` | `from` |
| `withdraw` | `via` |
| `hold` | `at` `radiusM` |
| `launch` | `group` `count` `then` |
| `unload` | `at` `then` |
| `ram` | `target` |
| `lure` | `target` |
| `clear` | `withinM` |

| 動作 | 值 | 旁邊還能寫 |
|---|---|---|
| `spawn` | 分隊代號，或清單 | — |
| `order` | 分隊代號，或清單 | `to` |
| `env` | 〔環境〕 | `overSec` |
| `area` | 〔遮蔽區〕，或 任意 | — |
| `area-off` | 代號 | — |
| `power` | 分隊代號，或清單 | `to` |
| `light` | 分隊代號，或清單 | `to` `what` |
| `zone` | 分隊代號，或清單 | `set` |
| `report` | 語言檔代號 | `from` `about` |
| `bar` | 〔任務條〕，或 `null` | — |
| `promote` | 分隊代號，或清單 | `count` |
| `choice` | 代號 | — |
| `fx` | 效果編號 | `at` `sec` |
| `blast` | 任意 | — |
| `end` | `true`／`"win"`／`"lose"` | `ask` |

