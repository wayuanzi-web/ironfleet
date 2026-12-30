# 內容包的格式、讀取與檢查

把內容包的檔（戰役、兵器、場景、語言檔…）查過、升到現在的版本、展開成要打的那一種，再換成引擎用的寫法。

純資料進、純資料出：不碰畫面，不自己讀檔（`read` 由外面傳進來），不用時間與亂數。瀏覽器、測試、檢查工具用的是同一份。

## 順序
```js
import { makeLibrary, expand, pickOf, ready } from '../schema/index.js';

const lib = makeLibrary(read, { pack: 'pacific', others: ['common'], rules: file.rules }); // read(路徑) → 物件；沒有這個檔回傳 undefined
const file = lib.get('campaign', 'pacific.some-battle');                     // 舊版的在這裡就升好了
const { file: one, bad } = expand(file, pickOf('main', 'breakthrough', 2)); // 哪條鏈、哪種兵器、無雙幾倍（0＝關）
const battle = ready('campaign', one);                                      // 補預設、角度換成弧度
const ship = ready('unit', lib.unit('pacific.some-ship@late'));             // 變體在 lib.unit() 就合併好了
```
**補丁要先套完再 `ready`**：補丁裡的字照檔案的寫法（度），套在換過的東西上會錯。

## 開一場
```js
const campaign = openCampaign(read, 'pacific.some-battle', ['common'], weapons); // 打包時做：戰役檔＋它指到的每一個檔，一包純 JSON
const { variants } = drawVariants(campaign, { chosen, times, roll });   // 簡報以前：這一局用哪幾個變化，寫進整場紀錄；重播、讀檔不再抽
const { run, dropped } = fitRun(saved, campaign);                       // 讀存檔時：換版後還接不接得上，丟掉、換掉了什麼
const setup = buildSetup(run, campaign, core);                          // 開打前：run＝整場紀錄，core＝核心的純函式
```
`core` 要 `chainState`；段有寫 `carry` 的還要 `carryIn`、`applyCarry`、`howMany`、`settle`。

### 好幾段的鏈
```js
import { makeRoute, carryIn, applyCarry, howMany } from '../core/index.js';
const route = makeRoute(routeParts());                                  // 一頁做一次
const setup = buildSetup(run, campaign, { carryIn, applyCarry, howMany, ...route });
```
同一個 `route` 也拿來走鏈（`nextStep`、`outlook`、`redo`、`settleChain`），外殼的 `route` 就給它；只有一段的鏈給了也一樣。寫法照 `tools/check/test/format-chain.test.js`，樣本在旁邊的 `two-legs/`（兩段、兩個角色）。

- 任務、要一起數的條件、前面用掉的秒數，都由核心的 `taskOf`、`watchList`、`playedSec` 算，這裡只放進去。
- 條件在任務、步驟、選項、帶入、次要戰果裡都由 `route.js` 換成一樣的字（接點去掉 `@`、沒寫的連殺時限補上）。核心照字認是不是同一件事，所以外殼不要拿檔案原文的條件去問 `judge()`。
- 帶入的 `count.when` 由核心的 `holdsBefore` 判；`count.ammo`（彈剩幾成）在這裡算：剩的除以原本帶的，只看魚雷、炸彈、飛彈、砲彈，身上只有機槍、高射砲的才看它們，好幾種加起來算。原本帶的看那一架在那一段掛哪一套：角色照開場的算法（玩家選的只算玩家那一個），分隊照它的 `loadout`。
- 無雙只乘一次（`carry.js`）：前段倍增過、又帶進來的隊，`scale[].total` 就是帶進來的幾個（沒了的、還沒進場的都算在內），`base` 是它除以倍數。`count` 還是原來幾個，`groups`、`queue` 照前段那一筆，`more.carried[第幾個]` 才對得上。這一段才開始倍增的、寫 `fresh` 的、沒走過前段用 `ifSkipped` 的，照乘。
- `count.group`（前段沉了幾艘、剩幾艘）換回沒開無雙時的數量再查表：幾個 × 原來幾個 ÷ 前段全部幾個。不是整數時，`alive`、`ok` 進位，其他捨去。戰役檔的換算表只要照沒開無雙的數字寫。
- 每段各有任務的鏈，題目只有出題的那個角色那一段有；別段 `pickedOrder` 是 null，紀錄照留。
- 還不會的，丟例外：有航程的鏈（CAP-08）、`between.floodSec` 大於 0 而沒給 `settle`（1-7a）。

`weapons`＝穿越自己配掛載時選得到的武器代號。打包看不出玩家會配什麼，所以由外殼給；沒給就只有這一場指到的。自己配的有掛不上的（武器不在包裡、沒有那個掛點、掛點不收這一種）不丟例外：拿掉那一樣，`roles[].more.missing` 寫是哪一樣；一樣都不剩就用預設。超重照掛，只在檢查兵器表時列出。

變化同一組（`set`）只會有一個：玩家選了那一組就不抽。`roll` 由外殼用這一局的種子算，每一組剛好叫一次，所以選了天氣，別組抽到的不變。玩家選的用不了（沒有這一個、不是給玩家選的、同一組選了兩個），當成沒選，原因在 `dropped`。`fitRun` 看到同一組有兩個，留前面那個。天氣、時間這兩組不管寫在哪裡，都在抽籤、選項、題目之後才套，選了什麼雲就是什麼雲。

包裡有哪些檔由 `reach.js` 一處決定，檢查工具用同一支：每一層補丁（無雙、變化、選項、難度、挑戰卡）套完的結果都看，原文只是其中一種；兵器帶的武器、載的飛機也跟著收。所以補丁可以加原文沒寫過的兵器、武器、場景。包是整場戰役的；真的開這一場用到的在 `BattleSetup.tables`，沒選到的那一層不會帶進去。

`fitRun` 說接得上的，`buildSetup` 就組得出來。選項不在了、新版多問了一題，用新版的預設；有條件才問的題不補，條件要核心才判得了。

## 主線
```js
const { stations, total } = lineOf(timeline);                       // 每一站與「第 N 場／共幾場」
let p = fitLine(save.progress().line, timeline) ?? startLine(timeline, { arms, rampage });
const now = stations.find((s) => s.id === p.at);                     // 現在這一站；p.at 是空字串＝沒有下一站了
const play = linePlay(now, p, { arms, ready });                      // 用哪種兵器；play.why 有字就要告訴玩家
p = markLine(p, timeline, now.id, linePassed(result) ? { passed: true, arms, rampage } : { passed: false }); // 玩家按「下一場」或「照史實結果繼續」才叫
save.setProgress({ line: p });
// 重新開始：setProgress 是疊上去的，不先清掉，舊的紀錄會留著
save.setProgress({ line: null });
save.setProgress({ line: startLine(timeline, { arms, rampage }) });
```
沒過、還沒按「照史實結果繼續」的，不要叫 `markLine`。進度照場次代號記；兩份進度（備份碼）合起來時，同一場自己過的優先。這裡不讀戰績，「這場贏過了，直接往下」由外殼看戰績決定，再用 `passed: true` 叫。

### 補丁疊在一起出了錯
無雙、變化、選項、挑戰卡單獨都對，疊在一起可能會錯：一樣拿掉了一隊、另一樣去找它；一樣把命令換了種類、另一樣只改舊命令的一格；接點、走廊不見了。不看補丁怎麼寫，全部套完再看結果（`settle.js`，檢查和開場用同一支）：

1. 套完的那一份（含整條鏈的任務），照檢查工具的規則掃一次，會擋的都算，加上場景沒有的接點、潮位。「條件還沒做」不算：戰役檔可以先寫，草稿只提醒，開場照帶。檔案原文自己就有的錯不算，退什麼都沒有用。
2. 點名的隊不在：拿掉最後寫那個名字的那一筆，整份重新展開，那一格回到前一個有效的寫法。別的錯：在寫同一件東西的那幾筆裡，從後面找起，拿掉就好了的那一筆。
3. 同一層把一個命令（一件事、一個集合、一個條件）分幾筆寫的，算一組，要退一起退。
4. 沒有前一個可以退：把拿掉東西的那幾筆收回來。再掃，直到沒有錯；每次至少少一筆，全部拿掉就是原文，所以一定停得下來。
5. 最後把退掉的一筆一筆試著放回去：先退的，後來別的也退了，不一定要退。
6. 保底在 `buildSetup`：組到一半才發現不行的，一層一層整個不套（後面的先）；再不行，這一次加上去的全部不套，用原來那一份開。只有原來那一份也組不起來、或整場紀錄給錯，才丟例外。

要改、要拿掉的那一隊前面的層已經拿掉了，或前面的層加了同名的：那一筆不套。同一層的其他筆照樣有用。沒套的都寫進 `skipped`，例：`challenges.card.patch.0：這一次沒有 far，沒有套`；用到第 6 步的，結尾是「整個沒有套」「全部沒有套」。**裡面是代號，給除錯與回報用，不要直接給玩家看。**

檢查查到哪裡：
- 每種玩法什麼都不加、一次加一樣，有錯就擋。
- 可能互相影響的兩樣（有一樣讓什麼不見了，或兩樣改到同一隊、同一件事）兩兩疊起來：退得回去的只提醒；牽涉過關條件、要走到第 4 步的，擋。
- 上面每一種都真的組一次開場（`tools/check/format/tryout.js`，只有一段的鏈）：組不起來、要用到第 6 步的，擋。
- 三樣以上疊在一起的不展開，由開場接住。
- 戰鬥中才問的選項：要改命令的那一隊不在只提醒，開場時拿掉那一筆；叫別人去找不在的隊就擋；`showIf` 要看的隊不在只提醒，那個選項不出現。

交給核心的樣子以 `engine/public.d.ts` 的 `BattleSetup` 為準；寫 `Json` 的格子是：

| 格 | 內容 |
|---|---|
| 座標 | `[東, 上, 南]` 公尺。`up`、`alt` 已放進第二個數；接點的 `up` 是離地高，地面多高由世界加 |
| 範圍、線 | 留名字，拿掉 `@`；內容在 `world.anchors` |
| `env` | 〔環境〕照抄，`time` 換成 `timeSec`（當天第幾秒），`moon` 沒寫就照日期算；`wind` 一層＝`[高度, 從哪裡吹來（弧度）, 風速]` |
| `world` | 〔世界〕加 `areas`（遮蔽區）、補好的 `bounds`、`origin`。`tideM` 一律是數字。遮蔽區（時間表才放的也一樣）的格子補好，`drift` 是 `[東, 南]` |
| `tables` | `units`（多了船體的 `zones`、`size`；掛載一律是 `{stores}`）、`weapons`、`hulls`、`sinks`、`terrain`、`mode`、`ground`、`sinkKinds`。鍵和分隊寫的代號一字不差，含 `@變體`。`terrain` 裡的 `[東, 北]` 不換 |
| `groups[].standing` | 戰役檔寫的命令；`order` 一律 `null` |
| `groups[].more` | `formation`（間隔、`cols` 補好）、`initial`、`loadout`、`sink`（十二格套好的）、`hdgs`（一串接點時每一個的航向）、`hpScale`（無雙加強主要目標）、其他照抄 |
| `roles[].more` | `loadout`、`sink`。加量是另一套掛載，名字多 `+plus`；自己配的叫 `custom`（兵器表已經有這個名字就叫 `custom+own`）；`missing`＝自己配的有哪幾樣掛不上，沒有就沒有這一格 |
| `run.path[].loadout` | `null`＝預設；掛載名；或 `{name, ammo: "standard"\|"plus", stores}` |
| `scale[]` | 〔倍增〕補好的，加 `groups`（哪幾隊）、`base`、`total`（乘好的總數）；併在一起的名字也放進 `sets` |
| `boost` | 武器代號 → 六格 |
| `skipped` | 沒有套的是哪幾筆補丁、選項，一筆一句；戰鬥中才問的題，還沒問到也先列。是代號，給除錯與回報用。沒有就沒有這一格 |

## 有哪些
| 檔 | 做什麼 |
|---|---|
| `tables/` | 欄位表，格式的正本。一格＝`[型別, 必填, 預設, 能力, 說明]`。條件、命令、動作、動法、接點、效果、語言檔的規則各一張 |
| `shape.js` | 照欄位表查一份資料；打錯字會猜是哪一格 |
| `checks/` | 欄位表寫不出來的規則：接點、任務、無雙、好幾段、補給、互相指的檔 |
| `campaign.js` | `checkCampaign(檔, 資料室)`：先查原文，再把每條鏈 × 兵器 × 無雙展開各查一次 |
| `load.js` | 從代號找到檔、變體、規則包、替換表 |
| `reach.js` | 一場戰役用得到哪些檔，只在這裡決定；`openCampaign` 與檢查工具共用 |
| `settle.js` | 補丁疊完以後有沒有會擋的錯，有就退回前一個有效的 |
| `patch.js`、`expand.js` | 補丁，和補丁的先後：兵器 → 無雙 → 史實無雙 → 變化 → 選項 → 題目 → 開戰前選的天氣與時間 → 難度 → 挑戰卡 |
| `checks/untouched.js` | 開戰前選的天氣、時間可以改哪些格：戰役檔每一格都列在 `KEEP`，寫 `null` 的才可以；欄位表加一格就要在那裡決定，不然測試會紅 |
| `variants.js` | 變化怎麼挑：`drawVariants`；天氣、時間兩組的格數上限；最難的那一對 |
| `migrate.js`、`migrate/` | 舊檔一次升一版 |
| `ready.js`、`place.js` | 補預設、換角度、換座標。**整個遊戲只有這裡換角度** |
| `bundle.js`、`run.js`、`setup.js`、`goal.js` | 收成一包；整場紀錄對內容；組開場；任務與無雙的換算 |
| `mainline.js` | 主線的順序與進度：每一站、往下走、換版後對一次、這一站用哪種兵器、地圖與徽章 |
| `lang.js` | 取字、單位、假語言、語言檔的檢查 |
| `report.js` | 訊息：`bad` 一定擋、`full` 完整檢查才擋、`warn` 提醒、`info` 只列出 |

## 角度
人填的檔是度、順時針為正；`hull.json`、`sink.json` 是弧度、向左為正；`ready()` 出來一律弧度、順時針為正，名字從 `…Deg` 改成 `…Rad`。留著度的只有三個拿來比大小的門檻：`signatureDive.minDeg`、`release.dive`、條件的 `angleDeg`。

## 改格式
加選填的格、代號、放寬範圍：直接改 `tables/`，不升版。改名、刪除、改意思、改預設、選填變必填、收窄：要升版，照 `migrate/index.js` 開頭那三步。鎖住地基以後，`tools/check/format/lock.js` 會比對，少了、改了就擋。
