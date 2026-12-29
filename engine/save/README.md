# engine/save：存檔

設定、戰績、進度、打到一半的存檔與備份碼；存不進去也照玩，一律不丟例外。

```js
import { openSave } from './engine/save/index.js';
const save = openSave({ preview, engine, schema, content: s => 這一場現在的內容雜湊, onFail: what => 提示一句 });
```
公開的函式照 `engine/public.d.ts` 的 `SaveStore`，另外多四個給外殼用：
| 函式 | 做什麼 |
|---|---|
| `latest()` | 「接著打」一次問完：比較新的自動存檔 → 另一份 → 這一段的開頭 → 只剩整場紀錄；`why` 說最新那一份為什麼不能用 |
| `times(key)` | 這個戰績鍵打完過幾次 |
| `persist()` | 向瀏覽器要求長期保存 |
| `lasting` | 這支手機有沒有瀏覽器資料庫；沒有的話交戰存檔只在這次開著時有效 |

| 內容 | 名字（試玩頁把 `ironfleet_` 換成 `ironfleet_pv_`） | 放哪 |
|---|---|---|
| 設定 | `ironfleet_set_main` | localStorage |
| 戰績、進度 | `ironfleet_rec_main`、`ironfleet_prog_main`，各有 `.a`、`.b` 兩格輪流寫 | localStorage |
| 三格交戰存檔、整場紀錄 | 資料庫 `ironfleet_battle` | IndexedDB |

- 原因代號：`none` 沒有、`expired` 超過 7 天、`broken` 壞掉、`engine`／`schema`／`content` 版本不同；備份碼另有 `not-code`、`newer`。
- 整場紀錄往前走一步，三格交戰存檔在同一筆交易裡清掉；正在壓縮、還沒寫的那一份也作廢。
- 匯入備份碼：戰績逐筆取好的、進度合起來、設定照備份的。
- **加一格設定**：`settings.js` 的 `DEFAULTS` 加預設值，舊存檔自動補上。**改一格的意思**：版號加 1，在 `UP` 加一條升級。

測試：`node --test test/save/*.test.mjs`。
