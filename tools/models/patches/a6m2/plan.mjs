// 零戰二一型的參數。防火牆以後的機身、座艙罩、尾翼、起落架和五二型同一個機體，數字沿用五二型從 TAIC 圖量的（../a6m5/plan.mjs，出處在兩架的 refs.json）；
// 不同的是防火牆往前 18.5 公分、機首罩較短、進氣口在下巴、主翼兩邊各長半公尺而且翼尖可摺、副翼往內多一根翼肋、槳徑 2.9、短槳帽、機砲不伸出前緣。機首與翼尖沒有側面圖可疊，曲線是照文字與總長推估的。
// 座標同五二型：公尺，Y 朝上，機頭朝 −Z，推力線是 y＝0；尾燈在 z＝5.521，全長 9.06。每一格的意思寫在 docs/howto/models/plane-kit.md。三二型（a6m3）從這份改：換機首、翼尖、副翼。
import { PLAN as M52 } from '../a6m5/plan.mjs';
import { ready } from '../plane/form.mjs';

const { top, bottom, half, wide, round, canopy, cockpit, stab, fin, mast, gear, tailWheel, slots, hook, tank, wing: W, livery: L } = M52;
const aft = (rows, first) => [first, ...rows.slice(1)]; // 機身表只有最前面那一站往前移
const [cowl0, cowl1, front] = [-2.985, -2.215, -2.16];
// 機首罩：[離唇口多遠, 上半徑, 下半徑]。唇口後很快變寬，之後往後上方慢慢升高
const COWL = [[0, 0.442, 0.43], [0.015, 0.464, 0.452], [0.035, 0.486, 0.472], [0.075, 0.518, 0.502], [0.135, 0.55, 0.532], [0.22, 0.582, 0.558], [0.32, 0.608, 0.574], [0.42, 0.627, 0.583], [0.52, 0.642, 0.588], [0.62, 0.653, 0.592], [0.77, 0.664, 0.597]];

export const PLAN = ready({
  id: 'a6m2', nose: -3.539, tail: 5.521, cuts: { nose: -2.21, tail: 2.2, wing: 1.2 }, front, round, under: -0.92,
  stations: [front, -2.085, -1.96, -1.86, ...M52.stations.filter((z) => z > -1.8)],
  top: aft(top, [-2.165, 0.668]), bottom: aft(bottom, [-2.165, -0.599]), half: aft(half, [-2.165, 0.591]), wide: aft(wide, [-2.165, 0]),
  canopy, cockpit, stab, fin, mast, gear, tailWheel, slots, hook, tank,
  cowl: { z0: cowl0, z1: cowl1, inlet: 0.415, rows: COWL.map(([d, a, b]) => [cowl0 + d, a, b]), grooveTo: -2.5, flaps: [1.0, 0.59, 0.18, -0.23, -0.64, -1.05] }, // 每邊五片風門，排氣管從最下面那一片後面出來
  engine: { z: -3.03, k: 1, cyl: 7, rows: 2 },
  scoop: { z0: -2.36, z1: -1.72, y: -0.725, half: 0.19 }, // 滑油冷卻器的進氣口，緊接在下巴後面
  chin: { z0: -2.93, z1: -2.38, half: 0.135, drop: 0.085 }, // 化油器進氣口，在 a6m2/nose.mjs
  spinner: [[-3.539, 0], [-3.527, 0.037], [-3.498, 0.076], [-3.457, 0.112], [-3.408, 0.143], [-3.355, 0.167], [-3.3, 0.185], [-3.24, 0.198], [-3.17, 0.208], [-3.1, 0.214], [-3.045, 0.217]],
  prop: { at: [0, 0, -3.18], r: 1.45, blades: 3, ink: 'steel', back: 'brown', spin: 'steel', tips: [[0.05, 0.1, 'red'], [0.15, 0.2, 'red']] },
  stubs: [[-0.93, 1.5]], stubZ: -2.27, pipe: { a: -0.93, r: 0.062, from: -2.34, to: -1.88 }, // 每邊一根粗的集合排氣管；stubs 只拿來畫煙灰
  // 主翼：前後緣和五二型同一條直線，翼尖往外 0.5 公尺。算出來的面積和資料 22.44 相同（測試有對）
  wing: { from: W.from, span: 6, le: W.le, te: W.te, tipFrom: 4.65, tipMid: -0.86, tipPow: 2.3, y0: W.y0, dihedral: W.dihedral, thick: [0.14, 0.085], camber: W.camber, twist: W.twist, ext: W.ext, ail: [2.13, 5.42], tab: [2.3, 2.68], flap: { kind: 'split', at: [0.52, 2.09], depth: [0.515, 0.43], max: 1.05 },
    in: W.in, under: W.under, belly: W.belly, depth: [[2.13, 0.32], [5.42, 0.19]], spar: W.spar, fold: { x: 5.5, max: 1.57 } },
  lights: { tip: 5.86 }, pitot: 4.85,
  guns: { wing: { x: 2.3, y: -0.15, z: -1.738 }, nose: { x: 0.12, y: 0.53, z: -2.7 } },
  loop: { at: [0, 0.69, 0.56], r: 0.1 }, // 歸航天線環，在座艙罩後段裡面
  breaks: M52.breaks,
  // 塗裝：全機淡橄欖灰、黑引擎罩、日之丸沒有白邊、鋁色槳、葉尖兩道紅帶。機號與後機身一道紅帶是赤城的寫法，換別艘只改這裡
  ink: { well: [140, 133, 109] },
  livery: {
    top: 'grey', bottom: 'grey', cowl: 'black', mark: { kind: 'disc' },
    wing: { ...L.wing, stripe: null, ribs: [[0.95, 1], [1.22], [1.62], [2.11, 1, 1], [2.47], [2.69, 1], [3.1], [3.49, 1, 1], [4.07], [4.46, 1, 1], [4.86], [5.19], [5.44, 1], [5.75]], light: [0.7, 1.08, 1.42, 1.84, 2.29, 2.58, 2.9, 3.3, 3.78, 4.27, 4.66, 5.03, 5.31, 5.6], lines: [0.55, 5.6], mark: { at: [-0.93, 4.25], r: 0.54 },
      upper: [...L.wing.upper.filter(([k]) => k !== 'line' && k !== 'text'), ['line', { te: -0.5 }, 0.62, 2.06, 0.004, 'red'], ['text', 'フムナ', [{ te: -0.42 }, 0.95], 0.055, 'red', 0.14, 0.9], ['text', 'フムナ', [{ te: -0.42 }, 1.75], 0.055, 'red', 0.14, 0.9]],
      lower: [...L.wing.lower, ['hatch', [-1.2, 5.3, -1.06, 5.42], { r: 0.02, bolts: 0.06 }]] },
    stab: L.stab, fin: { ...L.fin, signs: [L.fin.signs[0], ['text', 'AI-108', [4.5, 1.12], 0.16, 'red', 0.15, 0.95]] },
    fus: { ...L.fus, frames: [[-2.11, 1], [-1.86], ...L.fus.frames.slice(1)], long: [-2.11, 4.9, 3.4], mark: { at: [1.72, 0.03], r: 0.38 }, over: [...L.fus.over, ['band', 2.62, 2.8, 'red']], both: L.fus.both.map(([k, [a, ...b], o]) => [k, [a, ...b], ...(o ? [o] : [])]) }, wear: { walk: L.wear.walk, bay: L.wear.bay, smoke: L.wear.smoke },
  },
});
