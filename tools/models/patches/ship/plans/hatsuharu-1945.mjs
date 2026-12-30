// 初春型驅逐艦（初霜的樣子），1945 年 4 月：後面的單裝主砲拆掉，換成三聯裝機砲；魚雷管是三聯裝。位置與高度的出處在 packs/pacific/models/sea/hatsuharu-1945/refs.json 的 layout（1938 年識別圖，前後誤差約 1 公尺、高度約 0.5 公尺）；沒有來源的都是推估。
import { dd127 } from '../dd-127.mjs';
const PI = Math.PI; const arc = (a) => [-a, a];
export default dd127({
  id: 'hatsuharu-1945', caseId: 'hh', length: 109.5, beam: 10, draft: 3.775, massT: 2240, gmM: 0.9, rollSec: 8.4, kappa: 4, propR: 1.55, break: [-25.6, -18.4],
  sheer: { fore: [[-54.75, 5.8], [-50, 5.35], [-45, 5.1], [-40, 4.9], [-34, 4.75], [-25.6, 4.7]], main: [[-18.4, 2.85], [0, 2.75], [20, 2.55], [41, 2.5], [54.75, 2.6]] },
  walls: { m1: [-43.6, -31.6], boiler: [-22.2, -13, -3.8, 5.5], engine: 15.7, engineAft: 26, m2: 40.4, a1: 48.6 },
  gunPart: 'jp-127mm-twin-dd-b', gunTons: 33, guns: [{ id: 'T1', z: -39, y: 4.95, faces: 1, arc: arc(2.55), magazine: 'magazine-1' }, { id: 'T2', z: 36.3, y: 3.2, faces: -1, arc: arc(2.4), magazine: 'magazine-2' }],
  tubePart: 'jp-61cm-triple-tubes', tubes: [{ z: -4.8, arc: arc(1.95), rise: 0.35 }, { z: 11.7, arc: arc(1.95), rise: 0.1 }], tubeTons: 18,
  bridge: { y: 4.7, levels: [{ h: 2.4, half: 2.45, zf: -29.5, zb: -21, deep: 2.2, door: -22.6 }, { h: 2.3, half: 2.4, zf: -29.4, zb: -21.2, deep: 2.2 }, { h: 1.7, half: 2.2, zf: -27.7, zb: -22.2, deep: 2, window: -24, glass: [10.2, 10.85], lip: 0.25, shield: 0.6 }], wings: [{ level: 2, z: -22.9, in: 2.1, x: 3.4, len: 1.8 }], director: { z: -24.1, y: 12.95, r: 1.05, rf: 3, h: 1.7 }, glasses: [[1.2, -26.7, -0.4], [1.8, -25.6, -0.9]] },
  houses: [{ id: 'director-base', half: 1.3, zf: -25.9, zb: -22.5, deep: 0.9, y0: 11, y1: 12.95, lip: 0.12, ports: [12.2, -24.8, -23.2, 0.8] }, { id: 'uptake-house', pts: [[1.5, -20.6], [2.1, -19.8], [2.1, -10.2]], zf: -20.6, zb: -10.2, y1: 4.7, lip: 0.12, rail: true, doors: [-16], ports: [4, -14.4, -11.4, 1.5] }, { id: 'uptake-house-2', half: 1.65, zf: -0.3, zb: 4.6, deep: 0.4, y1: 5.2, lip: 0.1, doors: [2.4] }, { id: 'light-tower', half: 1.1, zf: 4.7, zb: 6.8, deep: 0.4, y1: 6.4, lip: 0.3, rail: true, doors: [5.8] },
    { id: 'aft-house', half: 2.3, zf: 16.4, zb: 24, deep: 1.4, y1: 4.85, lip: 0.15, rail: true, doors: [19.6], ports: [4, 18.4, 22.8, 1.4] }, { id: 'aft-control', half: 0.9, zf: 16.9, zb: 18.8, deep: 0.5, y0: 4.8, y1: 6.05, lip: 0.12 }],
  aa: [{ id: 'aa1', part: 'jp-25mm-twin', y: 5.85, z: -33.4, block: [2.2, 2.2], arc: [-2.2, 2.2], zone: 'aa-front', r: 1.7, gapYaw: PI }, { id: 'aa2', x: 3.45, y: 6.3, z: 0, block: [1.4, 1.5], arc: [-1.3, 1.3], h: 0.85, r: 1.6, gap: 1.2 }, { id: 'aa3', y: 4.2, z: 29.4, yaw: PI, block: [2, 2.2], arc: [-2.3, 2.3], zone: 'aa-aft', h: 0.85, r: 1.8, gap: 1 }], aaBoxes: [['aa-front', [-2, 2, 5.8, 8.1, -35.2, -31.6]], ['aa-mid', [-5.2, 5.2, 6.2, 8.8, -1.5, 2.1]], ['aa-aft', [-2, 2, 4.1, 6.7, 27.5, 31.3]]],
  singles: [[2.5, -45.6, null, 'bow'], [3.9, -31, null, 'bow'], [4.35, -8.6, null, 'mid'], [4.4, 17.4, null, 'mid'], [4.35, 21, null, 'mid'], [4.25, 27.2, null, 'stern'], [3.9, 40.2, null, 'stern'], [0, 26, null, 'mid']], throwers: [44.6], racks: 42.2,
  lamps: [[0, 6.42, 5.7, 0.55]], fireMid: 8, fireBoiler: -7.4, bowls: [[1.45, -16.6, 0.58, 2.9], [1.4, -10.6, 0.55, 2.9]],
  boats: [{ id: 'launch', name: '7.5 公尺內火艇', part: 'jp-launch-7m', x: 4, y: 3.95, z: -14, len: 7.5, wide: 2.1, deep: 1.05, src: '識別圖俯視：前煙囪旁有小艇', conf: '有小艇是實測；種類與艘數推估' }, { id: 'cutter', name: '7 公尺カッター', part: 'jp-cutter-7m', x: 4, y: 4.05, z: 5.2, len: 7, wide: 2, deep: 0.75, src: '同上，後煙囪旁', conf: '推估' }],
  lockers: [[2.95, 20.2, 1.1, 1, 7.4], [1.5, -31.3, 0.7, 0.85, 1.1]], blocks: [[0, 16.04, -20.5, 1.5, 0.16, 2], [0, 4.75, -17.6, 0.9, 0.8, 0.7]], radar22: 16.2,
  funnels: [{ z: -12.7, y0: 4.65, y1: 12.1, rake: 0.05, w0: 2.5, l0: 3.9, w1: 2.2, l1: 3.1, flare: 0.3, capSlope: 0.14, whistleT: 0.66, pipes: [-0.5, 0.5] }, { z: 2.5, y0: 5.1, y1: 11.3, rake: 0.05, w0: 1.9, l0: 2.7, w1: 1.7, l1: 2.5, flare: 0.25, capSlope: 0.12, whistleT: 0.66, pipes: [0.4] }],
  masts: [{ z: -21.2, y0: 2.8, y1: 23, zt: -19.6, scale: 0.6, r: 0.29, legX: 1.6, legZ: 3, gaff: [7.6, 0.2, 0.9] }, { z: 21.6, y0: 4.8, y1: 16.3, zt: 22.4, scale: 0.52, r: 0.26, legX: 1.5, legZ: -1.1, gaff: [5, 1.4, 2], radar13: [0] }],
  mainReach: 2.2,
  record: ['紀錄', '觸雷擱淺', '推估　初霜 1945/7/30（宮津灣觸雷，艦尾進水後擱淺；確切位置沒查到）', [['tf', 0, 'torp', 1, 0, 44.6]], { date: '1945 年 7 月 30 日　宮津灣　初霜', tail: '推估：水雷用一枚魚雷代替' }],
});
