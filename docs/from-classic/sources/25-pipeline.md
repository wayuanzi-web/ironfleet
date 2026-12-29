# 從經典版搬來的東西（25 模型管線，1-4）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `tools/models/lib/names.json` 的 `classicMaterials`、`classicNodes` | 各模型 `.glb` 的材質名、節點名 | C：只抄名稱對照 |
| `tools/models/lib/sink.mjs` 的 `fromClassic`、`toClassic` | `tools/phys/shokaku.json`、`kagero.json`、`ships.json` 的欄位 | C：格式互轉，沒有搬物理 |
| `tools/models/lib/setup-blender.sh` 的套件版本 | 建大和用的環境 | C |
| `tools/models/lib/classic.mjs` 的砲塔轉軸預設 | `tools/build_ship.py` 輸出的附加資料 `turret`、`gun`、`mounts`、`layout` | C |

沒有搬任何模型、貼圖或聲音進 repo。測試要用的 `.glb` 在跑的時候才從公開的經典版只讀抓到 repo 以外（`tools/check/models/classic/fetch.mjs`，推送網址先改成 DISABLED）：

| 用到的歷史版本 | 檔 | 拿來驗什麼 |
|---|---|---|
| `00fc1f2`、`a2a4e7d` | `assets/yamato.glb` | 修補重套、對不上要報錯 |
| `b9f92d4`、`79e59fa` | `assets/a6m5.glb` | 同上，另驗切五塊封口 |
| `3c6898f` | `assets/yamato.glb`、`tools/phys/` 三個檔 | 建置前後清單一致、沉沒資料互轉 |

其他來源：漆色表引用的資料列在 `packs/pacific/liveries/palette.json` 的 `sources`；共用材質全是自己用程式產生。展示頁用 three.js r160（MIT，授權檔一起放進展示頁），裝在 `node_modules`，不進 repo。
