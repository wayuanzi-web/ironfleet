# padkit：共用按鍵格與操控零件

把「座位檔＋版面檔＋字」變成「每顆鍵在哪、按下去是哪個動作、印什麼字」；全部只算，不碰網頁。畫出來、收手指由 1-6g 接在這上面。

| 檔 | 做什麼 | 主要函式 |
|---|---|---|
| `seat.js` | 座位檔：展開 `extends`、換鍵組與畫面、決定送出哪個動作 | `expandSeat` `keysFor` `press` `choose` `stateOf` `binds` `splitRef` |
| `layout.js` | 版面檔：每個位置在哪、放哪一格、手指點到誰 | `place` `bindsAt` `spotAt` `touchBox` `SCREENS`（規定要過的 17 種畫面） |
| `text.js` | 找鍵名、第二行、原因句；量多寬、放不下換短的 | `keyText` `subTexts` `whyText` `widthOf` `fit` `roomIn` |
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
    const v = seat.resolve ? seat.resolve(go.a, go.v) : go.v;  // 座位補上方向或目標
    if (v !== null) port.act(go.a, v);
  }
}
```
輸入紀錄只記 `act` 收到的動作與值，不記座標，所以換版面、左右對調都能重播。

## 「現在是哪一個」從哪裡來
全部在快照的 `player.keys`，按鍵零件自己不記。名字照座位檔的寫法，所以同一個動作的兩個參數各有一筆。

| 座位檔寫 | 模擬要填 | 按下去送出 |
|---|---|---|
| `"zone.next"`（連按換下一個） | `pick` 現在的、`next` 下一個 | `act('zone.next', next)` |
| 經典版面拆成三顆的 `W7:bow` | 同上，用 `zone.next` 那一筆 | `act('zone.next', 'bow')`，和連按換到船頭是同一筆 |
| `"aim.hold"`、`"flap"`（開關） | `on`、`next`（`"on"` 或 `"off"`） | `act('aim.hold', next)` |
| `{"cycle": ["dive:in", "dive:out"]}` | `dive:in`、`dive:out` 各一筆，正在做的那一個 `on: true` | 正在做的下一個；都沒有就第一個 |
| `{"first": ["special:deck", "special:stunt"]}` | 各一筆，輪不到的 `why: "none"` | 第一個不是 `"none"` 的，值是它的參數 |
| `"save"`、`"call"`（單位決定做哪一種） | `pick` 現在會做的那一種 | `act('save', 'flare')`，字是「干擾彈」 |
| `"fire.main"`（字跟著武器） | `at`，例如 `"gun"` | `act('fire.main')`，字是「主砲」 |

哪些動作一定要填 `at` 或 `pick`，寫在 `engine/schema/pad/actions.json` 的 `text`。沒填就印不出字。

## 叫之前要知道
- `why` 不是空的時，`press` 照樣回傳那個動作，由你看 `state.why`。
- `bindsAt` 的 `how` 不是 `press` 的，是經典版面沒有自己位置的格：`slider` 油門直條、`tap` 點小圖、`hold` 按住 0.4 秒、`weapon-cam` 看武器時那顆鍵變成回本位、`again` 再點一次現在的目標、`release` 放開搖桿就會做（不送動作）。
- 油門直條畫 34 寬，手指按得到的是 44 寬，兩邊各多 5。`spotAt` 已經算進去，不要自己拿 `place` 的矩形比。
- 版面檔的算式寫錯、繞圈，`place` 會丟例外；合併前的測試就會擋。
- `type.json` 沒有的字算一個全形，只會多算不會少算。

怎麼加座位、加鍵、加字：`docs/howto/seats/README.md`。
