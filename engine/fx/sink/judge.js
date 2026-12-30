// 錄好以後、播放以前比一次：錄出來的方向與種類，和模擬定案的一不一樣。不一樣就不能播，改用腳本版。
/** 模擬的定案：主因與一起記的 @typedef {{ sinkClass: string, also?: readonly string[] }} Verdict */
/** 錄出來的樣子。秒數沒發生是 −1；`side` 往哪邊翻 @typedef {{ side: -1 | 0 | 1, capsizeAt: number, magazine: string, magazineAt: number, breakAt: number, underAt: number, heelDeg: number, trimDeg: number }} Shown */

/** @param {any} rec @returns {Shown} */
export function shown(rec) {
  const first = (/** @type {string} */ k, /** @type {(e: any) => boolean} */ ok = () => true) => rec.ev.find((/** @type {any} */ e) => e.type === k && ok(e)), at = (/** @type {any} */ e) => (e ? Math.max(0, e.t) : -1);
  const big = rec.bodies.filter((/** @type {any} */ b) => b && b.kind !== 'turret').sort((/** @type {any} */ a, /** @type {any} */ b) => b.z1 - b.z0 - a.z1 + a.z0)[0], len = big ? big.z1 - big.z0 : 1;
  const main = (/** @type {any} */ e) => { const b = rec.bodies[e.b]; return !b || b.z1 - b.z0 > len * .3; }, cap = first('capsize', main), sub = first('submerged', main), mag = first('mag'), split = first('split') ?? first('crackStart');
  let side = /** @type {-1 | 0 | 1} */ (cap ? (cap.roll < 0 ? -1 : 1) : 0); const end = sub ? Math.min(rec.n, Math.ceil(sub.t / rec.dt)) : rec.n;
  if (!side) for (let f = 0, most = 5; f < end; f++) { const r = rec.G[f * 6]; if (Math.abs(r) > most && Math.abs(r) < 170) { most = Math.abs(r); side = r < 0 ? -1 : 1; } }
  const boom = rec.before?.boom?.[0];
  return { side, capsizeAt: at(cap), magazine: boom ?? mag?.id ?? '', magazineAt: boom ? 0 : at(mag), breakAt: rec.before?.broke ? 0 : at(split), underAt: at(sub), heelDeg: rec.G[0], trimDeg: rec.G[1] };
}

/**
 * 一樣回空字串，不一樣回原因 @param {Verdict | null | undefined} v 沒有定案（舊的存檔、測試）就不比 @param {any} rec @param {any} sink
 */
export function differs(v, rec, sink) {
  if (!v?.sinkClass) return ''; const s = shown(rec), c = v.sinkClass, was = (/** @type {number} */ a, /** @type {number} */ b) => a >= 0 && (b < 0 || a <= b), m = /^magazine-(\d+)$/.exec(c), want = c === 'cap-left' || c === 'capsize-explode' ? -1 : c === 'cap-right' ? 1 : 0;
  if (m) { const id = sink.magazines?.[+m[1] - 1]?.id; return s.magazine === id && was(s.magazineAt, s.capsizeAt) ? '' : `彈藥庫：定案 ${id}，錄成 ${s.magazine || '沒爆'}`; }
  if (c === 'break') return s.breakAt >= 0 ? '' : '定案斷裂，錄成沒斷';
  if (c === 'hangar' || c === 'burn-out') return '';
  if (c !== 'capsize-explode' && was(s.magazineAt, s.capsizeAt < 0 ? s.underAt : s.capsizeAt)) return '錄出來的彈藥庫先爆了，定案沒有';
  if (was(s.breakAt, s.capsizeAt < 0 ? s.underAt : s.capsizeAt) && !v.also?.includes('break')) return '錄出來的船身先斷了，定案沒有';
  if (want && s.side !== want) return `翻的方向：定案${want < 0 ? '左' : '右'}，錄成${s.side < 0 ? '左' : s.side ? '右' : '沒翻'}`;
  if (c === 'capsize-explode') return s.magazineAt >= 0 && s.capsizeAt >= 0 ? '' : '定案翻覆後爆炸，錄成沒爆';
  // 平沉與船頭先沉的船，沉下去以後多半會慢慢側翻：看得見的時候翻錯邊才算不同
  const also = v.also?.includes('cap-left') ? -1 : v.also?.includes('cap-right') ? 1 : 0;
  return also && s.capsizeAt >= 0 && was(s.capsizeAt, s.underAt) && s.side !== also ? '一起記的方向和錄出來的相反' : '';
}
