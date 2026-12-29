# padkit：共用按鍵格與操控零件

把「座位檔＋版面檔＋字」變成畫面上的鍵，把手指、鍵盤、體感變成動作。外殼只叫 `openPad()`（`index.js`）；座位包與玩法零件不直接碰這裡，走 `api`。

## 怎麼接
```text
const pad = openPad({ root, data, spec, settings, port, onPause, onHint });
每一格：port.advance(秒) → pad.frame({ snap: port.snapshot(), dt, alpha })
換鍵組 pad.phase('deck')｜換畫面 pad.goto('cockpit')｜改設定 pad.settings(新的)｜過場、面板開著 pad.active(false)｜離開 pad.close()
```
- `data`＝`actions.json`、`cells.json`、`labels` 用不到、`type.json`、`layouts/` 兩份、語言檔（`seats.json` 加 `ui.json` 合成一份）。
- `gate()` 回傳「不開後燃的最大油門」（沒有後燃器給 `null`）；`resolve(a, v)` 接座位的 `Seat.resolve`；`pick(x, y)` 回傳點到的目標；`attitude()` 給指向圈用。沒給就少那個功能，不會壞。
- 標記要 `project(世界座標)` 回傳螢幕座標（在鏡頭後面給 `null`）；`nameOf(型號)` 給名字（單位的語言代號查出來的字）；`mains()` 給主要目標的單位編號；`viewYaw()` 給鏡頭朝哪（看後方時紅弧才對）；`level()` 給難度，決定提示多寡。
- 面板、過場、暫停開著時一定要 `active(false)`：按著的全部放開，不會有鍵卡住。

| 檔 | 做什麼 | 主要函式 |
|---|---|---|
| `seat.js` | 座位檔：展開 `extends`、換鍵組與畫面、決定送出哪個動作 | `expandSeat` `keysFor` `press` `choose` `stateOf` `binds` `splitRef` |
| `layout.js` | 版面檔：每個位置在哪、放哪一格、手指點到誰 | `place` `bindsAt` `spotAt` `touchBox` `SCREENS`（規定要過的 17 種畫面） |
| `text.js` | 找鍵名、第二行、原因句；量多寬、放不下換短的 | `keyText` `subTexts` `whyText` `widthOf` `fit` `roomIn` |
| `input.js` | 手指、鍵盤、體感 → 動作。純狀態機，座標與時間由外面給 | `makeInput` |
| `stick.js` | 死區、曲線、靈敏度、油門平台、體感濾波、方向量化 | `stickValue` `helmValue` `throttleAt` `dirOf` `makeTilt` |
| `say.js` | 語言檔取字：數字、單位、鍵名、位置、方位；缺字退回代號並記一筆；假語言 | `makeSay` `pseudo` |
| `style.js` | 顏色、形狀、圖示、網頁樣式，只有這一份 | `palette` `css` `icon` |
| `touch.js`、`haptic.js` | 接瀏覽器的手指、鍵盤、體感；手機震動 | `listen` `tiltSource` `makeHaptic` |
| `marks.js` | 標記誰畫完整、誰只畫小三角、字放哪一邊；點到誰 | `makeMarks` `threat`（威脅排序，全部介面用這一份） `LIMITS` |
| `danger.js` | 紅弧：30 度內合併、最多幾條、方位 | `dangers` `bearing` |
| `hints.js` | 提示條誰蓋誰、臨時鍵什麼時候收 | `makeHints` |
| `widgets.js` | 能要哪些零件、一定要給什麼；寫錯丟例外 | `checkWidget` |
| `draw/hud.js` | 抬頭顯示的總管：每一格重畫一張、每秒 10 次一張 | `makeHud` |
| `draw/overlay.js`、`draw/gauges.js`、`draw/paint.js` | 準星、標記、紅弧、羅盤帶／小圖、大圖、狀態、任務條、直尺／共用的筆 | — |
| `draw/keys.js` | 畫鍵、搖桿、舵盤、油門直條；有變才寫 | `makeKeys` |
| `score.js` | 成績四格 `scoreCells`：取哪一筆、印長的還是短的 | `bestCell` `scoreCells` |
| `check.js` | 上面全部的資料彼此對得上、排得下、印得下。只給測試叫 | `checkPad` |
| `layouts/*.json`、`type.json` | 兩種版面；字級與字寬表 | — |

動作清單、格子表、准印的字在 `engine/schema/pad/`，座位檔在 `seats/<座位>/<預設>.json`，字在 `packs/common/lang/<語言>/seats.json`。型別都在 `engine/public.d.ts` 第 6 節。

## 最小範例
手指點在 `x, y`，從座位檔一路走到送出動作。這一段由 `test/padkit/readme.test.js` 直接拿去跑，改了就要跟著對。
```js
const spec = expandSeat(files, name);                       // files＝{ 'air/fighter': 座位檔, … }
const boxes = place(layout, screen, { mover: spec.mover }); // 換手機、換版面、左右對調時才重算
const spot = spotAt(boxes, x, y);
const key = bindsAt(layout, spec, { phase: 'main' }).find((k) => k.spot === spot && k.how === 'press');
const go = key && press(key.bind, snap.player.keys);        // null＝這一格現在空著
if (go) {
  draw(keyText(lang, go.ref, go.state, layout.spots[spot].label), subTexts(lang, go.state.sub));
  if (go.state.why) hint(whyText(lang, go.a, go.state.why)); // 鍵變暗，說原因，不送
  else if (go.goto && go.goto !== api.view) api.goto(go.goto); // 第一下只切過去
  else {
    const v = seat.resolve ? seat.resolve(go.a, go.v) : go.v;  // 座位補上方向或目標；不改就原樣回傳 v，回傳 null＝不送
    if (v !== null) port.act(go.a, v);
  }
}
```
上面只示範「按下」。放開、長按、拖、重複觸發都在 `input.js`，不要自己再寫一份：
```js
const input = makeInput({ spec, layout, screen, actions, cells, control: settings.control, host: { keys: () => snap.player.keys, port } });
input.down(1, x, y, 0);    // 手指編號、座標、秒
input.tick(0.5);           // 每一格都要叫：長按、按住的油門、等裝填
input.up(1, 0.6);          // 系統取消用 cancel()；切背景、跳出暫停用 releaseAll()
```
- **按住類**（`actions.json` 的 `input: "hold"`）：按下送 `act(a)`，放開送 `act(a, undefined, true)`。設定「按住改成開關」時，第二下才送放開。
- **有長按的**（`hold` 欄，或版面檔 `instead` 的 `hold`）：0.4 秒到了送長按那一個；沒到就放開才送短按。長按送過，放開不再送短按。
- **不能用的時候按著不放**：先說原因；變成能用就開始（按著等裝填好）。
- **`resolve` 不改值要原樣回傳 `v`**，回傳 `undefined` 等於把值拿掉。

輸入紀錄只記 `act` 收到的動作與值，不記座標，所以換版面、左右對調都能重播。

## 「現在是哪一個」從哪裡來
全部在快照的 `player.keys`，按鍵零件自己不記。名字照座位檔的寫法，所以同一個動作的兩個參數各有一筆。

| 座位檔寫 | 模擬要填 | 按下去送出 |
|---|---|---|
| `"zone.next"`（連按換下一個） | `pick` 現在的、`next` 下一個 | `act('zone.next', next)` |
| 經典版面拆成三顆的 `W7:bow` | 同上，用 `zone.next` 那一筆 | `act('zone.next', 'bow')`，和連按換到船頭是同一筆 |
| `"aim.hold"`、`"bay"`、`"gear"`（開關） | `on`、`next`＝`actions.json` 的 `values` 裡的另一個，不一定叫 `on`、`off`（彈艙門 `open`／`shut`，起落架 `down`／`up`） | `act('aim.hold', next)` |
| `"auto:level"`（帶參數的開關） | 開著時 `on: true`、`next: "off"`；沒開時不用填 `next` | 沒開 `act('auto', 'level')`，開著 `act('auto', 'off')` |
| `{"cycle": ["dive:in", "dive:out"]}` | `dive:in`、`dive:out` 各一筆，正在做的那一個 `on: true` | 正在做的下一個；都沒有就第一個 |
| `{"first": ["special:deck", "special:stunt"]}` | 各一筆，輪不到的 `why: "none"` | 第一個不是 `"none"` 的，值是它的參數 |
| `"save"`、`"call"`（單位決定做哪一種） | `pick` 現在會做的那一種 | `act('save', 'flare')`，字是「干擾彈」 |
| `"fire.main"`（字跟著武器） | `at`，例如 `"gun"` | `act('fire.main')`，字是「主砲」 |

哪些動作一定要填 `at` 或 `pick`，寫在 `engine/schema/pad/actions.json` 的 `text`。沒填就印不出字。

## 零件
座位包與玩法零件用 `api.widget(種類, 參數)` 要，拿回 `{ set(新參數), remove() }`；一句提示用 `api.prompt()`。參數少了、種類寫錯，當場丟例外。
羅盤帶、小圖、狀態、任務條、標記、紅弧、預設的準星**不用要就有**，資料從快照來；要的時候只是把某幾格換掉。文字一律給語言代號。座標給世界座標三個數，或螢幕座標兩個數。
```js
const lead = api.widget('lead', { at: [x, y, z], sec: 4.2 });
lead.set({ at: [x2, y2, z2], sec: 4.1 });   // 每一格給新的一整份，不是只給改掉的
lead.remove();
```
| 種類 | 一定要給 | 可以給 |
|---|---|---|
| `reticle` 準星 | — | `style`（沒給用這個畫面或座位檔的第一種）`at` `hue` `spread` 散布圈（像素）`fog` 0–1 `hide` `lights: { speed, alt, angle }`，每盞 `ok`、`low`、`high` |
| `lead` 提前量 | `at` | `from` 目標現在在哪 `sec` `err` 不確定的範圍（像素）`style`：`ring`、`diamond`、`ship` |
| `odds` 會不會中 | `text` | `args` `hue` |
| `path` 一串點 | `kind` `points` | `sure` 可信到第幾點，後面虛線 `hue` `width` `r` `deg`。`kind`：`route` 航路、`weapon` 武器線、`fan` 扇形、`line` 投彈線、`rings` 彈著圈、`gates` 進場門、`angle` 撞擊角 |
| `weaponCam` 武器小窗的框與字 | `mode`：`pip`、`full`、`off` | `text` `args` `sec` `hit` `miss: [前後, 左右]` 公尺。裡面的畫面由底座畫 |
| `scope` 瞄準鏡的黑邊 | `on` | `mask: 'rect'` `zoom` `fog`。畫面設定的鏡頭是 `scope` 時自己會開 |
| `tape` 羅盤帶多幾個記號 | `marks: [{ deg, kind, blink }]` | `deg` 是世界方位；`kind`：`target`、`danger`、`home`、`ally` |
| `map` 小圖換樣子 | — | `kind`：`around`、`radar`、`sonar`、`island`；`range` 公尺 `dead: [從, 到]` 死角 `off` 停電 `points: [{ at, state }]` 火點（`ok`、`quiet`、`gone`、`sealed`）`splash` 水柱 |
| `stat` 蓋掉某一格狀態 | `cells: { 名字: { text, args, level } }` | `level` 0 正常、1 注意、2 危險 |
| `danger` 多幾條紅弧 | `from: [{ deg, sec, count, kind }]` | `deg` 相對自己正前方，順時針 |
| `bar` 任務條 | `text` `have` `need` | `args` `ticks` `hue`。沒要就用快照的 `bar` |
| `ruler` 直尺 | `value` `from` `to` | `ok: [從, 到]` 綠區 `last` 最晚線 `unit`：`alt`、`dist`。座位檔要開 `ruler` |
| `tag` 固定標示 | `which`：`fictional`、`added`、`memory` | `at` 掛在某個東西旁邊；沒給放小圖下緣 |
| `marks` 標記 | — | `show: false` 全關；`limits` 換名額 |
| `prompt` 提示 | `text` `priority` | 和 `api.prompt()` 同一種 |
| `key` 讓某一格發亮 | `cell` | `look`：`hot` 建議按、`now` 立刻按 |
| `haptic` 震一下 | `kind` | 種類在 `haptic.js` |

- **敵人只看 `snap.intel`**，不看 `units`；自己人從 `units` 取同一邊的。沒被發現的敵人不會有標記，也不會上小圖。
- **狀態的數字**（`player.stat`）：`fuel` 是「剩下的油是飛回去要的幾倍」，不是油量；`heading`、`drift` 是度；`hull`、`battery`、`stamina`、`crew`、`flood`、`noise`、`throttle` 是 0–1。
- **標記名額**：完整 3 個（標記不到 10 個時放寬到 5）、小三角 8（16）、自己人 4。先造成傷害的排前面，名次至少留 1 秒；目前目標一定有，主要目標不占名額。字避不開就退成小三角。
- **紅弧**預設 3 條，3.5 秒內會中的照樣多畫；反制那一格同時閃。
- **提示的 `priority`**：1 立刻會死、2 按了不能用（自動）、3 教學、4 戰況與建議。帶 `tmp` 的句子會一直留到 `unprompt()`，鍵出現 0.5 秒後才收。
- **大地圖**跟著 `keys['sys.map'].on` 開關。開著時點光點＝`target.pick`，點空的地方＝`course.set`（度）。
- 每一格的時間：`node --test test/padkit/hud.test.mjs` 會印出 24、48 個敵人時的毫秒數。預設 2 毫秒，超過只列出。

## 叫之前要知道
- `why` 不是空的時，`press` 照樣回傳那個動作，由你看 `state.why`。
- `bindsAt` 的 `how` 不是 `press` 的，是經典版面沒有自己位置的格：`slider` 油門直條、`tap` 點小圖、`hold` 按住 0.4 秒、`weapon-cam` 看武器時那顆鍵變成回本位、`again` 再點一次現在的目標、`release` 放開搖桿就會做（不送動作）。
- 油門直條畫 34 寬，手指按得到的是 44 寬，兩邊各多 5。`spotAt` 已經算進去，不要自己拿 `place` 的矩形比。
- 版面檔的算式寫錯、繞圈，`place` 會丟例外；合併前的測試就會擋。
- `type.json` 沒有的字算一個全形，只會多算不會少算。

怎麼加座位、加鍵、加字：`docs/howto/seats/README.md`。
