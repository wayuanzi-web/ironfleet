// 量到的數字怎麼算、怎麼寫成一段可以貼的字。純函式，不碰畫面。
/** 要跑哪幾格：每一段先只跑模擬，再兩種畫質各跑「加模型」「加煙與彈」；最後一格是精緻加原尺寸貼圖 @typedef {{ scene: string, load: 'sim' | 'model' | 'fx', tier: 'standard' | 'fine', full: boolean, sec: number, wait?: number }} Job `wait`＝最多等背景下載幾秒，沒寫 20 */
/** @typedef {Job & { at: string, frames: number, fps: number, low: number, slow: number, stepMs: number, stepWorst: number, paintMs: number, memoryMB: number, heapMB: number | null, draws: number, tris: number, textures: number, units: number, shots: number, shotsMax: number, saveMs: number, saveWorst: number, keepMs: number, saveKB: number, waited: number, plan: string, error?: string }} Row */
export const TIERS = { standard: '標準', fine: '精緻' }, LOADS = { sim: '只有模擬', model: '加模型', fx: '加煙與彈' };
/** 原尺寸貼圖放在哪一段量：船型最多，還有一整塊地面 */ export const FULL_AT = 'harbor';

/** @param {readonly { id: string, long: number }[]} scenes @param {{ sec: number, long: boolean }} o `long`＝無雙開特效那幾格照規定跑滿 3 分鐘 @returns {Job[]} */
export function jobs(scenes, { sec, long }) {
  const all = /** @type {Job[]} */ ([]);
  for (const s of scenes) {
    all.push({ scene: s.id, load: 'sim', tier: 'standard', full: false, sec });
    for (const tier of /** @type {const} */ (['standard', 'fine'])) for (const load of /** @type {const} */ (['model', 'fx'])) all.push({ scene: s.id, load, tier, full: false, sec: long && load === 'fx' && s.long ? s.long : sec });
  }
  if (scenes.some((s) => s.id === FULL_AT)) all.push({ scene: FULL_AT, load: 'fx', tier: 'fine', full: true, sec });
  return all;
}
/** 這一格叫什麼 @param {Job} j @param {Record<string, string>} names */
export const nameOf = (j, names) => `${names[j.scene] ?? j.scene}｜${j.load === 'sim' ? LOADS.sim : `${LOADS[j.load]}｜${TIERS[j.tier]}${j.full ? '＋原尺寸貼圖' : ''}`}`;
/** 同一格只留最後一次 @param {Job} j */ export const keyOf = (j) => [j.scene, j.load, j.load === 'sim' ? '' : j.tier, j.full ? 'full' : ''].join('/');

/** 每一格畫面隔了幾毫秒 → 平均每秒幾格、最慢的 5% 每秒幾格、超過 50 毫秒的有幾次 @param {readonly number[]} ms */
export function pace(ms) {
  if (!ms.length) return { frames: 0, fps: 0, low: 0, slow: 0 }; const sum = ms.reduce((a, b) => a + b, 0), last = [...ms].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(ms.length / 20)));
  return { frames: ms.length, fps: 1000 * ms.length / sum, low: 1000 * last.length / last.reduce((a, b) => a + b, 0), slow: ms.filter((x) => x > 50).length };
}
/** 中間那一個；空的是 0 @param {readonly number[]} list */
export const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

const n = (/** @type {number | null | undefined} */ v, digits = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '－' : v.toFixed(digits));
/** 表上的欄 @type {[string, (r: Row) => string][]} */
export const COLUMNS = [
  ['每秒幾格', (r) => (r.load === 'sim' ? '－' : n(r.fps))], ['最慢 5%', (r) => (r.load === 'sim' ? '－' : n(r.low))], ['頓一下（>50 毫秒）', (r) => (r.load === 'sim' ? '－' : String(r.slow))],
  ['模擬一步毫秒', (r) => n(r.stepMs, 2)], ['最慢一步', (r) => n(r.stepWorst, 1)], ['畫一格毫秒', (r) => (r.load === 'sim' ? '－' : n(r.paintMs, 1))], ['記憶體 MB', (r) => n(r.memoryMB)], ['程式記憶體 MB', (r) => n(r.heapMB)],
  ['繪製', (r) => (r.load === 'sim' ? '－' : n(r.draws))], ['三角形（萬）', (r) => (r.load === 'sim' ? '－' : n(r.tris / 1e4, 1))], ['單位', (r) => n(r.units)], ['彈（平均／最多）', (r) => `${n(r.shots)}／${n(r.shotsMax)}`],
  ['存一次毫秒（中間／最慢）', (r) => `${n(r.saveMs, 1)}／${n(r.saveWorst, 1)}`], ['存檔 KB', (r) => n(r.saveKB)], ['量了幾秒', (r) => n(r.sec)],
];
/** 「複製結果」的那一段字 @param {readonly Row[]} rows @param {readonly string[]} device @param {Record<string, string>} names */
export const textOf = (rows, device, names) => [...device, '', ...rows.map((r) => `${nameOf(r, names)}\n${r.error ? `　${r.error}` : `　${COLUMNS.map(([k, f]) => `${k} ${f(r)}`).join('，')}${r.plan ? `，自動收了：${r.plan}` : ''}`}`)].join('\n');
