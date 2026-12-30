# 沉沒的演出
模擬定案一艘船要沉，這裡把它錄成一段片子：每秒 60 小步、六個自由度都放開、在背景執行緒算，再剪接、排鏡頭、放映。斷開的船看得到艙裡。**只讀快照，不寫回**；有演沒演，模擬每一步的雜湊相同。

## 怎麼接
```js
import { makeSink } from './engine/fx/sink/index.js';
const sink = makeSink({
  base, look,                                   // openBase()、makeLook()
  sinkOf: unit => sinks[unit] ?? null,          // 沉沒檔；沒有就照長寬高給通用分艙
  size: unit => [寬, 高, 長], body: unit => hull[unit],
  play: (id, at, x) => fx.play(id, at, x),      // 爆炸與水火走全遊戲同一套
  water: p => fx.water?.push(p, 鏡頭位置),        // 船身推動旁邊的海；沒有互動海面的檔位可以不給
  file: name => 抓產物(name),                    // 沉沒版模型；不給就用一般模型
  solid: { surface, ground }, mode: () => 設定.sinkCine, note,
});
sink.warm();                                    // 載入頁叫一次，先開好執行緒

// 每一格，順序不可以換：
const f2 = sink.before(f);                      // 沉的船換成錄製的姿態；放映中快照的時間跟著片子走
const cam = base.look(f2, sink.camera() ?? 座位的鏡頭);
sink.draw(f2);                                  // 斷開的船
fx.light(view.light); fx.onEvents(events, f2.snap); fx.frame(f2, cam);
base.paint(f2);
```
- 決定勝負的那一艘：`sink.star(id)` 先錄它（同一步兩艘，號碼小的先），`sink.show(id)` 開始放。回 `play`（開始了）、`wait`（錄好那一格自己開始；`sink.late(id)`＝等超過 3 秒）、`no`（設定關掉、正在放別艘、執行緒壞了）。
- `sink.stop` 是真的時候，**外殼不要推進模擬**。`sink.skip()` 跳過、`pause(真假)`、`seek(秒)`、`eye(鏡位或 null)`。
- `sink.cine`：`{ unit, state, f, dur, brief, from, shot, say }`。`say.key` 是字幕的語言檔鍵：`sink.crack split apart magazine capsize dark upright under keel later soon`（`later` 帶 `n` 分鐘）。中文寫法照抄 `test/sink/demo/words.json`。
- 換段、讀檔叫 `clear()`；關掉叫 `dispose()`。片長：第一次完整（35 秒，170 公尺以上 60 秒），之後短的（12／30 秒）。
- 放完以後時鐘回到沉沒那一刻，船照錄好的那一份接著沉到看不見。

## 模擬要交什麼
沉沒中（`life: 'dying'`）的單位，快照多一格：
```js
sink: { flood: flood.save(s), depth: 水深公尺, verdict: { sinkClass, also }, at: 進入沉沒中的時刻 }
```
只在進入沉沒中那一步存一次就好，不必每步重存。沒有這一格就不演，照模擬的姿態畫。沒有 `flood` 只有 `verdict`，走腳本版。

## 備案，照順序
1. 3 秒還沒錄好：先演模擬的姿態，錄好那一格接手。
2. 錄出來的方向或種類和定案不同：改用腳本版（`script.js`），照定案演，`note` 記一筆。
3. 執行緒壞了：整場照模擬的姿態，`show()` 回 `no`；`clear()` 之後再試。

交接那一格的姿態和模擬完全相同，錄製的動作在 2 秒內接手（`BLEND`）。

## 檔案
| 檔 | 做什麼 |
|---|---|
| `tape.js` `worker.js` `queue.js` | 從 `flood.save()` 錄一卷；背景執行緒；排隊與壞掉的處理 |
| `judge.js` | 錄出來的和定案一不一樣 |
| `script.js` | 腳本版，十種沉法 |
| `edit.js` | 剪接：要緊的放慢、沒事的快轉或跳過 |
| `cams.js` | 八種鏡位與排鏡頭 |
| `cues.js` | 錄製的事件 → 效果編號與劑量。換正式的效果改 `packs/common/fx/`，這裡不用動 |
| `water.js` | 照錄製的水線推互動海面：船身往外推的一側鼓起來、退開的一側凹下去，沒入的那一段留一片白 |
| `shape.js` `rooms.js` | 船殼的形狀；程式產生的甲板、隔艙、肋骨、鍋爐、彈藥架、艙裡的水 |
| `hulk.js` `merged.js` | 一個模型切成幾截、咬出鋸齒的斷口；沉沒版模型 |

## 坑
- `cues.js` 給的大小是照船縮放的；太大的白水會把斷口整個擋住。
- 要切掉一邊的那一截，另一邊的「不切」也要寫成不是空的一段（`EDGE`），不然底座當成沒切。
- 沉以前就掉了的零件（`look.off()`）斷開以後也不畫；沉沒版靠每一塊的 `names`（自己到最上層的節點名字）挑出來。
- 沉沒版的材質借一般模型身上的，不另外做；一般模型被收掉，它也跟著收。
- 剪接跳過去的那一格，姿態本來就不連續，要給鏡頭 `cut: true`（`camera()` 已經給了）。

## 看與測
`node test/sink/shoot.mjs 資料夾 船 打法 第幾秒[:鏡位],…` 拍照（真的模型先 `npm run assets:get`）；`node test/sink/demo/build.mjs` 打包展示頁；`node --test "test/sink/*.test.mjs"`。
