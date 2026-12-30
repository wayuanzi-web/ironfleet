// 投放條件：太低、太高、太快、角度不對。數字全部在武器檔的 `release`，炸彈、魚雷、飛彈同一套。
/** @typedef {import('../../core/parts.js').World} World */
/** @typedef {{ pos: ArrayLike<number>, vel: ArrayLike<number> }} Moving */
/** 腳下的海面或地面多高 @param {World | null} world @param {number} x @param {number} z */
export const floor = (world, x, z) => Math.max(0, world?.height(x, z) ?? 0);
/** 哪一條沒過；都過是空字串 @param {any} w @param {Moving} b @param {World | null} world */
export function release(w, b, world) {
  const r = w.release; if (!r) return ''; const high = b.pos[1] - floor(world, b.pos[0], b.pos[2]), v = Math.hypot(b.vel[0], b.vel[1], b.vel[2]), dive = Math.atan2(-b.vel[1], Math.hypot(b.vel[0], b.vel[2]));
  if (r.minM !== undefined && high < r.minM) return 'release-low'; if (r.maxM !== undefined && high > r.maxM) return 'release-high'; if (r.maxSpeed !== undefined && v > r.maxSpeed) return 'release-fast';
  return r.dive && (dive < r.dive[0] - 1e-9 || dive > r.dive[1] + 1e-9) ? 'release-angle' : '';
}
/** 沒過就投不下去的那一種（`onFail` 沒寫就是）；其他的投得下去，但會壞 @param {any} w @param {Moving} b @param {World | null} world */
export const blocked = (w, b, world) => ((w.release?.onFail ?? 'blocked') === 'blocked' ? release(w, b, world) : '');
/** 原因要印的數字：離地幾公尺、每秒幾公尺、幾弧度 @param {any} w @param {string} why @returns {Record<string, number> | null} */
export function limits(w, why) {
  const r = w.release ?? {}; if (why === 'release-low') return { min: r.minM }; if (why === 'release-high') return { max: r.maxM }; if (why === 'release-fast') return { max: r.maxSpeed };
  return why === 'release-angle' ? { min: Math.round(r.dive[0] * 180 / Math.PI), max: Math.round(r.dive[1] * 180 / Math.PI) } : null;
}
