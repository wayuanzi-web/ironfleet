// 進場點：這個單位進場那一刻要擺哪裡。寫死的一個地方，或跟著某一隊（那一隊會動，所以進場那一刻才算）。純算式，不改任何東西。
import { station } from './roster.js';
import { hullGap, quat, wrap } from './geom.js';
/** @typedef {import('../public.d.ts').SpawnPoint} SpawnPoint */
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Squad} Squad */
/** @typedef {import('./roster.js').Roster} Roster */
/** @typedef {{ height: (x: number, z: number) => number, depth: (x: number, z: number) => number }} Ground */

/** 飛機至少離地（水面）幾公尺〔預設〕 */
const CLEAR = 150;
/** 新進場的船和已經在場的船，船殼至少隔幾公尺〔預設〕 */
const ROOM = 100;
/** 整隊往艦隊那邊退，分幾段試；都不行就在艦隊四周一圈一圈找，最多幾圈 */
const PULL = 20, RINGS = 24;
/** 一圈裡先試哪一邊：後方是它剛開過的水，正前方最後 */
const ROUND = [4, 3, 5, 2, 6, 1, 7, 0].map(k => k * Math.PI / 4);

/** 寫得對不對；對的回空字串。開場前查，不等進場才發現 @param {any} g 分隊的開場資料 @param {readonly any[]} groups 全部分隊 @param {Roster} R */
export function badSpawn(g, groups, R) {
  const p = g.from; if (p === undefined || p === null) return ''; const o = p.offset, num = (/** @type {any[]} */ l) => l.every(Number.isFinite);
  if (typeof p !== 'object' || Array.isArray(p)) return 'from 要是一個進場點';
  if (g.more?.aboard) return 'from 和 aboard 只能寫一個：還在船上的從船上放出來';
  if (!o === !p.at) return 'from 要寫 at 或 offset，只能寫一個';
  if (!(p.speed >= 0) || !Number.isFinite(p.speed)) return 'from 的 speed 要是 0 以上的數字';
  if (!o) return Array.isArray(p.at) && p.at.length === 3 && num([...p.at, p.hdg]) ? '' : 'from 的 at 要是三個數字、hdg 要是數字';
  if (!num([o.fwdM, o.rightM, p.turnRad, p.alt])) return 'from 的 fwdM、rightM、turnRad、alt 要是數字';
  let ids = /** @type {readonly number[]} */ ([]); try { ids = R.ids(o.of); } catch { ids = []; }
  if (!ids.length) return `from 跟著的 ${o.of} 這一場沒有`; const names = new Set(ids.map(i => R.by(i).name));
  if (names.has(g.id)) return 'from 跟著自己';
  for (const x of groups) if (x.from && names.has(x.id)) return `from 跟著的 ${x.id} 自己也寫了 from，只准跟一層`;
  return '';
}

/** 還沒進場、之後會進來的 @param {Unit} u */
const due = u => !u.entered && u.left === null && u.body.life !== 'gone' && u.body.life !== 'dying';
/** 跟著哪一個：第一個還能打的；都還沒進場的，第一個等著進場的（照開場擺的地方）；都沒了就第一個，用它最後的位置 @param {Roster} R @param {string} of */
function lead(R, of) { const l = R.ids(of).map(R.by); return l.find(R.able) ?? l.find(due) ?? l[0]; }
const afloat = (/** @type {Unit} */ u) => u.cls === 'ship' || u.cls === 'sub';

/** @param {SpawnPoint} p @param {Unit} u @param {Squad} q 它那一隊；好幾個一起進場的照隊形往旁邊或往後排 @param {Roster} R @param {Ground} world @param {number} step @returns {{ pos: number[], hdg: number, speed: number }} */
export function spawnAt(p, u, q, R, world, step) {
  const slot = (/** @type {readonly number[]} */ at, /** @type {number} */ hdg, /** @type {number} */ id) => placeOf(at, hdg, q, id);
  if (!p.offset) return { pos: slot(p.at, p.hdg, u.id), hdg: p.hdg, speed: p.speed };
  const by = lead(R, p.offset.of), hdg = wrap(by.body.hdg + p.turnRad), at = shift(by.body.pos, by.body.hdg, p.offset.fwdM, p.offset.rightM);
  if (afloat(u)) { const pos = berth(at, by, u, q, R, world, step, (a, id) => slot(a, hdg, id), hdg); pos[1] = u.cls === 'sub' ? Math.max(p.alt, -u.body.box.lo[1] - world.depth(pos[0], pos[2])) : p.alt; return { pos, hdg, speed: p.speed }; }
  const pos = slot(at, hdg, u.id), top = world.height(pos[0], pos[2]); pos[1] = u.cls === 'air' ? Math.max(p.alt, Math.max(0, top) + CLEAR) : top;
  return { pos, hdg, speed: p.speed };
}
/** 從一點照隊形排，`id` 排到哪 @param {readonly number[]} at @param {number} hdg @param {Squad} q @param {number} id */
function placeOf(at, hdg, q, id) { const [right, back] = station(q.more?.formation, q.members.indexOf(id)); return shift(at, hdg, -back, right); }
/** 從一點照航向往前、往右幾公尺 @param {readonly number[]} p @param {number} hdg @param {number} fwd @param {number} right */
function shift(p, hdg, fwd, right) { const s = Math.sin(hdg), c = Math.cos(hdg); return [p[0] + s * fwd + c * right, p[1], p[2] - c * fwd + s * right]; }

/**
 * 船放哪裡：水要夠深、不貼到在場的船，也不貼到就要進場、已經知道會在哪裡的（跟著的那一隊、排隊中寫死位置的），不然誰先誰後結果就不同。艦隊開到岸邊時旁邊可能是淺灘，或上一批還停在那裡。
 * 同一批的一起往艦隊那邊退，隊形不變；整隊都放不下，才一艘一艘在艦隊四周找，先後方；再不行，挑不疊船的裡面最深的
 * @param {number[]} at @param {Unit} by @param {Unit} u @param {Squad} q @param {Roster} R @param {Ground} world @param {number} step @param {(a: number[], id: number) => number[]} slot @param {number} hdg
 */
function berth(at, by, u, q, R, world, step, slot, hdg) {
  const c = by.body.pos, rot = quat(hdg, 0, 0, [0, 0, 0, 1]), need = Math.max(1, -u.body.box.lo[1]);
  // 同一批＝同一隊裡正要進場、和這一步剛放下去的；他們彼此的距離是隊形寫的，不查
  const batch = q.members.filter(i => i === u.id || R.by(i).wait || (R.by(i).entered && R.by(i).since === step));
  const soon = (/** @type {Unit} */ v) => due(v) && !v.from?.offset && (v.wait || v.name === by.name);
  const there = R.units.filter(v => v.id !== u.id && afloat(v) && (v.entered ? v.left === null : soon(v))).map(v => { const f = v.entered ? null : v.from; return { id: v.id, box: v.body.box, ...(f?.at ? { pos: placeOf(f.at, f.hdg, R.squads[v.group], v.id), rot: quat(f.hdg, 0, 0, [0, 0, 0, 1]) } : { pos: v.body.pos, rot: v.body.rot }) }; }).filter(v => v.pos[1] + v.box.hi[1] > -need);
  const others = there.filter(v => !batch.includes(v.id));
  const deep = (/** @type {number[]} */ p) => world.depth(p[0], p[2]) > need, gap = (/** @type {number[]} */ p, /** @type {typeof there} */ l) => { const me = { pos: [p[0], 0, p[2]], rot, box: u.body.box }; let d = Infinity; for (const v of l) d = Math.min(d, hullGap(me, v)); return d; };
  for (let k = 0; k <= PULL; k++) { const f = 1 - k / PULL, a = [c[0] + (at[0] - c[0]) * f, 0, c[2] + (at[2] - c[2]) * f], l = batch.map(i => slot(a, i)); if (l.every(p => deep(p) && gap(p, others) >= ROOM)) return slot(a, u.id); }
  let best = slot(at, u.id), most = gap(best, there) >= ROOM ? world.depth(best[0], best[2]) : -Infinity; const each = 2 * u.body.reach + ROOM;
  for (let k = 0; k < RINGS; k++) for (const a of ROUND) { const p = shift(c, by.body.hdg + a, by.body.reach + u.body.reach + ROOM + k * each, 0); if (gap(p, there) < ROOM) continue; if (deep(p)) return p; const d = world.depth(p[0], p[2]); if (d > most) { most = d; best = p; } }
  return best;
}
