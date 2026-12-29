// 效果：模擬交給畫面的 impact、效果檔 fx.json 的共同欄位。
// 一格＝[型別, 必填, 預設, 能力, 說明]。效果檔的 lenS、drive、looks、parts 由特效線自己的檢查（tools/check/fx/）看內容。
import { T, MUST, MAY } from './types.js';
const { str, bool, code, fx, num, int, en, list, map, tup, any, o, pos } = T;
const v3 = tup(num(), num(), num());
export const MEDIUMS = ['air', 'surface', 'under', 'ground', 'skin', 'inside'];
export const MATS = ['steel', 'wood', 'concrete', 'sand', 'coral', 'soil', 'mud', 'rock', 'grass', 'water', 'fuel', 'none'];
export const RESULTS = ['burst', 'pen', 'no-pen', 'ricochet', 'dud', 'near-miss', 'through'];
export const HITTERS = ['gun', 'bomb', 'rocket', 'missile', 'torpedo', 'depth', 'shell', 'flak', 'ram', 'cook-off'];
export default {
  impact: {
    fx: [fx, MAY, '照 `defaults.json` 查', 'CAP-97'],
    at: [v3, MUST, '—', 'CAP-97', '在哪裡'],
    vel: [v3, MUST, '—', 'CAP-97', '彈的速度與方向'],
    normal: [v3, MUST, '—', 'CAP-97', '打到的那一面朝哪邊'],
    chargeKg: [num(0), MUST, '—', 'CAP-97', '換算成 TNT 幾公斤；沒有爆炸是 0'],
    weapon: [en(...HITTERS), MUST, '—', 'CAP-97'],
    result: [en(...RESULTS), MUST, '—', 'CAP-97'],
    medium: [en(...MEDIUMS), MUST, '—', 'CAP-97'],
    mat: [en(...MATS), MUST, '—', 'CAP-97'],
    depthM: [num(0), MUST, '—', 'CAP-97', '在水下或內部多深'],
    radiusM: [num(0), MUST, '—', 'CAP-97', '有效半徑'],
    massKg: [num(0), MAY, '—', 'CAP-97'],
    fuelKg: [num(0), MAY, '—', 'CAP-97'],
    fire: [num(0, 1), MAY, '—', 'CAP-97'],
    seed: [int(0), MUST, '—', 'CAP-97', '效果的亂數種子'],
  },
  大爆炸: {
    at: [pos, MUST, '—', 'CAP-70'],
    radiusM: [num(0), MUST, '—', 'CAP-70'],
    power: [num(0), MUST, '—', 'CAP-70'],
    soundDelay: [bool, MAY, '`true`', 'CAP-70', '震波照音速晚到'],
    fx: [fx, MAY, '那一類的預設', 'CAP-97'],
  },
  效果檔: {
    id: [fx, MUST, '—', 'CAP-97', '和資料夾同名'],
    schema: [int(1), MUST, '—', ''],
    family: [code, MUST, '—', 'CAP-97', '編號點號前面那一段'],
    level: [int(1, 5), MUST, '—', ''],
    targetLevel: [int(1, 5), MUST, '—', ''],
    flags: [map(bool), MAY, '`{}`', '', '`proxy`＝替身'],
    reads: [list(en('chargeKg', 'medium', 'mat', 'depthM', 'radiusM', 'result', 'vel', 'normal', 'weapon', 'massKg', 'fuelKg', 'fire')), MUST, '—', 'CAP-97', '`blast`、`splash` 兩族一定要有 `chargeKg` 與 `medium`'],
    priority: [int(1, 3), MUST, '—', 'CAP-97', '擠滿時 1 先退、3 不退'],
    then: [list(fx), MAY, '`[]`', 'CAP-97', '演完接著演'],
    cost: [map(o('效果成本'), '圈'), MUST, '—', 'CAP-97'],
    lightSec: [num(0), MAY, '`0`', 'CAP-97'],
    sound: [code, MAY, '—', ''],
    shake: [bool, MAY, '`false`', ''],
    moved: [map(fx, '舊編號'), MAY, '`{}`', 'CAP-97', '改名：舊編號 → 新編號'],
    lenS: [any, MAY, '—', ''],
    lenM: [any, MAY, '—', ''],
    drive: [any, MAY, '—', ''],
    looks: [any, MAY, '—', ''],
    parts: [any, MAY, '—', ''],
    note: [str, MAY, '—', ''],
  },
  效果成本: {
    particles: [int(0), MUST, '—', 'CAP-97'],
    draws: [int(0), MUST, '—', 'CAP-97', '比共用批次多出來的'],
    tris: [int(0), MUST, '—', 'CAP-97'],
  },
};
