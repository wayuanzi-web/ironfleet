// 真的畫出來：貼花一次、粒子一次；熱浪與全螢幕那一層只有用到時各多一次。不管幾個爆炸都一樣。每一種畫法各自一個檔，這裡只接在一起。
import { Vector3 } from 'three';
import { makeNoise } from '../../base/look/noise.js';
import { TRIS as BIT, makeBits } from './bits.js';
import { makeGlass } from './glass.js';
import { makeHeat } from './heat.js';
import { TRIS as MARK, makeMarks } from './marks.js';
/** 一片粒子、一片貼花各幾個三角形 */
export const TRIS = { bit: BIT, mark: MARK };

/** @param {{ scene: any, fog: any, shared?: any, pool: import('./pool.js').Pool, marks: Float32Array, ledger?: import('../../public.d.ts').MemoryLedger, noise?: any, sheets?: import('./sheets.js').Sheets | null }} o `fog`＝`base.view.fog`；`shared`＝`world.shared`（海面的浪），沒有就當平的 */
export function makeGpu({ scene, fog, shared, pool, marks, ledger, noise, sheets = null }) {
  const tNoise = { value: noise ?? makeNoise() }, own = !noise, light = { uSunD: { value: new Vector3(0, 1, 0) }, uSunC: { value: new Vector3(1, 1, 1) }, uUp: { value: new Vector3(.4, .45, .5) }, uDn: { value: new Vector3(.05, .05, .05) } };
  const mark = makeMarks({ rows: marks, light, fog, tNoise }), heat = makeHeat({ tNoise, ledger }), bit = makeBits({ pool, light, fog, tNoise, sheets }), glass = makeGlass({ light, tNoise }), all = [mark, heat, bit, glass]; if (shared) mark.sea(shared);
  [['fx-marks', 3], ['fx-heat', 3.5], ['fx-bits', 4], ['fx-glass', 1000]].forEach(([name, order], i) => { const m = all[i].mesh; m.name = String(name); m.renderOrder = Number(order); m.frustumCulled = false; m.visible = false; scene.add(m); });
  const bytes = Math.round(mark.bytes + bit.bytes + (sheets?.bytes ?? 0) + (own ? 256 * 256 * 4 * 4 / 3 : 0)), off = ledger?.add('mesh', bytes, '爆炸與特效');
  return {
    bytes, heat, get sent() { return bit.sent; }, sea: mark.sea,
    /** @param {{ sunDir: readonly number[], sunColor: readonly number[], sunPower: number, skyUp: readonly number[], skyDown: readonly number[] }} l `world.light` */
    light(l) { light.uSunD.value.fromArray(l.sunDir); light.uSunC.value.fromArray(l.sunColor).multiplyScalar(l.sunPower); light.uUp.value.fromArray(l.skyUp); light.uDn.value.fromArray(l.skyDown); },
    /** @param {number} n 幾片粒子 @param {number} m 幾片貼花 @param {number} t 現在第幾秒 @param {readonly number[]} eye @param {{ white: number, fog: number, lens: number, wide: number }} veil @param {readonly any[]} lamps 最亮的幾處火 @param {boolean} haze 要不要熱浪 */
    frame(n, m, t, eye, veil, lamps, haze) { sheets?.frame(); mark.frame(m, eye); heat.frame(t, eye, haze); bit.frame(n, t, eye, lamps); glass.frame(veil); },
    get draws() { return all.filter(x => x.mesh.visible).length; },
    dispose() { off?.(); sheets?.dispose(); for (const x of all) { scene.remove(x.mesh); x.dispose(); } if (own) tNoise.value.dispose(); },
  };
}
