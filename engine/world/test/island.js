import { hours } from '../sky.js';
// 測試用的假島：兩種格距加外圈，有丘、有淺灘、有一棟房子和一道牆、有接點與標籤區。不是真的地方，全部用算式產生。
/** 一座島：中間 80 公尺的丘，海岸半徑約 900 公尺，外面 300 公尺淺灘，再往外 60 公尺深 */
export function hill(/** @type {number} */ e, /** @type {number} */ n) {
  const a = Math.atan2(n, e), r = Math.hypot(e, n) / (1 + .16 * Math.sin(3 * a + 1) + .07 * Math.sin(7 * a)), peak = 80 * Math.exp(-((e - 150) ** 2 + (n - 120) ** 2) / 6e4) + 26 * Math.exp(-((e + 380) ** 2 + (n + 200) ** 2) / 3e4);
  if (r < 900) return Math.min(4, (900 - r) * .05) + peak * Math.min(1, (900 - r) / 200) + .6 * Math.sin(e / 23) * Math.sin(n / 31) * Math.min(1, (900 - r) / 300);
  return r < 1200 ? -(r - 900) * .02 : Math.max(-60, -6 - (r - 1200) * .08);
}
const KINDS = ['seabed', 'sand', 'grass', 'jungle', 'rock'];
/** `lift`＝整塊抬高幾公尺，四面都是地，拿來找破洞 */
export function island({ tides = { low: -.8, normal: 0, high: .8 }, lift = 0 } = {}) {
  const list = [{ id: 'fine', at: [-600, -600], stepM: 4, nx: 301, ny: 301, scaleM: .05, baseM: 0 }, { id: 'rest', at: [-2000, -2000], stepM: 20, nx: 201, ny: 201 }], outer = { id: 'outer', at: [-6000, -6000], stepM: 100, nx: 121, ny: 121 };
  let offset = 0; const all = [...list, outer].map(b => { const o = { ...b, baseM: lift, offset, bytes: b.nx * b.ny * 2 }; offset += o.bytes; return o; }), height = new ArrayBuffer(offset);
  for (const b of all) { const v = new Int16Array(height, b.offset, b.nx * b.ny); for (let j = 0; j < b.ny; j++) for (let i = 0; i < b.nx; i++) v[j * b.nx + i] = Math.round(hill(b.at[0] + i * b.stepM, b.at[1] + j * b.stepM) / .05); }
  const groundM = 10, R = 2000, n = 2 * R / groundM, ground = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hill((i + .5) * groundM - R, R - (j + .5) * groundM); ground[j * n + i] = h < 0 ? 0 : h < 2.5 ? 1 : h > 55 ? 4 : h > 12 ? 3 : 2; }
  const info = {
    id: 'test-island', schema: 1, latLon: [10, 165], radiusM: R, tides, height: all.slice(0, 2), outer: { radiusM: 6000, height: all[2] }, groundM, ground: KINDS.map(id => ({ id, mat: 'soil' })),
    props: [{ id: 'house', part: 'proxy', at: [-200, 300], hdg: 30, heightM: 9, sizeM: [12, 20], mat: 'concrete' }, { id: 'wall', part: 'proxy', at: [-500, 0], hdg: 0, heightM: 3, sizeM: [2, 60], collide: 'line', mat: 'wood' }, { id: 'net', part: 'proxy', at: [-100, 400], heightM: 5, sizeM: [30, 30], collide: 'none', mat: 'wood' }],
    zones: [{ id: 'village', poly: [[-300, 200], [-100, 200], [-100, 400], [-300, 400]], tag: 'civil' }], from: 'test',
  };
  const anchors = { schema: 1, anchors: { area_top: { at: [150, 120], r: 60 }, area_bay: { poly: [[-900, -900], [-500, -900], [-500, -500], [-900, -500]] }, lane_in: { line: [[0, -1800], [0, -900]], w: 100 } } };
  return { info, height, ground, anchors };
}
const D = Math.PI / 180;
/** 開場需要的那幾格，換成組開場給的寫法：多一格 `timeSec`（當天第幾秒），`latLon` 換成弧度。`x` 蓋過去，時刻寫 "09:30"、經緯度寫度 */
export function battle(/** @type {any} */ x = {}) {
  const setup = { seed: 7, ...x.setup, env: { date: '2001-03-20', time: '12:00', sea: 4, visibilityKm: 30, ...x.env }, world: { radiusKm: 40, tideM: 0, anchors: {}, ...x.world } };
  setup.env.timeSec ??= hours(setup.env.time) * 3600; setup.world.latLon = (x.world?.latLon ?? [10, 165]).map((/** @type {number} */ v) => v * D);
  const live = { props: [], marks: [], fires: [], slicks: [], wrecks: [], areas: [], grids: {}, networks: {}, rev: 1, next: 1, ...x.live }, env = structuredClone(setup.env), clock = { n: 0 };
  return { setup, live, env, clock, step: () => clock.n };
}
