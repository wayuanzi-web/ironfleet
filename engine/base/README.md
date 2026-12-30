# engine/base：底座

把模擬的快照畫出來、放聲音、下載與釋放模型，手機切出去再回來也接得上；只有外殼叫它。

入口只有一支：`openBase()`（`index.js`）。玩法零件與座位包不直接碰這裡，走外殼給的 `api`。

## 怎麼接
```js
import { openBase } from './engine/base/index.js';
const base = openBase({
  canvas, limits, tier: settings.view.quality, saver: settings.data.saver, volume: settings.volume,
  catalog: { row: id => 清單, size: id => [寬, 高, 長], points: id => ({ 接點: [x, y, z] }) },
  asset: file => `assets/${file}`,
  life: { hold: () => port.requestRate({ by: 'pause', want: 0 }), save: why => 存一份, say: (state, left) => 顯示 },
});
const chain = base.scope.open('chain'), seg = chain.open('seg');
base.plan(下載計畫);                       // 開打前必要的、背景分批的
await seg.model('example.cruiser', 'close'); // 拿到把手就可以開打；細的層自己在背景補
base.world(worldView, { surface, ground });  // engine/world 交過來的海、天、地面；環境、遮蔽區、彈坑底座每一格自己從快照帶過去，佔的記憶體也記帳
base.phase('seg-1', 'fight');                // 從這一刻起背景才開始抓
// 每一格
const cam = base.look(f, seat.camera(f));    // 內插、鏡頭
fx.frame(f, cam);
base.paint(f);                               // 畫、放聲音、背景下載往前走
```
換段：`base.phase(代號, 'between')` → `seg.close()` → 開下一個 `seg`。

## 裡面有什麼
| 檔 | 做什麼 |
|---|---|
| `ledger.js` | 記憶體記帳。主畫面的緩衝、影子、小窗、實例都算；到八成照順序請人放，放到七成二停 |
| `load/fetch.js` | 下載：重試 1、2、4 秒；雜湊不對或回應是錯的就繞過快取 |
| `load/scope.js` | 誰要的東西：`app`、`chain`、`seg` 三層，關掉就減一次引用 |
| `load/plan.js` | 背景分批：時機、同一刻 16 MB、整場 32 MB（固定畫質檔與省流量才守，自動與不限只看記憶體） |
| `draw/models.js` | 一個模型的方塊 → 遠層 → 平常層 → 近景一段一段；殘骸、座艙另外要 |
| `draw/gltf.js`、`draw/textures.js` | 讀模型檔；貼圖全場只有一份，先一半尺寸再換原尺寸 |
| `draw/herd.js`、`draw/pick.js` | 同一個模型的同一層一次畫完；誰用哪一層、近景給誰 |
| `draw/view.js`、`draw/fog.js` | 三趟畫：世界 → 自己的座艙 → 小窗；影子、燈、霧、上傳每格 2 毫秒 |
| `draw/pose.js`、`draw/camera.js` | 兩步之間的內插；鏡頭 |
| `sound/` | `mix.js` 誰能響、`synth.js` 合成、`index.js` 接瀏覽器 |
| `life/guard.js` | 切到背景、回來、圖形環境中斷、倒數、救不回來就重載 |
| `offline/worker.js`、`offline/page.js` | 離線程式的兩邊 |
| `vendor.json` | 打包要一起帶的外部檔 |

## 鏡頭的約定（座位包看這裡）
- `look: { yaw, pitch }` 是**相對掛的東西**：`up: "world"` 只跟航向，`up: "body"` 連翻滾一起跟。`on: { at }` 沒有方向，就是相對世界。
- `chase`、`orbit`、`projectile` 繞著它轉；`cockpit`、`scope`、`fixed` 眼睛不動、只轉頭。
- 方向順時針為正（往右看是正的），俯仰往上為正。
- `cockpit`、`scope` 而且掛在自己身上時，自己那一台另外畫一趟（近 0.05 公尺），所以近處不會被切掉。

## 材質的約定（`look/` 看這裡）
- `openBase({ look: (material, id) => … })`：每個材質進場前叫一次。可以改參數、可以設 `onBeforeCompile`；設了就要一起給 `customProgramCacheKey`。霧接在它後面。
- 整套外觀已經做好：`openBase({ look: makeLook({ … }) })`，見 [look/README.md](look/README.md)。它除了是函式，還可以帶 `shape`（讀完、登記材質以前）、`marked`＋`mark`（每一台多帶四個數字）、`frame`、`light`、`world`、`lost`、`close`，底座有看到才叫。
- 頂點顏色是髒污的遮罩，除非清單的 `flags.vertexPaint` 是真的；不是的話底座先把 `vertexColors` 關掉，要用遮罩自己打開讀。

## 切好的塊：飛機散開時
模型檔裡帶 `extras.piece` 的節點（`draw/cuts.js`）平常不畫，和那一層一起載入、一起放掉。
- `base.cuts.of(哪一型)`：`{ 塊的名字: 中心在整架的哪裡 }`；沒有切塊、還沒載到是 null。`base.cuts.show(清單)`：每一格整批交來要畫的塊。整個 `base.cuts` 交給 `makeFx({ own })` 就接好了。
- 材質和整架共用一份，所以塗裝、受損、霧、影子、小窗都一樣；多的只有網格。會動的零件（整串）跟著離它最近的那一塊。
- 認得出來的條件：整架那一片叫 `intact` 或 `intact_m`；塊叫 `body`、`nose`、`tail`、`wingL`、`wingR`，切七塊的再加外翼 `wingLo`、`wingRo`；遠層的名字可以加 `_m`，或在附加資料寫 `of` 指到平常版的名字。湊不齊就當沒有。
- 斷口燻黑多寬照 `cut_〈塊的名字〉` 那幾個接點；沒有接點的那個面不燻黑，其他照常。

## 遠層的零件：`of`
遠層的節點在附加資料寫 `of`，就當成平常版那個名字的零件：`parts` 給那個名字的角度它就轉，`off` 裡有那個名字它就不畫。沒寫 `of` 的照節點自己的名字，和以前一樣。三個遠層在同一個檔，同名的節點會被載入器改名，所以不能靠節點名字。模型怎麼寫、哪些會擋，看 `docs/howto/models/format.md`「遠距層裡能單獨動的零件」。

附加資料寫 `blur` 的節點是轉盤：那根軸轉快了，葉片讓開、換成它（寫法在 `docs/howto/models/format.md`）。`parts` 要給**累計的角度**，不取一圈的餘數；`pose.js` 用前後兩步的差算看起來的轉速（乘過 `snap.rate`），放在 `parts` 的 `<軸>/s`，`herd.js` 照它決定兩邊各畫幾成。沒寫 `blur` 的模型不會多這一格。

## 換掉、加東西
- 近景多開幾種：改 `base.quality.closeModels`（`null`＝不限）。解析度、小窗頻率、`coarser`（整體退幾層）也在這裡，下一格生效。
- 最細的那一份給幾個：`base.quality.finest`。固定三檔是 1：貼著地面看就給場景近圈，兵器近景先讓，其他時候給兵器；自動與不限是 2，兩個都給。
- 別的東西也想在記憶體不夠時讓位：`base.pressure('left-scene-near', need => 放掉幾位元組)`，代號用上限檔 `guard.memory.order` 的。
- 新的一種要下載的東西：`openBase({ kinds: { terrain: (id, signal) => ({ value, free, solo: true }) } })`，再用 `scope.take('terrain', id)`。要用底座的下載與記帳，`kinds` 給函式：`({ get, ledger }) => ({ … })`。
- 新聲音：給 `sounds: { 代號: 配方 }`，種類見 `sound/synth.js` 開頭。
- 要比底座更悶：`base.sound.play(代號, { at }, { cut: 赫茲 })`，和底座照距離算的取比較低的那一個；沒交就照底座的。

## 測試
`node --test test/base/*.test.*`。`browser.test.mjs` 會開一個瀏覽器，用軟體畫圖，所以它的速度不代表手機。
