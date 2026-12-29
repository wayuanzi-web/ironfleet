// 誰用哪一層：照它在畫面上佔多大，不照種類。近景另外排名額：準星指著的 → 離鏡頭最近的 → 剛打中的 → 其餘照距離。
/** 一個三角形大約佔幾個畫素就夠細了；差多少以內不換（免得在邊界來回跳） */
export const PIXELS_PER_TRI = 6, STICKY = 0.1;
/** 球在畫面上大約佔幾個畫素 @param {number} radius @param {number} dist @param {number} pxPerRad 畫面高 ÷ 直向視角 */
export function pixels(radius, dist, pxPerRad) { const r = (radius / Math.max(dist, radius * 0.5)) * pxPerRad; return Math.PI * r * r * 0.35; }

/**
 * 由細到粗排好的幾層裡挑一層：最粗、但還夠細的那一層
 * @template {{ tris: number }} T @param {readonly T[]} levels @param {number} px @param {T | null} now @returns {T | null}
 */
export function choose(levels, px, now) {
  const need = px / PIXELS_PER_TRI;
  const at = (/** @type {number} */ n) => { let k = 0; for (let i = 0; i < levels.length; i++) if (levels[i].tris >= n) k = i; return k; };
  if (!levels.length) return null;
  const want = at(need), was = now ? levels.indexOf(now) : -1;
  if (was < 0 || was === want) return levels[want];
  // 換過去以後，需求再晃一成還是同一個答案，才換
  return levels[want < was ? at(need * (1 - STICKY)) : at(need * (1 + STICKY))];
}

/**
 * 近景給哪幾台。回傳照先後排好、最多 `models` 種
 * @param {readonly { id: number, unit: string, dist: number, big: boolean, target: boolean, hitAgo: number }[]} list @param {number | null} models
 */
export function rankClose(list, models) {
  const near = [...list].filter(u => u.big).sort((a, b) => a.dist - b.dist), out = [], kinds = new Set();
  const order = [...near.filter(u => u.target), ...near.slice(0, 1), ...near.filter(u => u.hitAgo < 8).sort((a, b) => a.hitAgo - b.hitAgo), ...near];
  const seen = new Set();
  for (const u of order) {
    if (seen.has(u.id)) continue; seen.add(u.id);
    if (!kinds.has(u.unit)) { if (models !== null && kinds.size >= models) continue; kinds.add(u.unit); }
    out.push(u);
  }
  return out;
}
/** 哪幾段近景：離鏡頭最近的先。`z`＝鏡頭在模型裡的前後位置 @param {readonly { z0: number, z1: number }[]} segs @param {number} z @param {number | null} max */
export function rankSegs(segs, z, max) {
  const off = (/** @type {{ z0: number, z1: number }} */ s) => (z < s.z0 ? s.z0 - z : z > s.z1 ? z - s.z1 : 0);
  return segs.map((s, i) => ({ i, d: off(s) })).sort((a, b) => a.d - b.d || a.i - b.i).slice(0, max ?? segs.length).map(s => s.i);
}
/** 換好近景的那幾段，併成最多兩段連續的範圍（平常層在那裡要讓開） @param {readonly { z0: number, z1: number }[]} segs @returns {[number, number, number, number]} */
export function cutsOf(segs) {
  /** @type {number[][]} */ const r = [];
  for (const s of [...segs].sort((a, b) => a.z0 - b.z0)) { const l = r[r.length - 1]; if (l && s.z0 <= l[1] + 0.01) l[1] = Math.max(l[1], s.z1); else r.push([s.z0, s.z1]); }
  r.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  return [r[0]?.[0] ?? 1, r[0]?.[1] ?? 0, r[1]?.[0] ?? 1, r[1]?.[1] ?? 0];
}
