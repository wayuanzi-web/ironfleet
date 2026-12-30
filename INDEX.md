# 引擎現在有哪些模組

自動產生（`npm run index`），來源是各模組的 `README.md` 與程式。不手改、不進主線。

約定看 [CONTRACT.md](https://github.com/wayuanzi-web/ironfleet/blob/main/engine/CONTRACT.md)，函式與型別看 [public.d.ts](https://github.com/wayuanzi-web/ironfleet/blob/main/engine/public.d.ts)。

| 模組 | 做什麼 | 主人 | 匯出 | 測試檔 |
|---|---|---|---|---|
| `engine/air/` | 飛行力學、玩家的手感、自動拉起、電腦平飛與轉向；一架一包純資料，不碰畫面，不知道自己是哪一型、誰在開。 | 01 | `feels` `openHand` `level` `fly` `whyStunt` `startStunt` `stunt` `G0` `lerpTo` `numbers` `open` `E` …共 27 個 | 5 |
| `engine/base/` | 把模擬的快照畫出來、放聲音、下載與釋放模型，手機切出去再回來也接得上；只有外殼叫它。 | 09 | `FAR` `lookQuat` `tallFov` `makeCamera` `withCuts` `cutsOf` `fogDepth` `fogGlsl` `makeFog` `placesOf` `makeReader` `poseMovers` …共 101 個 | 13 |
| `engine/core/` | 一場交戰從開到收：時鐘、單位名冊、陣營、命令、座位、會變的世界、條件、時間表、收場、存檔與重播；不碰畫面，在沒有瀏覽器的地方也能跑。 | 07 | `spans` `taskLeaves` `across` `BLEND` `playerRole` `openSim` `carryIn` `howMany` `applyCarry` `stepId` `playedSec` `countsOf` …共 180 個 | 38 |
| `engine/fx/` | 收模擬的事件與快照，決定演哪一個效果、多大、多細，交給一批粒子和一批貼花畫出來，順便出聲、震動、給光。只讀模擬，不寫回；拿掉整套，模擬的結果一步都不變。 | 27 | `makeEars` `makeWarm` `cutoff` `layersOf` `secOf` `fuse` `MARKS` `RECIPES` `SETS` `SOUNDS` `recipeOf` `bigger` …共 189 個 | 19 |
| `engine/padkit/` | 把「座位檔＋版面檔＋字」變成畫面上的鍵，把手指、鍵盤、體感變成動作。外殼只叫 `openPad()`（`index.js`）和 `openPanels()`（`panels/index.js`，設定、暫停、結算這些整頁的）；座位包與玩法零件不直接碰這裡，走 `api`。 | 09 | `checkPad` `unreachable` `MAX_STEPS` `lit` `checkSteps` `makeCoach` `rusty` `NOW_SEC` `dangers` `bearing` `bigMap` `DOTS` …共 127 個 | 17 |
| `engine/save/` | 設定、戰績、進度、打到一半的存檔與備份碼；存不進去也照玩，一律不丟例外。 | 09 | `makeVault` `memoryVault` `KEEP_DAYS` `openSave` `DEFAULTS` `UP` `lift` `mend` `complete` `crc` `to64` `from64` …共 20 個 | 1 |
| `engine/schema/` | 把內容包的檔（戰役、兵器、場景、語言檔…）查過、升到現在的版本、展開成要打的那一種，再換成引擎用的寫法。 | 08 | `openCampaign` `checkCampaign` `mixesOf` `selfCross` `kindOf` `reachOf` `checkAnchor` `checkAnchorFile` `frozenDiff` `newer` `isBlank` `unsourced` …共 180 個 | 6 |
| `engine/ship/` | 算一艘船中彈以後怎麼進水、傾斜、扶正、翻覆、斷裂、殉爆，直到沉或擱淺；模擬裡只有這一份。 | 03 | `run` `TUNABLE` `FULL_FIRE` `AIR_SEC` `HULL_AIR_WAIT_SEC` `toPhys` `tune` `generic` `makeFlood` `KNOBS` `makePhysics` `recorder` …共 18 個 | 11 |
| `engine/world/` | 回答「這裡地面多高、浪多高、看不看得到、多亮、風往哪吹」，再把同一份資料畫出來。 | 09 | `EDGE` `RAIN_RADAR` `dense` `veil` `groundCells` `N` `SOFT` `THICK` `bake` `HOLES` `punch` `makeClouds` …共 94 個 | 15 |
| `modes/strike/` | （沒有說明） | 01 | — | 0 |
| `seats/air/` | （沒有說明） | 01 | — | 0 |
| `seats/bomber/` | （沒有說明） | 01 | — | 0 |
| `seats/infantry/` | （沒有說明） | 04 | — | 0 |
| `seats/ship/` | （沒有說明） | 03 | — | 0 |
| `seats/sub/` | （沒有說明） | 02 | — | 0 |
| `seats/tank/` | （沒有說明） | 04 | — | 0 |

引擎能力：做完 13 項、做了一部分 7 項、還沒做 78 項。清單在 `docs/caps.json`。
