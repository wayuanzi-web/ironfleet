# 從經典版搬來的東西（25 模型管線，1-4a 拆大和的建模腳本）

經典版提交一律是 `3c6898f7f90b3d157f15098b6219c9a53b3dcd20`。方式照手冊4「從經典版拿東西」：A 直接搬、B 換接口、C 參考重寫。

| 新檔 | 經典版的哪個檔 | 方式 |
|---|---|---|
| `tools/models/baseline/yamato-1945.json` | 用沒有改過的 `tools/build_ship.py`、`wreck_build.py`、`yamato.json` 重建三個檔，再量出來的清單 | C：只有數字與雜湊 |
| `packs/pacific/models/sea/yamato-1945/params.json`、`ship.json`、`zones.json`、`wreck.json` | `tools/yamato.json`、`zones.json`、`wreck.json` | A：數值沒動，只改註解裡的檔名；站位與船殼換成標準格式放 `params.json`，原本寫死在程式裡的大和數字也搬過去 |
| `tools/models/lib/ship.py` | `tools/build_ship.py` | B：改成明確引用下面各檔；內容與順序沒動 |
| `tools/models/lib/geom.py`、`lod.py`、`export.py`、`materials.py`、`session.py` | `tools/build_ship.py` 的幾何工具、合併減面、輸出、材質 | B |
| `tools/models/lib/textures.py`、`shade.py` | `tools/build_ship.py` 的平鋪貼圖、整船貼圖、頂點陰影 | B |
| `tools/models/lib/templates/ship_hull.py` | `tools/build_ship.py` 的船殼放樣、舷窗 | B：大和的數字全部改讀參數 |
| `tools/models/lib/templates/ship_super.py`、`bridge_jp.py` | `tools/build_ship.py` 的甲板室、艦橋、煙囪、桅、後部艦橋 | B：大和的數字全部改讀參數 |
| `tools/models/lib/templates/bow_jp.py`、`ship_deck.py`、`flags.py` | `tools/build_ship.py` 的艦首、錨具、甲板小零件、欄杆、纜線、旗 | B：大和的位置全部改讀 `ship.json` |
| `tools/models/lib/parts/jp_guns.py`、`jp_turret.py` | `tools/build_ship.py` 的砲塔、砲衣、機砲、高角砲 | B：外形數字搬到零件的 `params.json` |
| `tools/models/lib/parts/jp_deck.py`、`jp_radar.py`、`jp_plane.py` | `tools/build_ship.py` 的彈射器、起重機、轉車台、電探、零式水偵 | B：尺寸搬到零件的 `params.json` |
| `tools/models/lib/parts/jp_boats.py` 的 `bay_boat` | `tools/build_ship.py` 的艇庫小艇 | A（同檔的 `boat` 是新寫的） |
| `packs/pacific/models/parts/jp-*/` | `tools/yamato.json` 的 `mainShape`、`secShape` | A：外形沒改；轉動範圍與速度另查，出處在各自的 `refs.json` |
| `tools/models/lib/audit.py` | `tools/cine/audit_parts.py` | B |
| `tools/models/lib/wreck.py`、`glass.py` | `tools/wreck_build.py`、`tools/cine/work_glass/tower_glaze.py` | B：原本靠共用的全域變數，改成明確引用 |
