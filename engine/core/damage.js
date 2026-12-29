// 傷害的共用算法：一筆傷害落在 `hull.json` 的哪幾區、每一區變成什麼樣子。船、飛機、車、火點、跑道段都用這一份；要不要沉、要不要墜，由各自的行為模組看分區決定。純函式，不留狀態。
import { clamp } from './geom.js';
/** @typedef {import('../public.d.ts').Damage} Damage */
/** @typedef {import('../public.d.ts').DamageResult} DamageResult */
/** 一區現在的樣子。`hp`＝還剩幾點；`until`＝第幾步恢復，0＝不會自己恢復 @typedef {{ state: import('../public.d.ts').ZoneState, hp: number, hpFrac: number, fire: number, until: number }} Zone */
/** 兵器表的一區（`hull.json` 的欄位原樣） @typedef {{ zone: string, kind: string, shape?: string, at?: readonly number[], size?: readonly number[], r?: number, to?: readonly number[], z0?: number, z1?: number, y0?: number, y1?: number, hp: number, suppress?: number | null, recoverSec?: number, repairSec?: number | null, armorMm?: number | { front?: number, side?: number, rear?: number, top?: number }, fire?: number, needsPower?: boolean }} ZoneSpec */

const SEC = 60;
/** 爆炸一次最多算最近的幾區〔預設值〕 */
export const BLAST_ZONES = 6;
/** 穿進去以後最多再走幾公尺才炸〔預設值〕 */
export const FUZE_M = 12;
/** 斜到幾度以上會彈開〔預設值〕 */
export const RICOCHET_DEG = 75;
/** 剛著火的火勢〔預設值〕 */
const FIRST_FIRE = 0.2;
const RANK = /** @type {Record<string, number>} */ ({ ok: 0, suppressed: 1, destroyed: 2 });

// ── 三態
/** 一區進入那個狀態以後，第幾步恢復 @param {ZoneSpec} z @param {string} state @param {number} step */
const due = (z, state, step) => state === 'suppressed' && (z.recoverSec ?? 0) > 0 ? step + Math.round(/** @type {number} */ (z.recoverSec) * SEC) : state === 'destroyed' && z.repairSec !== null && z.repairSec !== undefined ? step + Math.max(1, Math.round(z.repairSec * SEC)) : 0;
/**
 * 開場配好每一區。`initial`、`carried`、`step` 是行為模組 `create` 收到的那三份：前段帶來的優先，沒帶的照這一段的開場狀態；壓制與搶修從 `step` 開始數
 * @param {readonly ZoneSpec[]} list @param {any} [initial] @param {any} [carried] @param {number} [step] @returns {Record<string, Zone>}
 */
export function openZones(list, initial, carried, step = 0) {
  return Object.fromEntries(list.map(z => {
    const c = carried?.zones?.[z.zone], own = initial?.zones?.[z.zone] ?? 'ok', all = initial?.all ?? 'ok', state = c?.state ?? (RANK[own] > RANK[all] ? own : all);
    const hp = state === 'destroyed' ? 0 : c?.hp ?? z.hp, fire = [...(carried?.fires ?? initial?.fires ?? [])].find((/** @type {any} */ f) => f.zone === z.zone)?.size ?? 0;
    return [z.zone, { state, hp, hpFrac: hp / z.hp, fire, until: due(z, state, step) }];
  }));
}
/** 直接改成某個樣子（時間表叫的）。`step`＝行為模組 `set` 收到的那一份 @param {readonly ZoneSpec[]} list @param {Record<string, any>} zones @param {string} zone @param {import('../public.d.ts').ZoneState} state @param {number} step */
export function setZone(list, zones, zone, state, step) {
  const z = list.find(x => x.zone === zone), s = zones[zone]; if (!z || !s) return;
  if (state === 'destroyed') s.hp = 0; else if (s.state === 'destroyed') s.hp = z.hp; s.hpFrac = s.hp / z.hp; s.state = state; s.until = due(z, state, step);
}
/** 扣一區。同一步好幾筆，先算哪一筆結果都一樣 @param {ZoneSpec} z @param {Zone} s @param {number} amount @param {number} step */
function wound(z, s, amount, step) {
  if (!(amount > 0) || s.state === 'destroyed') return;
  s.hp = Math.max(0, s.hp - amount); s.hpFrac = s.hp / z.hp;
  const next = s.hp <= 0 ? 'destroyed' : typeof z.suppress === 'number' && amount >= z.suppress ? 'suppressed' : null;
  if (next) { s.state = next; s.until = due(z, next, step); }
}
/** 有沒有時間到了要恢復的。每一步每個單位都問，照清單走，不產生新東西 @param {readonly ZoneSpec[]} list @param {Record<string, any>} zones @param {number} step */
export function dueNow(list, zones, step) { for (let i = 0; i < list.length; i++) { const z = zones[list[i].zone]; if (z?.until > 0 && step >= z.until) return true; } return false; }
/** 時間到了：壓制的恢復、搶修好的補滿 @param {readonly ZoneSpec[]} list @param {Record<string, any>} zones @param {number} step */
export function mend(list, zones, step) {
  for (const z of list) { const s = zones[z.zone]; if (!s || !(s.until > 0) || step < s.until) continue; if (s.state === 'destroyed') { s.hp = z.hp; s.hpFrac = 1; } s.state = 'ok'; s.until = 0; }
}
/** 這一區現在能不能用：好的，而且要電的有電 @param {ZoneSpec} z @param {Zone} s @param {boolean} power */
export const works = (z, s, power) => s.state === 'ok' && !(z.needsPower && !power);

// ── 形狀：單位自己的座標（右、上、後）。`half`＝船身半寬，`section` 沒寫寬度，用它
/** @typedef {{ t: number, normal: number[] }} Ray */
const lo = (/** @type {any} */ z, /** @type {number} */ i, /** @type {number} */ half) => z.shape === 'section' ? [-half, z.y0, z.z0][i] : z.at[i] - z.size[i] / 2;
const hi = (/** @type {any} */ z, /** @type {number} */ i, /** @type {number} */ half) => z.shape === 'section' ? [half, z.y1, z.z1][i] : z.at[i] + z.size[i] / 2;
/** 一點到這一區最近幾公尺；在裡面是 0 @param {any} z @param {readonly number[]} p @param {number} half */
export function gapTo(z, p, half) {
  if (z.shape === 'sphere') return Math.max(0, Math.hypot(p[0] - z.at[0], p[1] - z.at[1], p[2] - z.at[2]) - z.r);
  if (z.shape === 'capsule') { const b = [0, 1, 2].map(i => z.to[i] - z.at[i]), n = b[0] * b[0] + b[1] * b[1] + b[2] * b[2], k = n ? clamp((b[0] * (p[0] - z.at[0]) + b[1] * (p[1] - z.at[1]) + b[2] * (p[2] - z.at[2])) / n, 0, 1) : 0; return Math.max(0, Math.hypot(...[0, 1, 2].map(i => p[i] - z.at[i] - b[i] * k)) - z.r); }
  let s = 0; for (let i = 0; i < 3; i++) { const d = p[i] - clamp(p[i], lo(z, i, half), hi(z, i, half)); s += d * d; } return Math.sqrt(s);
}
/** 圓球：從 p 往 d（長度 1）幾公尺碰到；沒有是 Infinity */
function ball(/** @type {readonly number[]} */ p, /** @type {readonly number[]} */ d, /** @type {readonly number[]} */ c, /** @type {number} */ r) { const o = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], b = d[0] * o[0] + d[1] * o[1] + d[2] * o[2], h = b * b - (o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r); return h < 0 || -b + Math.sqrt(h) < 0 ? Infinity : Math.max(0, -b - Math.sqrt(h)); }
/** 從 p 往 d（長度 1）走，幾公尺碰到這一區、碰到哪一面；沒碰到是 false @param {any} z @param {readonly number[]} p @param {readonly number[]} d @param {number} half @param {Ray} out */
export function rayTo(z, p, d, half, out) {
  if (z.shape === 'sphere' || z.shape === 'capsule') {
    let t = z.shape === 'sphere' ? ball(p, d, z.at, z.r) : Math.min(ball(p, d, z.at, z.r), ball(p, d, z.to, z.r)), c = z.at;
    if (z.shape === 'capsule') {
      const b = [0, 1, 2].map(i => z.to[i] - z.at[i]), o = [0, 1, 2].map(i => p[i] - z.at[i]), dot = (/** @type {readonly number[]} */ x, /** @type {readonly number[]} */ y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], bb = dot(b, b), bd = dot(b, d), bo = dot(b, o), A = bb - bd * bd, B = bb * dot(d, o) - bo * bd, h = B * B - A * (bb * dot(o, o) - bo * bo - z.r * z.r * bb);
      if (gapTo(z, p, half) === 0) t = 0; else if (A > 1e-9 && h >= 0) { const k = (-B - Math.sqrt(h)) / A, y = bo + k * bd; if (k >= 0 && y > 0 && y < bb) t = Math.min(t, k); }
      if (t < Infinity) { const y = bb ? clamp((bo + t * bd) / bb, 0, 1) : 0; c = z.at.map((/** @type {number} */ v, /** @type {number} */ i) => v + b[i] * y); }
    }
    if (t === Infinity) return false; const n = [0, 1, 2].map(i => p[i] + d[i] * t - c[i]), l = Math.hypot(n[0], n[1], n[2]); out.t = t; for (let i = 0; i < 3; i++) out.normal[i] = l > 1e-9 ? n[i] / l : -d[i]; return true;
  }
  let t0 = 0, t1 = Infinity, axis = -1;
  for (let i = 0; i < 3; i++) {
    const a = lo(z, i, half), b = hi(z, i, half); if (Math.abs(d[i]) < 1e-12) { if (p[i] < a || p[i] > b) return false; continue; }
    let x = (a - p[i]) / d[i], y = (b - p[i]) / d[i]; if (x > y) { const k = x; x = y; y = k; } if (x > t0) { t0 = x; axis = i; } if (y < t1) t1 = y; if (t0 > t1) return false;
  }
  if (axis < 0) { let m = Infinity; for (let i = 0; i < 3; i++) for (const [e, s] of [[lo(z, i, half), -1], [hi(z, i, half), 1]]) if (d[i] * s < 0 && Math.abs(p[i] - e) < m) { m = Math.abs(p[i] - e); axis = i; } if (axis < 0) axis = 1; }   // 一開始就在裡面：算最近的、迎面的那一面
  out.t = t0; for (let i = 0; i < 3; i++) out.normal[i] = i === axis ? (d[i] > 0 ? -1 : 1) : 0; return true;
}
const R1 = { t: 0, normal: [0, 0, 0] };
/** 從 p 往 d 走 `len` 公尺，第一個碰到哪一區；沒有是 -1。`out` 填距離與那一面 @param {readonly ZoneSpec[]} list @param {readonly number[]} p @param {readonly number[]} d @param {number} len @param {number} half @param {Ray} out */
export function firstZone(list, p, d, len, half, out) { let best = -1; out.t = Infinity; for (let i = 0; i < list.length; i++) if (list[i].shape && rayTo(list[i], p, d, half, R1) && R1.t <= len && R1.t < out.t) { best = i; out.t = R1.t; for (let k = 0; k < 3; k++) out.normal[k] = R1.normal[k]; } return best; }
/** 有寫形狀的分區才量得出打在哪裡 @param {readonly ZoneSpec[] | undefined} list */
export const shaped = list => !!list?.some(z => z.shape);

// ── 裝甲與穿深
/** 彈種的 `pen` 表（距離、毫米）照飛了多遠內插；沒有表是 null＝不看裝甲 @param {readonly (readonly [number, number])[] | null | undefined} table @param {number} m */
export function penAt(table, m) { if (!table?.length) return null; if (m <= table[0][0]) return table[0][1]; for (let i = 1; i < table.length; i++) { const [b, y] = table[i], [a, x] = table[i - 1]; if (m <= b) return x + (y - x) * (m - a) / (b - a); } return table[table.length - 1][1]; }
/** 那一面的裝甲。`normal`＝打到的那一面，單位自己的座標；沒寫的面用 `side` @param {ZoneSpec['armorMm']} a @param {readonly number[]} normal */
export function armorAt(a, normal) { if (a === undefined || typeof a === 'number') return a ?? 0; const [x, y, z] = normal.map(Math.abs), side = a.side ?? 0; return y > x && y > z ? a.top ?? side : z > x ? (normal[2] < 0 ? a.front : a.rear) ?? side : side; }

/**
 * 一筆傷害分到各區，直接改 `zones`，回傳核心要的結果（`killed` 由行為模組自己填）。
 * - 爆炸、破片（`radiusM` 大於 0）：最近的 6 區各扣 `power × (1 − (d/radiusM)²)`，d 量到那一區最近的一點。
 * - 其他：打中的那一區扣全部。有穿深的一路往裡穿，穿不過就停；穿進去 12 公尺內走到的最裡面那一區挨那一下。
 * - 撞擊（`ram`）：和沒有穿深的直擊一樣，撞到的那一區扣全部。
 * - 水下（`underwater`）不扣分區：破口 `holeM2` 由船、潛艦自己收。
 * @param {readonly ZoneSpec[]} list @param {Record<string, Zone>} zones @param {Damage} d @param {{ half?: number, roll?: () => number }} [o] `half`＝船身半寬（`size.hi[0]`）；`roll`＝自己的亂數 0–1，給了才會著火
 * @returns {DamageResult}
 */
export function spread(list, zones, d, o = {}) {
  const half = o.half ?? 1e9, out = /** @type {{ zone: string, from: import('../public.d.ts').ZoneState, to: import('../public.d.ts').ZoneState }[]} */ ([]);
  const say = (/** @type {import('../public.d.ts').HitResult} */ result) => ({ result, killed: false, cause: d.cause, zones: out });
  if (d.kind === 'underwater' || !list.length || !(d.power > 0)) return say('burst');
  /** @param {number} i @param {number} amount @param {number} [k] 離爆點遠，著火的機會也跟著少 */
  const hit = (i, amount, k = 1) => { const z = list[i], s = zones[z.zone], from = s.state; wound(z, s, amount, d.step); if (o.roll && d.igniteP > 0 && s.fire === 0 && o.roll() < d.igniteP * k * (z.fire ?? 0)) s.fire = FIRST_FIRE; out.push({ zone: z.zone, from, to: s.state }); };
  if (d.radiusM > 0 && d.kind !== 'pierce') {
    const l = list.map((z, i) => ({ i, m: z.shape ? gapTo(z, d.local, half) : 0 })).filter(x => x.m < d.radiusM).sort((a, b) => a.m - b.m || a.i - b.i).slice(0, BLAST_ZONES);
    for (const { i, m } of l) { const k = 1 - (m / d.radiusM) ** 2; hit(i, d.power * k, k); } return say('burst');
  }
  const dir = d.localDir ?? [0, -1, 0], ray = { t: 0, normal: [0, 0, 0] };
  if (d.kind !== 'pierce' || d.penMm === null) { let i = firstZone(list, d.local, dir, Infinity, half, ray); if (i < 0) i = nearest(list, d.local, half); hit(i, d.power); return say(d.kind === 'pierce' ? 'pen' : 'burst'); }
  const path = list.map((z, i) => z.shape && rayTo(z, d.local, dir, half, ray) ? { i, t: ray.t, normal: [...ray.normal] } : null).filter(x => x !== null).sort((a, b) => a.t - b.t || a.i - b.i);
  if (!path.length) path.push({ i: nearest(list, d.local, half), t: 0, normal: [...(d.localNormal ?? dir.map(v => -v))] });
  let left = d.penMm, deep = -1; const first = path[0].t;
  for (const { i, t, normal } of path) {
    if (t - first > FUZE_M) break; const cos = Math.abs(normal[0] * dir[0] + normal[1] * dir[1] + normal[2] * dir[2]), mm = armorAt(list[i].armorMm, normal);
    if (mm > 0 && deep < 0 && cos < Math.cos(RICOCHET_DEG * Math.PI / 180)) return say('ricochet'); const need = mm / Math.max(0.1, cos); if (left < need) break; left -= need; deep = i;
  }
  if (deep < 0) return say('no-pen'); hit(deep, d.power); return say('pen');
}
/** @param {readonly ZoneSpec[]} list @param {readonly number[]} p @param {number} half */
function nearest(list, p, half) { let b = 0, m = Infinity; for (let i = 0; i < list.length; i++) { const g = list[i].shape ? gapTo(list[i], p, half) : 0; if (g < m) { m = g; b = i; } } return b; }
