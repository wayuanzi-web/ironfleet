// 陽炎型驅逐艦，1945 年 4 月（後甲板室上的主砲拆掉，換成兩座三聯裝機砲）。1942 年的樣子在 kagero-1942.mjs，同一份參數換回主砲。
// 位置與高度的出處在 packs/pacific/models/sea/kagero-1945/refs.json 的 layout（磯風 1940 正側面照，用前後砲塔的高度比扣掉遠近；前後誤差約 1 公尺、高度約 0.4 公尺）；沒有來源的都是推估。
// 這一艘原本是匯入的，大和那一場與沉沒的測試都在用：接點、分區、切面、沉沒情境的名稱照舊，靠 names 對過去。
import { dd127 } from '../dd-127.mjs';
const PI = Math.PI; const arc = (a) => [-a, a]; const EST = '推估';
export const C = {
  id: 'kagero-1945', caseId: 'kg', length: 118.5, beam: 10.8, draft: 3.76, massT: 2500, gmM: 1, rollSec: 8.6, kappa: 6, knobs: { leak: 0.0004 }, propR: 1.65, break: [-30, -25],
  sheer: { fore: [[-59.25, 6.3], [-55, 5.65], [-50, 5.3], [-45, 5.1], [-38, 5], [-30, 4.95]], main: [[-25, 3.2], [0, 3.05], [20, 3], [45, 3.05], [59.25, 3.1]] },
  walls: { m1: [-47, -34], boiler: [-24, -14, -4, 6], engine: 17, engineAft: 28, m2: 44, a1: 53 }, cuts: [-34, -24, -14, -4, 6, 17, 28, 44],
  gunPart: 'jp-127mm-twin-dd-c', guns: [{ id: 'T1', z: -42.6, y: 5.3, faces: 1, arc: arc(2.45), magazine: 'magazine-1' }, { id: 'T2', z: 33.4, y: 3.35, faces: -1, arc: arc(2.35), magazine: 'magazine-2' }],
  // 艦橋：牆是直的，最上層往前凸一點
  bridge: { y: 4.95, levels: [{ h: 2.15, half: 2.5, zf: -31.6, zb: -25.8, deep: 2.2, door: -26.8 }, { h: 2, half: 2.5, zf: -31.6, zb: -26, deep: 2.2 }, { h: 1.7, half: 2.7, zf: -31.9, zb: -25.8, deep: 2.3, window: -28, glass: [9.75, 10.4], lip: 0.25, shield: 0.7 }], wings: [{ level: 2, z: -26.7, in: 2.65, x: 3.9, len: 2 }], director: { z: -27.9, y: 11.65, r: 1.1, rf: 3.4, h: 1.8 }, glasses: [[1.3, -30.6, -0.4], [2.2, -29.4, -0.9]] },
  houses: [{ id: 'bridge-aft', half: 1.5, zf: -26.2, zb: -24.2, deep: 0.3, y0: 3, y1: 9.7, lip: 0.2, rail: true, doors: [-25], ports: [8.6, -25.6, -24.8, 0.8] }, { id: 'uptake-house', pts: [[1.7, -21.6], [2.3, -20.9], [2.3, -13.8]], zf: -21.6, zb: -13.8, y1: 5.2, lip: 0.12, rail: true, doors: [-19], ports: [4.4, -17.4, -14.6, 1.6] }, { id: 'uptake-house-2', half: 1.9, zf: -4, zb: 3.6, deep: 0.4, y1: 5.1, lip: 0.1, doors: [1], ports: [4.3, -2.6, -0.4, 1.6] }, { id: 'light-tower', half: 1.1, zf: 1.2, zb: 3.9, deep: 0.5, y0: 5.05, y1: 7.7, lip: 0.35, rail: true, ports: [6.6, 2.4, 2.9, 1] },
    { id: 'aft-house', half: 2.5, zf: 13.2, zb: 28.8, deep: 1.6, y1: 5.35, lip: 0.15, rail: [22.3, 26.1], doors: [16, 27], ports: [4.4, 17.4, 25.4, 1.7] }, { id: 'aft-control', half: 0.95, zf: 13.9, zb: 16.6, deep: 0.5, y0: 5.3, y1: 6.95, lip: 0.15, ports: [6.2, 14.8, 16, 0.9] }],
  aa: [{ id: 'aa5', part: 'jp-25mm-twin', y: 6.2, z: -35.3, block: [2.2, 2.2], arc: [-2.2, 2.2], zone: 'aa-front', r: 1.75, gapYaw: PI }, { id: 'mid', x: 3.5, y: 6.7, z: -4.5, block: [1.7, 1.7], arc: [-1.3, 1.3], h: 0.85, r: 1.75, gap: 1.2 }, { id: 'aft', pair: true, x: 1.95, y: 5.65, z: 24.2, block: [1.6, 2], foot: 5.25, arc: [-1.45, 1.45], zone: 'aa-aft', h: 0.8, r: 1.7, gap: 1.2 }], aaBoxes: [['aa-front', [-2, 2, 6.1, 8.4, -37.1, -33.5]], ['aa-mid', [-5.6, 5.6, 6.6, 9.1, -6.5, -2.5]], ['aa-aft', [-3.9, 3.9, 5.6, 8.1, 22.3, 26.1]]],
  singles: [[2.7, -49.4, null, 'bow'], [4.35, -33.8, null, 'bow'], [4.7, 14.8, null, 'mid'], [4.7, 18.6, null, 'mid'], [4.65, 28.6, null, 'mid'], [4.45, 38.4, null, 'stern'], [4.1, 41.6, null, 'stern']],
  tubes: [{ z: -9, arc: arc(1.95), rise: 0.6 }, { z: 9.2, arc: arc(1.95), rise: 0.14 }], tubeTons: 24, ventBack: 6.4, foreBollard: 3.6, bowls: [[1.55, -20.4, 0.62, 3], [1.5, -14.4, 0.6, 3], [1.35, -3.4, 0.5, 2.8]], lamps: [[0, 7.7, 2.5, 0.6]], fireMid: 5.4, fireBoiler: -10.4,
  boats: [{ id: 'launch', name: '7.5 公尺內火艇', part: 'jp-launch-7m', x: 4.35, y: 4.35, z: -19.4, len: 7.5, wide: 2.1, deep: 1.05, src: '磯風、舞風側面照：前煙囪旁有小艇', conf: '有小艇是實測；種類與艘數推估' }, { id: 'cutter', name: '7 公尺カッター', part: 'jp-cutter-7m', x: 4.35, y: 4.45, z: 2.2, len: 7, wide: 2, deep: 0.75, src: '同上，後煙囪旁', conf: EST }],
  lockers: [[3.4, 20, 1.2, 1.05, 4.4], [1.6, -33.8, 0.7, 0.85, 1.3]], blocks: [[2.25, 'deck', 54.4, 0.07, 1.15, 7.4], [0, 17.6, -23.8, 1.6, 0.16, 2], [0, 5.15, -20.9, 0.9, 0.8, 0.7]], radar22: 17.6,
  funnels: [{ z: -17.5, y0: 5.05, y1: 12.4, rake: 0.05, w0: 2.7, l0: 4.2, w1: 2.35, l1: 3.8, flare: 0.3, capSlope: 0.12, whistleT: 0.66, pipes: [-0.55, 0.55] }, { z: -1.8, y0: 4.95, y1: 11.2, rake: 0.05, w0: 2.2, l0: 2.9, w1: 1.9, l1: 2.6, flare: 0.25, capSlope: 0.12, whistleT: 0.66, pipes: [0.45] }],
  masts: [{ z: -23.8, y0: 3.1, y1: 22.6, zt: -23.5, scale: 0.66, r: 0.3, legX: 1.9, legZ: 1.7, gaff: [8, 0.2, 0.9] }, { z: 17.2, y0: 5.3, y1: 14.9, zt: 17.4, scale: 0.56, r: 0.27, legX: 1.7, legZ: 1.9, gaff: [5.4, 1.4, 2], radar13: [0] }],
  hp: { 'magazine-2': 70, 'tubes-1': 40, 'tubes-2': 40, engine: 120, bridge: 60, 'funnel-1': 50 },
  // 耐久、船殼 8 公釐、打壞的後果沿用匯入的那一份
  zoneMore: { ...Object.fromEntries(['bow', 'mid', 'stern', 'magazine-1', 'magazine-2', 'engine'].map((k) => [k, { armorMm: 8 }])), 'tubes-1': { effects: ['guns'], fire: 0.6 }, 'funnel-1': { effects: ['speed'], fire: 0.2 }, bridge: { fire: 0.3 } },
  // 沉沒的強度、反注水、彈藥噸數沿用匯入的那一份，大和那一場的沉法才不會變；第二座魚雷管（EO1）是新的
  sink: { counterFloodMaxM3: 300, magazines: [{ id: 'M1', z0: -47, z1: -34, turret: 'T1', tons: 90 }, { id: 'BO2', z0: -14, z1: -4, turret: null, tons: 60, kind: 'tt' }, { id: 'M2', z0: 28, z1: 44, turret: 'T2', tons: 110 }, { id: 'EO1', z0: 6, z1: 17, turret: null, tons: 60, kind: 'tt' }] },
  look: { grime: 1, seams: 1, joint: -22.6, cable: 0.82, soot: { top: 12.4, half: 2.4, z: [-20, 0] } },
  names: { 'tubes-1': 'magazine-3', 'funnel-1': 'funnel', smoke_funnel1: 'smoke_funnel', ...Object.fromEntries(['fire', 'blast'].flatMap((k) => [[`${k}_magazine1`, `${k}_magazine_1`], [`${k}_magazine2`, `${k}_magazine_2`], [`${k}_tubes1`, `${k}_magazine_3`]])), afts: 'aa1', aftp: 'aa2', mids: 'aa3', midp: 'aa4', WFP: 'VFP', WFS: 'VFS', WAP: 'VAP', WAS: 'VAS' },
  cases: {
    ddh: {"name": "史實", "label": "依史料　濱風 1945/4/7 坊之岬（舯部中魚雷、斷成兩截；中雷舷別與時刻為推定）", "date": "1945 年 4 月 7 日　坊之岬沖　濱風", "tail": "濱風沉沒後　友艦救起生還者", "o": {"tc": 12, "v0": 9, "tMax": 170}, "hits": [["t", 1.5, "bomb", 2, 4.4, 41], ["t", 11, "torp", 1, 0, 2]]},
    ddkeel: {"name": "斷背", "label": "魚雷命中舯部（V 字斷背，看得到鍋爐艙）", "o": {"tc": 14, "v0": 8, "tMax": 170, "upk": 0.6, "leak": 0.006, "tear": 42, "Tf": 9}, "hits": [["t", 2, "torp", -1, 0, -6]]},
    ddbow: {"name": "艏斷", "label": "艦艏中雷（艦艏炸斷、後段前傾沉沒）", "o": {"tc": 40, "v0": 8, "tMax": 200, "upk": 1, "leak": 0.03, "cf": 0}, "hits": [["t", 2, "torp", 1, 0, -33], ["t", 7, "torp", -1, 0, -27]]},
    ddmag: {"name": "彈藥庫", "label": "後部彈藥庫殉爆（艦艉炸斷）", "o": {"tc": 20, "v0": 10, "tMax": 170, "upk": 1, "leak": 0.01}, "hits": [["t", 2, "mag", 0, 3, 36]]},
    ddtt: {"name": "魚雷誘爆", "label": "甲板魚雷誘爆（中彈起火、引爆自艦魚雷、艦體炸斷）", "o": {"tc": 14, "v0": 10, "tMax": 170, "upk": 0.6, "leak": 0.006}, "hits": [["t", 1.5, "bomb", 1, 4.4, -6], ["t", 7, "mag", 0, 4, -9]]},
    ddside: {"name": "單舷", "label": "單舷進水（大傾斜、翻覆）", "o": {"tc": 50, "v0": 7, "tMax": 170, "cf": 0, "torpA": 2, "inner": 0.4, "tdmg": 0, "kappa": 20, "upA": 3, "ua": 0.22, "uaGM": 0.9, "uaRoll": 95, "upk": 0.5, "leak": 0.002}, "hits": [["t", 1, "near", 1, 0, -10], ["t", 2, "torp", 1, 0, -9], ["t", 3, "near", 1, 0, 20], ["t", 4, "agm", 5, 2.21, -14], ["t", 6, "agm", 5, 2.21, 6], ["t", 8, "agm", 5, 2.21, 24], ["t", 10, "agm", 5, 2.21, 36]]},
    ddlight: {"name": "輕傷", "label": "輕傷（近失彈與 1 彈，注水扶正、不沉）", "o": {"tc": 20, "v0": 11, "tMax": 60}, "hits": [["t", 2, "near", -1, 0, 20], ["t", 4, "near", -1, 0, -12], ["t", 9, "bomb", 2, 4.4, 44]]},
  },
};
export default dd127(C);
