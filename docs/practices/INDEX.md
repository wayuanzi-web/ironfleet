# 做法簿：第 1 號

自動產生，來源是同資料夾的 `BP-*.md`。不手改；改完跑 `node tools/build/practices.js --write`。

- 開工先找「適用」碰到自己資料夾的，打開那幾條看。「必照」不照要寫理由並經主控同意，「建議」不用。
- 合併請求內文寫一行：`做法簿：第 1 號；照了：BP-…；沒照：BP-…，因為…`。最低可以寫第 1 號。
- 有更好的做法，不直接改這裡，寫提案：[docs/upgrades/README.md](../upgrades/README.md)。

| 編號 | 一句話 | 適用 | 必照 | 生效日期 | 狀態 |
|---|---|---|---|---|---|
| [BP-CORE-001](BP-CORE-001.md) | 武器規則先打假目標，不等真船真飛機 | `engine/weapons/**` | 必照 | 2026-12-29 | 生效 |
| [BP-DATA-001](BP-DATA-001.md) | 加戰役、兵器、模型、文字，一律從 `tools/new-*` 產生器開始填空 | `packs/*/campaigns/**`、`packs/*/units/**`、`packs/*/models/*/*/spec.json`、`packs/*/lang/**` | 必照 | 2026-12-29 | 生效 |
| [BP-FLOW-001](BP-FLOW-001.md) | 交接檔與說明頁在交件之前就推；交件之後不再推 | `**` | 必照 | 2026-12-29 | 生效 |
| [BP-FLOW-002](BP-FLOW-002.md) | 重活交給 GitHub 自動流程，對話線只讀結果表 | `.github/**`、`tools/build/**`、`tools/models/**`、`test/**` | 建議 | 2026-12-29 | 生效 |
| [BP-MODEL-001](BP-MODEL-001.md) | 模型用參數檔加腳本產生，不手改產物；細節分層，等級只是開到第幾層 | `tools/models/**`、`packs/*/models/*/*/params.json`、`packs/*/models/*/*/detail/**` | 必照 | 2026-12-29 | 生效 |
| [BP-MODEL-002](BP-MODEL-002.md) | 骨架做完先凍結接點，馬上交簡單輸出；同一份來源繼續加細節 | `packs/*/models/*/*/params.json` | 必照 | 2026-12-29 | 生效 |
| [BP-MODEL-003](BP-MODEL-003.md) | 做遠距層：先把 2 公分內的頂點焊在一起，丟掉小於 2.5 公尺的零件，再減面 | `tools/models/lib/**` | 必照 | 2026-12-29 | 生效 |
| [BP-MODEL-004](BP-MODEL-004.md) | 合併零件用管線自己的程式，不用 `gltf-transform join` | `tools/models/**` | 必照 | 2026-12-29 | 生效 |
| [BP-MODEL-005](BP-MODEL-005.md) | 網格壓縮永遠是最後一步 | `tools/models/**` | 必照 | 2026-12-29 | 生效 |
| [BP-MODEL-006](BP-MODEL-006.md) | 用「檔案有沒有出來、檢查過不過」判斷 Blender 成功，不看結束代碼 | `tools/models/**` | 必照 | 2026-12-29 | 生效 |
| [BP-TEST-001](BP-TEST-001.md) | 同一台機器最多同時開兩個瀏覽器跑測試 | `tools/**`、`hub/**`、`engine/base/**`、`engine/padkit/**`、`engine/fx/**`、`test/**` | 建議 | 2026-12-29 | 生效 |
