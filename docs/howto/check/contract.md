# 接口、模組、做法簿的檢查

都在 `npm run check` 裡，要先跑過 `npm ci --ignore-scripts`。也可以單獨跑。

## 公開接口：`node tools/check/public.js`
| 紅了說什麼 | 怎麼修 |
|---|---|
| `engine/public.d.ts 第 n 行：…` | 宣告本身寫錯，照訊息改 |
| `○○ 沒寫【何時】可以叫` | 在那個函式，或它那一段介面的開頭，寫【何時】 |
| `engine/CONTRACT.md 寫到 ○○，public.d.ts 沒有` | 名稱改過或拿掉了，約定頁跟著改 |
| `modes/…`、`seats/…` 第 n 行 `Property '…' does not exist` | 用了沒公開的東西。先找有沒有現成的；真的不夠，照 `engine/CONTRACT.md` 第 9 節提出來，不要用 `any` 繞 |
| `○○ 交出來的 ModeRules 不對` | 形狀和型別不同。檔案開頭寫 `/** @type {import('../../engine/public.d.ts').ModeRules} */`，訊息會更準 |
| `已鎖的接口：少了／改了 ○○` | 地基鎖住以後才會有。走接口修改案 |

「只列出不擋」的「和主線比，少了／改了 ○○」：還沒鎖以前可以改，用到的地方要在同一筆一起改好。

**`engine/LOCKED.json` 還沒有。** 地基鎖住時才產生。公開接口那一塊放在 `public`，內容就是 `surface(公開接口的全文).out`；檔案格式那一塊由 1-2 定。放進去以後，這支檢查自動改成會擋。

## 模組：`node tools/build/index.js --check`
`engine/<塊>/`、`engine/weapons/<種類>/`、`modes/<類型>/`、`seats/<座位>/` 裡只要有程式，就要有 `README.md`（標題下面第一句話說它做什麼）和至少一個 `*.test.js`。測試放在模組裡，或放 `test/` 底下同名的資料夾。

現在有哪些模組：`npm run index` 產生 `engine/INDEX.md`；或看主線的 `git fetch origin status && git show origin/status:INDEX.md`。

## 做法簿：`node tools/build/practices.js`
| 紅了說什麼 | 怎麼修 |
|---|---|
| `這次改到的檔要照 BP-…（必照）` | 打開那一條看。照了就寫進「照了：」；沒照寫進「沒照：」加「因為…」，並經主控同意 |
| `做法簿第 n 號太舊` | 有一條要立刻換。看目錄，換完再改合併請求內文 |
| `INDEX.md 和各條不同` | `node tools/build/practices.js --write` |
| `改了做法就要把 VERSION 加 1` | 只有主控受理的升級可以改，見 [docs/upgrades/README.md](../../upgrades/README.md) |

改了合併請求的內文，流程會自己重跑。
