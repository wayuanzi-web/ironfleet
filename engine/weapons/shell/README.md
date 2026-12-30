# 艦砲彈與高射砲彈
`shell` 打水面、`flak` 打天上：從那一座砲口朝提前點射，之後只有重力和空氣阻力。命中、傷害、爆炸都由核心算。

```js
import { shell, flak } from './engine/weapons/shell/index.js';
const core = makeCore({ weapons: { shell, flak, … }, … });
```
- 從哪裡射、瞄得多偏：開火那一筆的 `gun`（`engine/core/README.md`〈一個單位好幾十座砲〉）。沒寫 `gun` 的從單位中心射，散布用武器檔的 `dispersion.deflFrac`。
- `flak` 的引信定在算好的那一刻，準不準看 `dispersion.rangeFrac`（飛行秒數差幾成）；到了就炸，波及半徑看 `damage.radiusM`。
- 不能射的原因：`too-far`（`release.maxRangeM`）、`too-close`（`release.minRangeM`）、`release-low`（目標低於 `floorM`）。
- 提前點與彈道和飛機的機砲共用 `engine/weapons/gun/` 的 `lead`、`fall`。`lead` 不算阻力，`dragK` 大的武器遠距離會偏近。

還沒做：跨射修正、穿甲表、彈種（第 8 階段）。測試在 `test/engine/weapons/shell/`。
