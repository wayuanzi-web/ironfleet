# 從經典版搬來的東西（22 海軍模型，1-5b）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `packs/pacific/models/sea/yamato-1945/source.glb` | `assets/yamato.glb` | A：原檔照搬 |
| `packs/pacific/models/sea/yamato-1945/source-close.glb` | `assets/yamato_cine.glb` | A：原檔照搬（近景） |
| `packs/pacific/models/sea/yamato-1945/source-wreck.glb` | `assets/yamato_wreck.glb` | A：原檔照搬（殘骸） |
| `packs/pacific/units/yamato-1945/sink.src.json` | `tools/phys/yphys.js` 裡大和的預設值 | A：資料拆出來（`fromClassic`） |
| 同一個檔的 `cases`（沉沒情境 8 種） | `tools/phys/yphys.js` 的 `CASES` | A：一字不改（`tools/check/models/yamato5.test.mjs` 比雜湊） |
| `packs/pacific/models/sea/shokaku-1944-06/source.glb` | `assets/shokaku.glb` | A：原檔照搬 |
| `packs/pacific/units/shokaku-1944-06/sink.src.json` | `tools/phys/shokaku.json` | A：資料（`fromClassic`） |
| `packs/pacific/models/sea/zuikaku-1944-10/source.glb` | `assets/zuikaku.glb` | A：原檔照搬 |
| `packs/pacific/units/zuikaku-1944-10/sink.src.json` | `tools/phys/shokaku.json`（翔鶴型共用） | A：資料 |
| `tools/models/patches/zuikaku-1944-10.mjs` | `index.html` 裡姊妹艦差分檔的換貼圖做法 | C：參考重寫 |
| `packs/pacific/models/sea/kagero-1945/source.glb` | `assets/kagero.glb` | A：原檔照搬 |
| `packs/pacific/units/kagero-1945/sink.src.json` | `tools/phys/kagero.json` | A：資料（`fromClassic`） |
