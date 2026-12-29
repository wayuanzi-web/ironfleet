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

## 有哪些
| 檔 | 做什麼 |
|---|---|
| `tables/` | 欄位表，格式的正本。一格＝`[型別, 必填, 預設, 能力, 說明]`。條件、命令、動作、動法、接點、效果、語言檔的規則各一張 |
| `shape.js` | 照欄位表查一份資料；打錯字會猜是哪一格 |
| `checks/` | 欄位表寫不出來的規則：接點、任務、無雙、好幾段、補給、互相指的檔 |
| `campaign.js` | `checkCampaign(檔, 資料室)`：先查原文，再把每條鏈 × 兵器 × 無雙展開各查一次 |
| `load.js` | 從代號找到檔、變體、規則包、替換表 |
| `patch.js`、`expand.js` | 補丁，和補丁的先後：兵器 → 無雙 → 史實無雙 → 變化 → 選項 → 題目 → 難度 → 挑戰卡 |
| `migrate.js`、`migrate/` | 舊檔一次升一版 |
| `ready.js` | 補預設、換角度。**整個遊戲只有這裡換角度** |
| `lang.js` | 取字、單位、假語言、語言檔的檢查 |
| `report.js` | 訊息：`bad` 一定擋、`full` 完整檢查才擋、`warn` 提醒、`info` 只列出 |

## 角度
人填的檔是度、順時針為正；`hull.json`、`sink.json` 是弧度、向左為正；`ready()` 出來一律弧度、順時針為正，名字從 `…Deg` 改成 `…Rad`。留著度的只有三個拿來比大小的門檻：`signatureDive.minDeg`、`release.dive`、條件的 `angleDeg`。

## 改格式
加選填的格、代號、放寬範圍：直接改 `tables/`，不升版。改名、刪除、改意思、改預設、選填變必填、收窄：要升版，照 `migrate/index.js` 開頭那三步。鎖住地基以後，`tools/check/format/lock.js` 會比對，少了、改了就擋。
