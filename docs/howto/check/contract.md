# 接口、模組、做法簿的檢查

都在 `npm run check` 裡，要先跑過 `npm ci --ignore-scripts`。也可以單獨跑。

## 公開接口：`node tools/check/public.js`
| 紅了說什麼 | 怎麼修 |
|---|---|
| `engine/public.d.ts 第 n 行：…` | 宣告本身寫錯，照訊息改 |
| `○○ 沒寫【何時】可以叫` | 在那個函式，或它那一段介面的開頭，寫【何時】 |
| `engine/CONTRACT.md 寫到 ○○，public.d.ts 沒有` | 名稱改過或拿掉了，約定頁跟著改 |
| `modes/…`、`seats/…` 第 n 行 `Property '…' does not exist` | 用了沒公開的東西。先找有沒有現成的；真的不夠，照 `engine/CONTRACT.md` 第 9 節提出來，不要用 `any` 繞 |
| `不可以把型別寫成 any`（`*`、`?`、`Function`、`Object` 也一樣） | 寫明型別。要用的沒有公開，照契約第 9 節提 |
| `○○ 的型別是 any，檢查看不到裡面` | 沒寫 `any` 也會變成 `any`：`JSON.parse()`、沒給型別的 `new Map()`。先放進一個有寫 `@type` 的變數再用 |
| `不可以先轉成 unknown`、`硬轉的型別多了…` | 想拿沒公開的東西。`catch (e)` 的 `e` 可以直接轉 |
| `○○ 交出來的 ModeRules 不對` | 形狀和型別不同。檔案開頭寫 `/** @type {import('../../engine/public.d.ts').ModeRules} */`，訊息會更準 |
| `已鎖的接口：少了／改了 ○○` | 地基鎖住以後才會有。走接口修改案 |

「只列出不擋」的「和主線比，少了／改了 ○○」：還沒鎖以前可以改，用到的地方要在同一筆一起改好。

**`engine/LOCKED.json` 還沒有。** 地基鎖住時才產生。公開接口那一塊放在 `public`，內容就是 `surface(公開接口的全文).out`；檔案格式那一塊由 1-2 定。放進去以後，這支檢查自動改成會擋。

## 依賴方向：`node tools/check/run.js`
引用用 typescript 讀懂以後才判，換寫法（`@import`、跨行、`export … from`、動態載入）一樣看得到。
| 紅了說什麼 | 怎麼修 |
|---|---|
| `用變數決定要載入哪個檔` | 零件、座位包、模擬那一半要寫成固定的字 |
| `路徑的開頭要是固定的字` | 圖與聲音的檔名可以夾變數，開頭要寫出資料夾：``new URL(`./img/${x}.png`, import.meta.url)`` |
| `結算規則不可以有…` | `rules.js` 和它載入的檔都算。時間用步數，亂數與狀態由參數給；檔案層級只放不會變的表 |
| `模擬不可以用真實時間（Date）` | 引擎模擬那一半。真的要看鐘的由外面傳進來 |

## 模組：`node tools/build/index.js --check`
`engine/<塊>/`、`engine/weapons/<種類>/`、`modes/<類型>/`、`seats/<座位>/` 裡只要有程式，就要有 `README.md`（標題下面第一句話說它做什麼）和至少一個 `*.test.js`（或 `.test.mjs`），用 `node:test` 寫。測試放在模組裡，或放 `test/` 底下同名的資料夾。

`npm run check` 最後一步 `node tools/build/index.js --test` 跑的就是它數到的那一份，所以不會「算有、沒有跑」。`○○ 不會被跑到`＝檔名或位置不對（`.spec.js`、`.test.cjs`、`a_test.js`…），改名或搬家。

現在有哪些模組：`npm run index` 產生 `engine/INDEX.md`；或看主線的 `git fetch origin status && git show origin/status:INDEX.md`。

## 做法簿：`node tools/build/practices.js`
| 紅了說什麼 | 怎麼修 |
|---|---|
| `這次改到的檔要照 BP-…（必照）` | 打開那一條看。照了就寫進「照了：」；沒照寫進「沒照：」加「因為…」，並經主控同意 |
| `做法簿第 n 號太舊` | 有一條要立刻換。看目錄，換完再改合併請求內文 |
| `INDEX.md 和各條不同` | `node tools/build/practices.js --write` |
| `改了做法就要把 VERSION 加 1` | 只有主控受理的升級可以改，見 [docs/upgrades/README.md](../../upgrades/README.md) |

改了合併請求的內文，流程會自己重跑。
