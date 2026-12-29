# 引擎現在有哪些模組

自動產生（`npm run index`），來源是各模組的 `README.md` 與程式。不手改、不進主線。

約定看 [CONTRACT.md](https://github.com/wayuanzi-web/ironfleet/blob/main/engine/CONTRACT.md)，函式與型別看 [public.d.ts](https://github.com/wayuanzi-web/ironfleet/blob/main/engine/public.d.ts)。

| 模組 | 做什麼 | 主人 | 匯出 | 測試檔 |
|---|---|---|---|---|
| `engine/world/` | 回答「這裡地面多高、浪多高、看不看得到、多亮、風往哪吹」，再把同一份資料畫出來。 | 09 | `EDGE` `RAIN_RADAR` `dense` `veil` `groundCells` `N` `SOFT` `THICK` `bake` `HOLES` `punch` `makeClouds` …共 72 個 | 10 |

引擎能力：做完 1 項、做了一部分 1 項、還沒做 96 項。清單在 `docs/caps.json`。
