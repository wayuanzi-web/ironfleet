// 夕雲型驅逐艦（朝霜的樣子），1945 年 4 月。位置與高度的出處在 packs/pacific/models/sea/yugumo-1945/refs.json 的 layout（左右兩張側面照取平均，前後誤差約 1 公尺、高度約 0.4 公尺）；沒有來源的都是推估。
import { dd127 } from '../dd-127.mjs';
const PI = Math.PI; const arc = (a) => [-a, a]; const EST = '推估';
export default dd127({
  id: 'yugumo-1945', caseId: 'yg', length: 119.17, beam: 10.8, draft: 4.03, massT: 2773, gmM: 1, rollSec: 8.6, propR: 1.65, break: [-30, -24.4],
  sheer: { fore: [[-59.6, 6.6], [-55, 6.05], [-50, 5.7], [-45, 5.45], [-38, 5.3], [-30, 5.15]], main: [[-24.4, 2.95], [0, 2.8], [20, 2.75], [45, 2.8], [53, 2.85], [59.6, 3]] },
  walls: { m1: [-47, -34], boiler: [-24, -14, -4, 6], engine: 17, engineAft: 28, m2: 44, a1: 53 },
  // 主砲：1 號在前樓甲板；2 號在後甲板室上；3 號在主甲板
  gunPart: 'jp-127mm-twin-dd', guns: [{ id: 'T1', z: -41.4, y: 5.55, faces: 1, arc: arc(2.55), magazine: 'magazine-1' }, { id: 'T2', z: 24.5, y: 5.55, faces: -1, arc: arc(2.45), magazine: 'magazine-2', house: [2.5, 13.2, 28.6, 5.2, 1.6] }, { id: 'T3', z: 33.2, y: 3.35, faces: -1, arc: arc(2.35), magazine: 'magazine-2' }],
  // 艦橋：這一型的外牆往上往外斜
  bridge: { y: 5.05, levels: [{ h: 2.1, half: 2.6, zf: -31.5, zb: -25.2, deep: 2.2, door: -26.4 }, { h: 1.95, half: 2.6, zf: -31.5, zb: -25.2, deep: 2.2, lean: -0.22 }, { h: 1.9, half: 2.8, zf: -31.75, zb: -25, deep: 2.3, window: -27.4, glass: [9.95, 10.6], lip: 0.3, shield: 0.95 }], wings: [{ level: 2, z: -26.3, in: 2.7, x: 3.9, len: 2 }], director: { z: -26.2, y: 11.95, r: 1.1, rf: 3.6, h: 1.85 }, glasses: [[1.3, -30.3, -0.4], [2.2, -29, -0.9]] },
  houses: [{ id: 'uptake-house', pts: [[1.7, -21.3], [2.3, -20.6], [2.3, -13.6]], zf: -21.3, zb: -13.6, y1: 4.9, lip: 0.12, rail: true, doors: [-19], ports: [4.1, -17.4, -14.6, 1.6] }, { id: 'uptake-house-2', half: 1.9, zf: -4, zb: 3.6, deep: 0.4, y1: 4.85, lip: 0.1, doors: [1], ports: [4.05, -2.6, -0.4, 1.6] }, { id: 'light-tower', half: 1.1, zf: 1.1, zb: 3.8, deep: 0.5, y0: 4.8, y1: 7.4, lip: 0.35, rail: true, ports: [6.4, 2.4, 2.9, 1] }, { id: 'aft-control', half: 0.95, zf: 13.9, zb: 16.4, deep: 0.5, y0: 5.15, y1: 6.75, lip: 0.15, ports: [6.1, 14.8, 15.9, 0.9] }],
  aa: [{ id: 'aa1', part: 'jp-25mm-twin', y: 6.15, z: -35.6, block: [2.2, 2.2], arc: [-2.2, 2.2], zone: 'aa-front', r: 1.75, gapYaw: PI }, { id: 'aa2', x: 3.75, y: 6.05, z: -12.9, block: [1.7, 1.9], arc: [-1.3, 1.3], bare: true, r: 1.7 }, { id: 'aa3', x: 3.5, y: 6.3, z: -3.6, block: [1.7, 1.7], arc: [-1.3, 1.3], bare: true, r: 1.7 }], aaBoxes: [['aa-front', [-2, 2, 6.1, 8.4, -37.4, -33.8]], ['aa-mid', [-5.6, 5.6, 6, 8.6, -14.8, -1.8]]],
  singles: [[2.7, -49.4, null, 'bow'], [4.35, -33.6, null, 'bow'], [4.7, 14.8, null, 'mid'], [4.7, 18.6, null, 'mid'], [4.65, 27.4, null, 'mid'], [4.45, 38.4, null, 'stern'], [4.1, 41.6, null, 'stern']],
  tubes: [{ z: -8.6, arc: arc(1.95), rise: 0.3 }, { z: 8.3, arc: arc(1.95), rise: 0.3 }], tubeTons: 24, lamps: [[0, 7.42, 2.5, 0.55]], fireMid: 5.6, fireBoiler: -10.2,
  boats: [{ id: 'launch', name: '7.5 公尺內火艇', part: 'jp-launch-7m', x: 4.35, y: 4.1, z: -19.4, len: 7.5, wide: 2.1, deep: 1.05, src: '長波、朝霜側面照：前煙囪旁有小艇', conf: '有小艇是實測；種類與艘數推估' }, { id: 'cutter', name: '7 公尺カッター', part: 'jp-cutter-7m', x: 4.35, y: 4.2, z: 1.9, len: 7, wide: 2, deep: 0.75, src: '同上，後煙囪旁', conf: EST }],
  lockers: [[3.35, 21.4, 1.2, 1.05, 8.4], [1.6, -33.4, 0.7, 0.85, 1.3]], blocks: [[0, 17.4, -22.7, 1.6, 0.16, 2], [1.35, 4.85, -20.4, 0.7, 0.8, 1]], radar22: 17.56,
  funnels: [{ z: -17.3, y0: 4.75, y1: 12.3, rake: 0.05, w0: 2.7, l0: 4.3, w1: 2.35, l1: 3.9, flare: 0.3, capSlope: 0.12, whistleT: 0.66, pipes: [-0.55, 0.55] }, { z: -1.7, y0: 4.7, y1: 10.9, rake: 0.05, w0: 2.2, l0: 3, w1: 1.9, l1: 2.8, flare: 0.25, capSlope: 0.12, whistleT: 0.66, pipes: [0.45] }],
  masts: [{ z: -22.7, y0: 2.8, y1: 23.2, zt: -21.6, scale: 0.62, r: 0.3, legX: 1.9, legZ: 1.7, gaff: [8, 0.2, 0.9] }, { z: 18.8, y0: 5.1, y1: 14.6, zt: 19.1, scale: 0.56, r: 0.27, legX: 1.7, legZ: 1.9, gaff: [5.4, 1.4, 2], radar13: [0] }],
  record: ['紀錄', '空襲沉沒', '推估　朝霜 1945/4/7（機械故障落單後遇空襲；沒有留下中彈位置的紀錄）', [['tf', 0, 'torp', 1, 0, 11.5], ['tf', 6, 'bomb', 1, 3, -19], ['tf', 14, 'near', 1, 0, 22.5]], { date: '1945 年 4 月 7 日　坊之岬沖　朝霜', tail: '推估：一枚魚雷、一枚炸彈、一枚近失彈' }],
});
