// 沉法共用表：一艘船怎麼沉的，照結果判成一種主因，其他同時符合的記在旁邊。純函式；數字來自共用表，某一種船要不同寫在它沉沒檔的 `classify`。
/**
 * 判定要看的事實。`hits`＝每一發水下命中（不管哪一種武器）打在哪一舷（負＝左）、離船中央幾公尺（負＝船頭），照先後；角度都是度，右傾、船頭向上為正，是進入沉沒中那一刻的；
 * `capsizeIn`＝過程中幾秒翻過去、−1＝沒翻；`boom`＝讓它沉的那一次殉爆（先爆才沉）；`lateBoom`＝翻了以後才爆；`broke`＝斷開；`burnt`＝燒到船殼漏水
 * @typedef {{ half: number, hits: readonly { side: number, z: number }[], heelDeg: number, trimDeg: number, maxHeelDeg: number, capsizeIn: number, side: string, boom: string | null, lateBoom: boolean, broke: boolean, burnt: boolean }} Facts
 */
/** 沒有共用表時用的那一份；和內容包的共用表相同，由測試核對 */
export const RULE = Object.freeze({
  order: ['magazine', 'hangar', 'break', 'capsize-explode', 'stern', 'bow', 'even', 'cap-left', 'cap-right', 'burn-out'], endFrac: 0.2,
  'capsize-explode': { side: 'port', hits: 5, ratio: 2, first: 'bow' }, stern: { over: 0.5 }, bow: { pitchDeg: 2, listDeg: 5 }, even: { sideDiff: 1, listDeg: 5, pitchDeg: 2, maxListDeg: 10 }, cap: { listDeg: 5 },
});
/** 檔案寫度，組開場換成弧度；兩種都收 @param {any} o @param {string} k */
const deg = (o, k) => o[k + 'Deg'] ?? o[k + 'Rad'] * 180 / Math.PI;
/** 共用表套上這一種船自己的數字 @param {any} [table] @param {any} [own] @returns {any} */
export function ruleOf(table, own) {
  const r = table ?? RULE; if (!own) return r; const out = { ...r };
  for (const k in own) out[k] = own[k] && typeof own[k] === 'object' && !Array.isArray(own[k]) ? { ...r[k], ...own[k] } : own[k]; return out;
}
/** @param {any} rule `ruleOf()` 的結果 @param {Facts} f @returns {{ sinkClass: string, also: string[] }} */
export function verdict(rule, f) {
  const far = f.half * 2 * rule.endFrac, part = (/** @type {number} */ z) => z < -far ? 'bow' : z > far ? 'stern' : 'mid', n = f.hits.length, left = f.hits.filter(h => h.side < 0).length, right = n - left;
  const list = Math.abs(f.heelDeg), pitch = Math.abs(f.trimDeg), turned = (/** @type {string} */ s) => f.capsizeIn >= 0 && f.side === s, wet = n > 0 || !f.burnt;
  const x = rule['capsize-explode'], on = x.side === 'port' ? left : right, off = n - on;
  const is = /** @type {Record<string, boolean>} */ ({
    magazine: f.boom !== null && f.boom !== 'hangar', hangar: f.boom === 'hangar', break: f.broke,
    'capsize-explode': on >= x.hits && on >= x.ratio * off && part(f.hits[0].z) === x.first && (f.hits[0].side < 0) === (x.side === 'port') && turned(x.side) && f.lateBoom,
    stern: n > 0 && f.hits.filter(h => part(h.z) === 'stern').length > n * rule.stern.over,
    bow: wet && f.trimDeg <= -deg(rule.bow, 'pitch') && list < deg(rule.bow, 'list'),
    even: n > 0 && Math.abs(left - right) <= rule.even.sideDiff && list < deg(rule.even, 'list') && pitch < deg(rule.even, 'pitch') && f.maxHeelDeg < deg(rule.even, 'maxList'),
    'cap-left': wet && (list >= deg(rule.cap, 'list') ? f.heelDeg < 0 : turned('port')), 'cap-right': wet && (list >= deg(rule.cap, 'list') ? f.heelDeg > 0 : turned('starboard')), 'burn-out': f.burnt,
  });
  const name = (/** @type {string} */ k) => k === 'magazine' ? /** @type {string} */ (f.boom) : k, all = rule.order.filter((/** @type {string} */ k) => is[k]).map(name);
  // 一種都不符合的（傾得不夠、縱傾也不夠）：看最明顯的那一個樣子，不留空白，不然等定案的人會一直等
  if (!all.length) all.push(pitch >= deg(rule.even, 'pitch') ? f.trimDeg < 0 ? 'bow' : 'stern' : 'even');
  const also = all.slice(1); if (f.capsizeIn >= 0 && !all.some((/** @type {string} */ k) => k.startsWith('cap'))) also.push('capsized-late');
  return { sinkClass: all[0], also };
}
