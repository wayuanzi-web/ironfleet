# 引擎的約定

接口分兩份，不重複寫：
- **[public.d.ts](public.d.ts)**：有哪些函式、型別、事件，什麼時候可以叫（【何時】）、做不到會怎樣（【失敗】）。名稱與欄位以它為準。
- **這一頁**：型別寫不出來的約定。主人是 07。理由與演算法在 `docs/plans/07-engine.md`、`09-shell-look.md`、`08-content-format.md`。

`npm run check` 會核對：這一頁提到的名稱都還在 `public.d.ts`，兩個範例真的過得了型別。引擎現在有哪些模組看 `INDEX.md`（自動產生，`npm run index`，不進主線）。

> 好幾段、或打完還有航程與選擇的路線怎麼收尾，見第 7 節。段間的航程結算（`transit()`）還沒做，碰到就丟例外。

## 1. 誰可以引用誰
- 內容包（`packs/`）只有資料，沒有程式。
- `modes/<類型>/`、`seats/<座位>/` 彼此不引用，也不引用引擎的程式檔。要用的都由參數傳進來：規則拿 `RuleCtx`，玩法畫面拿 `PartApi`，座位包拿 `SeatApi`。
- 型別寫在註解裡：`@type {import('../../engine/public.d.ts').SeatModule}`，或 `@import { SeatModule } from '../../engine/public.d.ts'`。只准指 `engine/public.d.ts`；沒寫在裡面的不能用。
- 不可以繞過去：`any`、`*`、`?`、`Function`、`@ts-ignore`、先轉成 `unknown` 再轉、硬轉成多一格的型別，都會紅。`JSON.parse()` 這類回傳 `any` 的，先寫明型別再用。
- 程式只用 `.js`（或 `.mjs`）；要載入哪個檔寫成固定的字，不用算的。
- 引擎不引用 `modes/`、`seats/`、`packs/`，不出現國家、年代、地名、艦名、機型。
- 模擬那一半不用 `Math.random`、`Date`；要看真實時間的由外面傳進來。
- 模擬那一半（`core` `sense` `air` `ship` `sub` `land` `weapons` `schema`，和 `world` 的查詢）不碰畫面、不讀網頁，沒有瀏覽器也能跑。
- 行為模組與武器要交給核心的函式只在引擎裡用，不公開，見 `docs/plans/07-engine.md` 第 23 節。

## 2. 玩法零件與座位包要交什麼
| 檔 | 匯出 | 型別 | 可以沒有嗎 |
|---|---|---|---|
| `modes/<類型>/mode.json` | — | 格式在 `engine/schema/` | 不可以 |
| `modes/<類型>/rules.js` | `rules` | `ModeRules` | 不可以 |
| `modes/<類型>/view.js` | `view` | `ModeViewModule` | 可以 |
| `seats/<座位>/index.js` | `seat` | `SeatModule` | 不可以 |

- **`rules.js` 只記結算圖要的數字**，不判條件、不判輸贏。狀態是一包純資料，跟著存檔走。不准有檔案層級會變的變數、自己的亂數、真實時間、瀏覽器；它載入的檔一起算，會紅。
- 它看得到真實狀態，所以不准拿來下命令或給提示。`RuleCtx.signal()` 只收數字、代號、我方單位。
- **畫面那一半**畫敵人只准讀 `Snapshot.intel`，不准拿 `Snapshot.units` 裡的敵人來標。
- 補彈、連殺、換機、場長上限的倒數都讀快照（`KeyState`、`RampageView`），不自己算秒數。

```js
// modes/example/rules.js
/** @typedef {{ hits: number, nearestM: number }} Tally */
/** @type {import('../../engine/public.d.ts').ModeRules<Tally>} */
export const rules = {
  id: 'example',
  start: () => ({ hits: 0, nearestM: 1e9 }),
  onEvent(ctx, state, ev) {
    if (ev.kind === 'hit' && ev.by === ctx.player) state.hits += 1;
  },
  tick(ctx, state) {
    const me = ctx.player;
    if (me !== null) for (const id of ctx.unitsOf('main')) state.nearestM = Math.min(state.nearestM, ctx.distance(me, id));
  },
  end: (_ctx, state) => state,
};
```

```js
// seats/example/index.js
/** @type {import('../../engine/public.d.ts').SeatModule} */
export const seat = {
  seat: 'example',
  create(spec, api) {
    const reticle = api.widget('reticle', { style: spec.reticle[0] ?? 'iron' });
    return {
      load: async () => { await api.scope.audio('ui.ready'); },
      start() {},
      onEvent() {},
      frame(f) { reticle.set({ reload: f.snap.player.keys['fire.main']?.reload ?? 1 }); },
      camera: (f) => ({ mode: 'chase', on: { unit: f.snap.player.unit ?? 0 }, offset: [0, 4, 15], look: { yaw: 0, pitch: 0 }, up: 'world', fovDeg: 60, lagSec: 0.15 }),
      end() {},
      dispose() {},
    };
  },
};
```

## 3. 生命週期與出錯
| 順序 | 叫什麼 | 什麼時候 |
|---|---|---|
| 1 | `ViewPart.load()` | 載入頁；拒絕就給「重試」，不會叫 `start`。`create()` 起就能用 `PartApi.widget`，開打以前先藏著 |
| 2 | `ViewPart.start(snap)` | 第一格之前；還原存檔也叫 |
| 3 | `ViewPart.onEvent(ev)`，再 `ViewPart.frame(f)` | 每一格；事件照發生順序 |
| 4 | `ViewPart.end(result)` | 收到 `end` 事件之後一次；中途離開不叫 |
| 5 | `ViewPart.dispose()` | 換段、離開、失敗，一定會叫。用 `PartApi.scope` 要來的東西自動收 |

`rules` 是 `start` →（`onEvent`、每 15 步一次 `tick`）→ `end`；還原存檔時不叫 `start`，直接拿存的狀態。

| 誰丟例外 | 測試時 | 正式版 |
|---|---|---|
| `rules.js` | 直接停，印出第幾步 | 這一段不再叫它；結算少那一張圖，輸贏與星星不受影響 |
| `view.js` | 直接停 | 連續 3 格出錯就關掉它的畫面，繼續打 |
| 座位包、模擬 | 直接停 | 暫停、存檔、給「重來這一段」 |
| `buildSetup()`、`createBattle()`、坐進去 | 直接停 | 留在載入頁，給「重試」「回時間線」 |
| 場面自己（鏡頭、海天、畫） | 直接停 | 連續 3 格出錯就停下來，給「重來這一段」 |

## 4. 外殼怎麼開一場
1. 整場紀錄 `ChainRun` 加一筆 `result: null` 的這一段，存起來。
2. `buildSetup()` 組出 `BattleSetup`；`createBattle(setup, rules)` 拿到 `BattlePort`。這兩支 `createBattle()`、`restoreBattle()` 由 `engine/core/index.js` 的 `makeCore` 收下零件後給：行為、武器、感測、世界由外殼（`engine/shell/`）交進去，核心自己不引用它們。頁面只叫 `engine/shell/index.js` 的入口，不直接碰 `makeCore`；用法在 `engine/shell/README.md`。引擎版本是 `engine/VERSION` 那一行，由打包寫進頁面，外殼與存檔各交一次，兩邊要同一個字串。
3. 每一格：`BattlePort.advance(realSec)` → `BattlePort.snapshot()` → `BattlePort.drain()` → 零件的 `onEvent`、`frame` → 畫。
4. 收到 `end` 事件：`BattlePort.result()` 填回整場紀錄 → 先叫 `outlook()`，回 `lost` 就出「已經不可能贏」那張卡 → `nextStep()` 問下一步；回 `end` 就叫 `settleChain()`。**先問下一步，再收舊零件**（`end` → `dispose`）：下一步是選擇時，畫面停在最後一格。照 `docs/plans/09-shell-look.md`「換段」那一節。
5. 按「重來」：`redo()` 給新的整場紀錄，存起來，從第 2 步再走。

- 要跑幾步、用什麼倍率、跑不跑得完，全由核心決定。外殼與零件不自己算時間。
- `BattleSetup` 只有數字、座標與代號：補丁、`@` 開頭的、兵器與無雙的差別，組成以前都換好了。核心不知道是史實還是穿越。
- 同一頁可以同時開好幾場，互不影響。
- 進出核心的全是純資料，複製一份再用結果相同；不傳函式、不傳物件參照。

## 5. 模擬的一步
- 固定 1/60 秒。步進時不新建物件；亂數只用核心給的那幾條。一種單位的欄位在建立時一次配齊，之後不加、不刪。
- 一步之內的順序固定：①輸入 ②時間表、進場、補進 ③電腦思考 ④保命 → 操縱量 → 動 ⑤船的浮沉 ⑥開火 ⑦彈移動、配對命中 ⑧傷害一次套用 ⑨世界變化 ⑩感測 ⑪條件，再叫 `rules` ⑫封存事件、寫快照。同一類照單位編號由小到大。
- 改變只在步的邊界生效：`BattlePort.act()`、`BattlePort.sit()`、`BattlePort.leave()`、`BattlePort.command()`、倍率、選項。外部進來的一切都帶步的編號記進 `InputLog`；同一個開場加同一份紀錄，重跑結果相同（同一台裝置、同一個瀏覽器）。
- 玩家的操縱先量化再進模擬；記的是動作，不是觸控座標。
- 倍率用 `RateRequest` 請求，只有核心能改：有 0 就是 0；有小於 1 的取最小；敵人有動作時不准大於 1；都沒有才取最大的快轉。倍率不影響結果。

## 6. 快照、事件、存檔、角度
- `Snapshot` 是唯讀的，只在收到的那一次呼叫裡有效；要留就自己抄。畫面在上一步與這一步之間內插，內插的值不寫回。
- 海況、雲、能見度、風會被時間表改：畫天、海、雲的人每一格讀 `Snapshot.env`，不讀開場資料的 `env`。
- 彈坑、建物、著火的地方、海面油火、船骸讀 `Snapshot.world`，它直接指到模擬那一份，只能讀。`Snapshot.worldRev` 變了才重讀；開了新的一場、讀了存檔，一律重讀，不拿兩場的號碼來比。會動的遮蔽區在 `Snapshot.areas`，每一格讀。`Snapshot.world` 的船骸連沒被發現的敵艦也有，不准拿來標敵艦，標敵艦只讀 `Snapshot.intel`。
- 沉沒的演出讀 `UnitView.sink`：進入沉沒中那一刻的船況，行為模組交一次、之後不變，`life` 是 `dying` 才有。只給畫面演，輸贏、條件、提示不准讀它。
- 開場資料（`BattleSetup`）交到核心時，方向、角度、軸向都已經換成引擎的：弧度、順時針為正，位置 `[東, 上, 南]`，遮蔽區的 `drift` 是 `[東, 南]` 公尺／秒。換算只在 `engine/schema/` 做一次，核心照收到的用，不再換。
- 事件分兩種：`EventBase.class` 是 `score` 的永遠不丟，結算、條件、重播比對只讀它；`show` 太多時可以丟，丟了不影響模擬。
- 編號（單位、彈、接觸、事件）一場之內不重用。互相只存編號，不存物件；查不到就是那個東西沒了，查的人要處理。
- 任何一步都能存、能還原，接著跑結果相同。`SaveState` 的引擎、格式、內容有一個不同就作廢，從這一段的開頭用整場紀錄重開；整場紀錄、設定、戰績會升級。
- 下一段、交戰存檔、輸入紀錄的開頭、換版後重開，都只從 `ChainRun` 取，別的地方不另外存一份。
- 單位的結局分三格，各自獨立：`Life` 活得如何、`Rest` 停在哪種樣子、`Left` 還在不在場。
- 位置：x＝東、y＝上、z＝南，公尺，原點在戰場中心。
- 角度：引擎裡一律弧度、順時針為正，名字帶 Deg 的才是度。人填的內容檔是度；模型檔是弧度、**向左為正**。只在 `engine/schema/` 載入時換一次，別處不換。例外：`hull.json` 的關節寫了 `slide: true` 的，`min`、`max`、`rate` 是公尺，不是角度，不換單位也不換正負。
- 不能用時回傳 `WhyCode`，不丟例外：空字串＝能用，`none`＝沒有或輪不到，其他＝原因代號。丟例外就是程式錯。

## 7. 輸贏
- **條件只由 `engine/core/` 判**，一份任務：`BattleSetup.goal`。戰鬥中、任務條、收場都只看它，不回頭讀戰役檔。
- **只有一段的**（整條鏈只有一段，而且是最後一步）：`BattleResult.outcome` 就是最後的輸贏，不會是 `done`；`settleChain()` 照抄，不重判。什麼時候收場、什麼時候要等結果，照 `docs/plans/07-engine.md` 第 17 題，這裡不抄；程式在 `engine/core/end.js`，每一種情形手寫的答案在 `test/core/single.test.js`。
- **玩家自己走**：「返航」「結算」「重來」都走 `BattlePort.act()`，能不能按問 `BattlePort.why()`，和有沒有坐在座位上無關。在等結果時 `Snapshot.closing` 有值。離開不能取消；等什麼、最多等多久照上面那一題，離開以後等不及，就再按一次 `tmp.result`＝「現在結算」；還沒按過離開的，先按一次是離開。中間段沒有「現在結算」，給「快轉」「跳過」。每一種情形兩顆鍵的 `BattlePort.why()` 是什麼，寫在 `Snapshot.closing`。等的時候玩家不在座位上，敵人有動作也不收回快轉。外殼每一格照讀，不自己記「已經按過了」。
- **好幾段的、或打完還有航程與選擇的**：規則在 `docs/plans/07-engine.md` 第 17 題「好幾段的路線怎麼判」，程式在 `engine/core/chain.js`，每一種情形的答案在 `test/core/chain.test.js` 與 `chain-battle.test.js`，這裡只記七件：
  - 中間段不分輸贏（`done`），整條鏈只由 `settleChain()` 判一次。往不往下走只看 `BattleResult.chain`，外殼不自己判斷。
  - 任何一段、任何一刻按離開，都不比留下來好：中間段離開或被擊落而還有命，模擬接著跑到這一段自己的收場；最後一段已經贏了才提早走、或才被擊落，問到別人的事的星不給。
  - 每一段的結果只記自己數到的 `tally`；加起來是多少一律由 `chainState()` 從整場紀錄疊，不另外存。
  - 中間段到了自己的收場、只在等東西落地的，之後玩家才被打沉不算；等的時候全場停火、不再放新的進來，等了幾步記在 `BattleResult.waited`，不算進無雙的場長上限；中間段先按了離開，後來才出現的「看結算」照樣按得動。
  - 飛（開）出場外是離場，人和載具都還在：這條鏈後面還有步（段、航程、選擇）的，等於按了離開，不扣命，下一段接著開；這一段就是最後一步的，坐著飛出去算玩家沒了。真的被擊落才照命的規則。
  - 分隊的合稱只在自己那一段有效：整條路線的條件用了兩段指不同隊的合稱，要寫 `segment`，不寫就擋。
  - `BattleSetup.goal` 由核心的 `taskOf` 填，好幾段的比只有一段的多 `ahead`、`names` 等幾格。`nextStep()`、`judge()`、`settleChain()`、`chainState()`、`outlook()`、`redo()` 由 `engine/shell/` 用核心的 `makeRoute` 組好再公開；直接從 `engine/core/` 拿到的那幾支只走只有一段的，碰到好幾段的丟例外。

## 8. 加一個模組
每個模組一個資料夾：`engine/<塊>/`、`engine/weapons/<種類>/`、`modes/<類型>/`、`seats/<座位>/`。同一筆要有：
1. `README.md`：第一行標題，第二段**一句話**說它做什麼（`INDEX.md` 抄這一句），再寫怎麼叫、要給什麼、最小範例。
2. 至少一個 `*.test.js`（或 `*.test.mjs`），用 `node:test` 寫，不開瀏覽器就能跑。放在模組裡，或 `test/` 底下同名的資料夾。別種檔名不會被跑，會紅。
3. 回答五個問題（單位與座位才要）：聽不聽得懂命令；沒有玩家時會不會自己打；玩家開和電腦開接不接得上；被各種武器打到會怎樣；存下來再還原結果一不一樣。

少了前兩樣，`npm run check` 會紅。引擎、玩法零件、座位包的程式一律用 `import`／`export`。

## 9. 改接口
- **只加不改**：加選填的欄位、新的事件、新的動作代號，可以直接做；玩法零件與座位包要寫的那幾種型別，新欄位一定要是選填。
- **改名、拿掉、改型別、改意思**：不各自繞過去，寫「接口修改案」（改什麼、為什麼、牽動哪些、怎麼升級）交給主控，要審（第 1 種）。
- 地基鎖住以後，`engine/LOCKED.json` 記著每一項；`npm run check` 看到少了或改了就擋，多了不擋。
- `engine/VERSION` 三段數字，只有 00 改：不相容升第一段（鎖住前第一段是 0，改升第二段）、加能力升第二段、修錯升第三段。
