# padkit：共用按鍵格與操控零件

把「座位檔＋版面檔＋字」變成「每顆鍵在哪、按下去是哪個動作、印什麼字」；全部只算，不碰網頁。畫出來、收手指由 1-6g 接在這上面。

| 檔 | 做什麼 | 主要函式 |
|---|---|---|
| `seat.js` | 座位檔：展開 `extends`、換鍵組與畫面、決定送出哪個動作 | `expandSeat` `keysFor` `binds` `splitRef` `choose` |
| `layout.js` | 版面檔：每個位置在哪、放哪一格、手指點到誰 | `place` `bindsAt` `spotAt` `SCREENS`（規定要過的 17 種畫面） |
| `text.js` | 找鍵名、第二行、原因句；量多寬、放不下換短的 | `keyText` `subTexts` `whyText` `widthOf` `fit` `roomIn` |
| `score.js` | 成績四格 `scoreCells`：取哪一筆、印長的還是短的 | `bestCell` `scoreCells` |
| `check.js` | 上面全部的資料彼此對得上、排得下、印得下。只給測試叫 | `checkPad` |
| `layouts/*.json`、`type.json` | 兩種版面；字級與字寬表 | — |

動作清單、格子表、准印的字在 `engine/schema/pad/`，座位檔在 `seats/<座位>/<預設>.json`，字在 `packs/common/lang/<語言>/seats.json`。型別都在 `engine/public.d.ts` 第 6 節。

## 最小範例
```js
const spec = expandSeat(files, 'air/fighter');            // files＝{ 'air/fighter': 座位檔, … }
const boxes = place(layout, { w: 826, h: 378, l: 47, r: 0, b: 21 }, { mover: spec.mover, flip: false });
const spot = spotAt(boxes, x, y);                          // 手指 → 位置
const key = bindsAt(layout, spec, { phase: 'main' }).find((k) => k.spot === spot && k.how === 'press');
const go = key && choose(key.bind, (id) => snap.player.keys[id]?.why ?? 'none'); // → { do: 'drop.main' }
```
`go.do` 拆成動作與參數交給 `BattlePort.act()`。輸入紀錄只記動作，不記座標，所以換版面、左右對調都能重播。

## 叫之前要知道
- `choose` 回傳 `null`＝這個單位沒有，那一格空著。`why` 是別的原因時照樣回傳那個動作，鍵變暗。
- `bindsAt` 的 `how` 不是 `press` 的，是經典版面沒有自己位置的格：`slider` 油門直條、`tap` 點小圖、`hold` 按住 0.4 秒、`weapon-cam` 看武器時那顆鍵變成回本位、`again` 再點一次現在的目標、`release` 放開搖桿就會做（不送動作）。
- 版面檔的算式寫錯、繞圈，`place` 會丟例外；合併前的測試就會擋。
- `type.json` 沒有的字算一個全形，只會多算不會少算。

怎麼加座位、加鍵、加字：`docs/howto/seats/README.md`。
