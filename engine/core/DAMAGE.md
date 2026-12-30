# 挨打、功勞、搭載怎麼接（給寫船、飛機、車、火點的人）

一句話：核心把「打在哪、多大威力、哪一類」交給 `hurt`，你用 `spread()` 扣分區、自己決定要不要沉、要不要墜；歸屬、事件、恢復、搭載都由核心做。

## 最小例子
```js
import { openZones, setZone, spread } from '../core/damage.js';
import { next } from '../core/rng.js';

export const boat = {
  create(d) { return { spec: d.spec, zones: openZones(d.spec.zones, d.initial, d.carried, d.step), dice: [...d.rng], life: 'ok', cause: '', news: [] /* … */ }; },
  hurt(s, d) {
    if (d.kind === 'underwater') { s.hole += d.holeM2; return { result: 'burst', killed: false, cause: d.cause, zones: [] }; }   // 水下的只給破口，自己收
    const r = spread(s.spec.zones, s.zones, d, { half: s.spec.size.hi[0], roll: () => next(s.dice) });
    if (s.zones.magazine.state === 'destroyed' && s.life === 'ok') { s.life = 'doomed'; return { ...r, killed: true }; }                // 怎麼壞由你決定
    return r;
  },
  set(s, what, v, step) { if (what === 'zone') for (const [k, to] of Object.entries(v)) setZone(s.spec.zones, s.zones, k, to, step); /* power、light、hangar … */ },   // 時間表叫的
  pose(s, body) { body.zones = s.zones; body.life = s.life; body.cause = s.cause; body.news.push(...s.news.splice(0)); /* … */ },
  /* think、control、step … */
};
```
會跑的完整版：`test/zoned.js`（船、飛機、車、火點、跑道段都接上了），用法在 `test/damage.test.js`。

## 一筆傷害（`Damage`，型別在 `public.d.ts`）
- 三格位置是目標自己的座標（右、上、後）：`local` 打在哪、`localDir` 彈往哪走、`localNormal` 打到哪一面。`at`、`dir`、`normal` 是世界座標，給畫面用。
- `spread()` 怎麼分：

| 情形 | 扣哪裡 |
|---|---|
| `radiusM` 大於 0 的爆炸、破片 | 最近的 6 區，各扣 `power × (1 − (距離 ÷ radiusM)²)` |
| 沒有穿深的直擊 | 沿著彈道第一個碰到的那一區 |
| 有穿深（`penMm`）的 | 一路往裡穿，裝甲照斜度變厚，穿不過就停；12 公尺內走到的最裡面那一區挨那一下。結果是 `pen`、`no-pen`、`ricochet`（斜到 75 度以上） |
| 撞擊 `ram` | 和沒有穿深的直擊一樣 |
| `underwater` | 不扣分區 |

- **沒打中、只被波及的**（結果是 `near-miss`）：核心把穿甲彈換成 `blast`、`penMm` 是 `null`，一律照距離遞減，不算打穿；著火的機會也一起遞減。`holeM2` 沒有遞減，水下的自己照 `local`（爆點）與 `radiusM` 算。
- 深水炸彈要傷到裡面的殼：`underwater` 不扣分區，自己把那一筆改成 `{ ...d, kind: 'blast' }` 再叫一次 `spread()`。
- 分區只有三態：`ok` 完好、`suppressed` 壓制、`destroyed` 摧毀。一下打到 `suppress` 點就壓制 `recoverSec` 秒；`hp` 扣光就摧毀，有 `repairSec` 的過那麼久搶修好。**時間到了由核心改回來**，你不用數；`create`、`set` 收到的 `step` 要交給 `openZones()`、`setZone()`，晚進場的、放出來的才會從那一刻開始數。能不能用問 `works(分區, 樣子, 有沒有電)`。
- 分區的格子就是 `hull.json` 的格子，由 `engine/schema/` 放進 `tables.units[].zones`，不讀模型檔。船、潛艦、固定目標的分區有寫 `shape` 時，命中先用外框、再用分區的形狀，彈會從桅杆旁邊飛過去；飛機、車、班只用外框。

## 功勞
- 事件的 `by`、`cause` 一定有；`credit` 是算誰的功勞。沒有人打的（自己撞的、時間表安排的）`by` 寫它自己、沒有 `credit`。你不用填。
- 比對不出來的事推進 `body.news`，核心當步發出去、補上歸屬：`cookoff-start`、`cookoff-cancel`、`chain`、`crack`、`capsize`、`submerge`、`crash`、`collapse`、`blast`。`blast` 寫了 `hurt` 就波及旁邊的，功勞算點火的人。
- 沒了的原因寫在 `body.cause`：

| 寫什麼 | 算誰的 |
|---|---|
| 不寫、`flood`、`capsize`、`break`、`magazine`（被打爆彈藥庫）、`track`（履帶） | 最後打到它的，`cause` 是那一種武器。撞擊也算打到，所以撞出破口、幾分鐘後才進水沉的，照撞上那一刻定的算 |
| `fire`、`burn`、`cook-off` | 最早點火的人；燒到彈藥庫的寫 `cook-off`，不寫 `magazine` |
| `ram`（撞沉）、`collision`（和別艘船、別架飛機相撞） | 照撞上那一刻定的（下一段），中間別人再補幾下也不搶。`ram` 的 `by` 是撞它的那一個，`collision` 的 `by` 是它自己。沒有推過 `ram` 的，照下一列 |
| 其他（`aground` 擱淺、`crash`、`stall`…）＝它自己出事 | `by` 是它自己、`cause` 照你寫的；功勞先給 10 秒內正在逼它的，沒有才給最後打傷它的敵人（中間被自己人擦到的跳過）；只有自己人打傷過，才算那個自己人的 |

- 拿到功勞的那一個自己打中過它，就留著他最後那一下的距離、高度、角度，「250 公尺內打下」這類星星數得到；只是逼它、沒打中的，這幾格是空的，不算；「同一次齊射」「同一趟」也不算。

- 進入 `doomed` 那一步，把細節寫進 `body.why`（`counterFloodLeftM3`、`side`、`etaSec`），核心放進 `life` 事件。火從別艘燒過來的，`ignite` 的 `from` 由核心填。
- 撞上了：推 `news.push({ kind: 'ram', at, massKg, data: { target: 撞到誰 }, hurt: { power, holeM2 } })`，核心走同一個傷害接口，`cause` 是 `ram`、`by` 是撞的那一個。兩邊都受傷的，兩邊各報一筆，撞上那一步就要報。撞多重怎麼算是 4-3b 的事。
- 撞的功勞在撞上那一刻就定，之後幾分鐘才沉也認：敵我對撞算撞的那一個；同一方互撞，先給正在逼它們的（被撞的先看，再看撞它的），沒有才給最後打傷被撞那一艘的敵人，都沒有就算撞的那一個。同一步的撞擊全部照撞上以前的樣子算，不跟著單位編號的先後變；同一步被好幾艘撞到，算最重的那一下。
- **「多重」＝`hurt` 的 `power` 加 `holeM2`**，一樣重的照位置分，不看編號。給真的數字時（4-3b）要看兩個會不會有一個把另一個蓋掉。
- `blast` 的波及也一樣：同一步的先收齊、功勞照事發以前的樣子算好，撞擊先扣、爆炸後扣，都是重的最後扣。沒有人功勞的爆炸（自己出事、時間表安排的）波及到誰，不算在逼它，也不算打傷它的敵人。
- `ram`、`blast` 在 `step` 裡推。在 `hurt` 裡推的（挨撞那一下才爆）不會丟，下一步才報。
- 撞擊的 `hit`：`by` 是撞的那一個，`credit` 可能是逼它的人。「打中了」的提示與命中率看 `by`，不看 `credit`。玩家逼得敵艦互撞，不算玩家「打中」，也不算玩家誤傷；玩家自己開去撞敵艦算打中，撞自己人算誤傷。兩艘自己人相撞、兩邊各報一筆的，玩家那一筆也算誤傷，誰撞誰由 4-3b 定：不該算玩家的就不要報玩家那一筆。
- 讓它沒救的那一個拿走功勞，之後補刀的不搶。沒爆、打不穿、彈開的不算打到。
- 水裡的魚雷會經過 150 公尺以內（3,000 公尺內開始算），就記成「正在逼它」：之後的轉向、丟彈、離場都算射的人。好幾枚一起來，算最快到的那一枚；開過去以後 10 秒就不算了，跑到底也不再算一次。
- 事件的 `hand` ＝玩家親手扣的。連殺只數 `hand`；船上的砲座（`turret`、`gun`、`aa`）打掉一座也算一個，飛行甲板不算；自動防空、友軍打掉的不加也不斷。
- 電腦開槍開砲前，射線 3 度內、比目標近的地方有自己人的**外殼**就不開；打一塊地方的（`attack-area`）照那一塊的中心看。玩家不攔。

## 搭載
兵器表（`unit.json`）寫一次，航母、登陸艦、機場、母機同一套：
```json
"carries": [{ "what": "jet", "count": 12, "order": "fifo", "parallel": 1, "intervalSec": 25, "prepSec": 0, "clearSec": 40, "exit": "deck", "blocking": false }]
```
| 格 | 意思 |
|---|---|
| `exit` | `deck`、`catapult`、`ramp`、`drop`。`layout` 有寫位置就用（`launch`、`catapult`、`ramp`＝［右，後］，`fdY` 甲板高），沒寫照外框推 |
| `intervalSec`、`parallel` | 隔幾秒放一個、同時可以有幾個正在出去 |
| `prepSec` | 放出去以前整備多久；`hangar` 是 `armed` 的第一批不用等 |
| `clearSec` | 壞在門口的多久推開〔預設 40〕；`null`＝等它自己離開（跳板的預設） |
| `blocking` | 前面那一個卡住，後面能不能走；跳板預設擋住 |

- 分隊寫 `more.aboard: "船的分隊"`、`enter: "event"`，開場就在船上，裝不下當場丟例外。沒寫的，下 `launch` 時才上船。
- 命令：`{ to, do: "launch", group, count?, then? }` 一邊走一邊放，不佔用船現在的命令；`{ to, do: "unload", at, then? }` 開到那裡停船（或擱淺）再放。`then` 是放出來以後做什麼。放不了說 `no-hold`。
- `withdraw` 沒寫 `via` 的，有家就飛回家收起來（`leave`，`why: "aboard"`），可以再放（正在墜的不收）；分區帶著上次的樣子，彈和油補滿。原來那一艘收不了就找同一方有空位的，都沒有才離場。玩家正坐著的不自動收。
- **回到船上和離場一樣算清掉**（逼退的功勞給逼它的人）。之後又放出來的，又是要對付的；`cleared` 同一個只數一次，帶到下一段（有帶 `alive`）也認得是同一個；寫了 `segment`、`eachSegment` 的只看那一段。結算的「進過場」照樣數得到它。
- 停放的條件：母艦沉了、停電、橫傾超過 8 度、飛行甲板毀了（跳板、空投不看後三項）；名額滿了就留在上面排隊。
- **停飛以後沒放出來的算清掉**：飛行甲板全毀又修不好的當場算，功勞給弄壞甲板的人；停電、傾斜、甲板還會修好的，滿 60 秒才算〔預設〕。都不加連殺。
- **母艦在前一段沉了（或離場了）、自己還活著的**：帶到下一段，一開場就在外面，沒有母艦，也不佔別艘的位置。飛機從空中開始：分隊自己寫的 `at`，太低就拉到 300 公尺〔預設〕；下了 `launch` 就直接照 `then` 做。叫它撤退，照沒有家的走，飛出場外。母艦都還在卻裝不下的，照舊丟例外。
- 開場機庫寫 `empty` 的：本來在裡面的放不了，後來收進來的可以。
- 母艦沉了，還沒放出來的跟著沒（`cause: "lost-with-carrier"`，功勞算打沉它的人，不加連殺）；母艦離場，它們跟著離場。
- 放出來那一刻，`create` 會再叫一次，`initial.exit` 是從哪裡出去的；陷住寫 `body.aux.bogged`。機庫的樣子變了叫你的 `set(s, 'hangar', 'empty' | 'planes' | 'armed')`。
- 看現在的狀況：`battle.hold(單位編號)`（除錯用）。

## 換座位
兵器表 `seats: [{ seat, preset, takeover }]`。`takeover: false`＝以後才開放，`sit()` 回 `no-takeover`；接口都測過，開放只要改資料。自己那一隊不看這一格。
