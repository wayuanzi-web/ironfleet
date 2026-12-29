# 從經典版搬來的東西（01 試搬玩家飛行，0-4）

檔案都在分支 `line/01-flight-trial` 的 `trial/01-flight/`，**不在主線**。經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。
方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔名 | 經典版的哪個檔 | 哪一筆提交 | 方式 |
|---|---|---|---|
| src/flight.js | index.html（`AC`、`P`、`clOf` 到 `simStep`、`trick`、`TFP`、`lsoZone`…） | 同上 | B：由 `tools/port-flight.js` 切出來，改 14 處 |
| src/pads.js | index.html 4669–4720（油門、搖桿、體感） | 同上 | B |
| src/view.js 的鏡頭與噴嘴 | index.html 6520 `updCam`、`setupNoz`、`updNoz` | 同上 | C，數字照抄 |
| src/range.js 的機砲數字 | index.html `updWorld`（射速、初速、散布、命中半徑） | 同上 | C，數字照抄；靶機是新寫的 |
| src/sound.js | index.html 4600–4655 | 同上 | C |
| test/golden.js | test/golden.js | 同上 | A |
| test/lib.js | test/lib.js | 同上 | A，存檔名改成 `ironfleet_pv_` |
| test/baseline/*.json | 用經典版跑出來的紀錄 | 同上 | 實測資料 |
| assets/fa18e.glb | assets/fa18e.glb | 同上 | A：經典版自己做的模型 |
| vendor/three.module.min.js、vendor/addons/ | vendor/（three.js r160，MIT，授權檔一起放） | 同上 | A |

不是搬來的、這次新寫的：`index.html`、`src/layout.js`（照手冊6 的座標）、`src/hud.js`、`src/save.js`、`src/headless.js`、`src/main.js`，以及其他測試。
