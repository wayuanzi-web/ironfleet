# 內容包的格式檢查

`npm run check:content` 會把每一份內容包的檔查過一遍；只看一份用草稿檢查。格式的正本是 `engine/schema/tables/`，每一格的說明在 `docs/plans/08-content-format.md` 附錄 A。

## 指令
| 指令 | 做什麼 |
|---|---|
| `node tools/check/draft.js <檔>` | 只看一份。還沒做的能力、還沒有的檔只提醒；格子寫錯照樣擋 |
| `… --full` | 和合併前（`check:content`）同一套：缺的都擋；還沒做的能力，戰役檔自己填的才擋，兵器、船體、場景裡的只列出 |
| `… --all` | 連「只列出」的也印 |
| `node tools/new-text.js <戰役檔>` | 語言檔缺的句子先放「（待填）」 |
| `node tools/check/format/budget-table.js [--write]` | 每一段的名額與模型用量，寫到 `docs/reviews/budget.md` |
| `node tools/check/format/migrate.js [--write]` | 把舊版的檔升到現在這一版 |
| `node tools/check/format/lock.js` | 和已鎖的格式比。地基鎖住以前沒有東西可比 |

## 檔放在哪裡，就當哪一種查
| 位置 | 種類 |
|---|---|
| `packs/<包>/campaigns/<戰役>.json` | 戰役檔 |
| `packs/<包>/units/<代號>/unit.json`、`weapon.json` | 兵器表、武器 |
| 同一個資料夾的 `hull.json`、`sink.json` | 船體、沉沒檔（模型管線產生，不手改） |
| `packs/<包>/terrain/<場景>/terrain.json`、`anchors.json` | 場景、接點 |
| `packs/<包>/rules/<代號>.json`；`packs/common/rules/` 的 `ground` `score` `ammo` `sink` | 規則包（年份）；四張共用表 |
| `packs/<包>/lang/<語言>/*.json`、`units/<代號>/text.<語言>.json` | 語言檔 |
| `packs/<包>/pack.json`、`timeline.json`、`overrides/<戰役>.json` | 包、時間線、替換表 |
| `packs/common/fx/<編號>/fx.json`、`modes/<類型>/mode.json` | 效果、玩法零件 |

## 記號
`✗` 要改；`△` 提醒；`・` 只列出，不用改到沒有。第一行是檔和那一格，第二行是原因；結尾的括號是在哪一種玩法展開以後才看到的。

什麼時候「缺的」會擋：戰役的 `tier` 是 `public`，或任何一種兵器的 `status` 是 `trial`、`done`。還在設計的只提醒。

## 常見的
| 訊息 | 怎麼改 |
|---|---|
| `沒有這一格，是不是 …` | 打錯字，或放錯層 |
| `看起來填成弧度了` | 人填的檔一律寫度 |
| `兩筆補丁…同一格`（說「第 n 筆」） | 同一層只留一筆；要後面蓋前面，寫到不同層 |
| `場景 … 沒有接點 …` | 拼錯，或請 26 在場景加；凍結以後只准加 |
| `點名彈種、枚數只准寫在 goal.historic` | 穿越、無雙不限武器，換成看結果的條件 |
| `敵軍要和穿越無雙一樣` | 史實無雙只能動 `playerBoost`、時間與玩家的開場位置。兩種兵器各走各的段時也逐段比：第幾段對第幾段，分隊代號、數量、命令、倍增底數都要相同 |
| `不可以寫死座標` | 有場景的段一律用接點；選項裡的命令、覆蓋格、返航點也算 |
| `沒有分區`、`沒有掛載`、`沒有部位` | 照那個兵器的 `hull.json`、`sink.json`、`unit.json` 的名字寫。`part` 也可以寫一整類，例如 `aa` |
| `鎖住的場，語言檔名一定要和代號相同` | 標題有沒有藏好，是照檔名去看的 |
| `超過名額…沒寫理由` | 只列出。覺得值得就在那一段寫 `budget` 與 `why` |
| `不知道相對哪一個` | `offset.of` 那一隊有好幾艘。拆出一艘當中心，其他的另外一隊 |
| `會疊在一起`、`開場離中心…超出`、`目的地離中心…超出` | 換算以後的位置不行，結尾的括號是哪一種變化。改 `fwdM`、`rightM`，或把 `aheadM` 改短 |
| `…秒就到目的地` | 只提醒：船隊會提早停下來。把 `aheadM` 改長 |
| `一種都沒有` | 變化的 `arms`、`rampage` 和這一場開放的玩法對不起來，永遠用不到 |
| `天氣（或時間）不可以動到…` | 那一格開戰前選的變化改到了它不可以動的；冒號後面是哪一格。敵人「最晚第幾秒才到」「不一定會來」＝進場時間改過頭了，界線在 `add-campaign.md`「開戰前給玩家選的天氣與時間」。要改這些就另做一場或做成挑戰卡 |
| `還不在公開名單上` | 主線只放 `tools/check/public.json` 上的場。先公開那一場，再加這一格；不要留空位或註記 |
| `少了終戰卡` | 主線最後一定有一格 `{"card": "line.card.…", "end": true}` |
| `玩家選了它就開不了` | 主線這一格寫了 `role`、沒寫 `arms`：玩家選哪一種兵器都要有這個角色。寫死 `arms`，或換一個兩種都有的角色 |
| `CAP-… 還沒做` | 先做完那個能力，或那一格先不寫 |
| `不能共用 … 那一句` | 兩段的星星條件不同，語言檔照訊息給的代號另寫一句 |

## 星星說明的代號
戰役檔不用寫，照這個規則找：先 `<戰役>.star.<段>.<角色>.<格>.<1–3>`（整條鏈一份任務的，`<段>.<角色>` 換成鏈的代號），沒有再用 `<戰役>.star.<格>.<1–3>`。`<格>` 是 `historic`、`breakthrough`、`rampage`、`common`。條件都一樣才能共用一句。

## 加一條規則
1. 一格就看得出來的，改 `engine/schema/tables/` 的型別；要看整份檔的，寫進 `engine/schema/checks/`。
2. 在 `packs/_fake/bad/*.json` 加一筆故意寫錯的：從哪一份改、改哪一格、訊息要指到哪裡、要有哪幾個字。
3. `node --test "tools/check/test/format-*.test.js"`。

場次編號才有的例外（准有任務物件、不做連殺）在 `tools/check/format/settings.json`，引擎不認識場次。
