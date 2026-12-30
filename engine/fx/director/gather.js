// 事件 → 要演的清單。純函式：同一批事件、同一份快照，永遠挑出同一批。
import { fireLevel } from './size.js';
import { familyOf, impactFx, unitFx, weaponFx, zoneFx } from './pick.js';
import { hash } from '../rand.js';
/** @typedef {import('./types.js').Cue} Cue */
/** @typedef {import('./types.js').Dose} Dose */
/** @typedef {import('../../public.d.ts').SimEvent} SimEvent */
/** @typedef {import('../../public.d.ts').Snapshot} Snapshot */
/** @typedef {{ defaults: any, unit(id: string): any, hull(id: string): any, weapon(id: string): any, land(x: number, z: number): boolean, stepSec: number }} Book 查表用的 */
/** @typedef {{ at: number[], dir?: number[], sizeM?: number, zone?: string }} Point */

const { hypot } = Math;
/** 單位身上的一點 → 世界 @param {{ pos: readonly number[], rot: readonly number[] }} u @param {readonly number[]} p @param {boolean} [dirOnly] @returns {[number, number, number]} */
export function onUnit(u, p, dirOnly = false) {
  const [x, y, z, w] = u.rot, tx = 2 * (y * p[2] - z * p[1]), ty = 2 * (z * p[0] - x * p[2]), tz = 2 * (x * p[1] - y * p[0]);
  const r = [p[0] + w * tx + y * tz - z * ty, p[1] + w * ty + z * tx - x * tz, p[2] + w * tz + x * ty - y * tx]; return dirOnly ? /** @type {any} */ (r) : [r[0] + u.pos[0], r[1] + u.pos[1], r[2] + u.pos[2]];
}
/** 世界 → 單位自己的座標 @param {{ pos: readonly number[], rot: readonly number[] }} u @param {readonly number[]} at @returns {[number, number, number]} */
export const offUnit = (u, at) => onUnit({ pos: [0, 0, 0], rot: [-u.rot[0], -u.rot[1], -u.rot[2], u.rot[3]] }, [at[0] - u.pos[0], at[1] - u.pos[1], at[2] - u.pos[2]]);
/** 船身中線那裡的甲板多高；查不到是 null @param {any} hull @param {number} z @returns {number | null} */
export function deckAt(hull, z) {
  const T = hull?.layout?.deck?.length ? hull.layout.deck : hull?.outline?.rows; if (!T?.length || z < T[0][0] || z > T[T.length - 1][0]) return null; let i = 1; while (i < T.length - 1 && T[i][0] < z) i++; const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0] || 1)));
}
/** 火與煙從甲板上冒：彈藥庫、油艙的點在船身裡面，抬到那裡的甲板 @param {any} hull @param {Point} p @returns {Point} */
function deckUp(hull, p) { const y = p.dir && p.dir[1] < 0.7 ? null : deckAt(hull, p.at[2]); return y !== null && p.at[1] < y - 0.5 && (hull.layout?.deck?.length || p.at[1] < 2) ? { ...p, at: [p.at[0], y, p.at[2]] } : p; }
/**
 * 爆在船裡面時火從哪裡擠出來：附近張開的口（彈藥庫的不算，那是要爆了才用的），最多三個；加上那一段船身多寬、甲板多高
 * @param {any} hull @param {readonly number[]} at 打在哪，船自己的座標 @param {number} kg
 */
export function openings(hull, at, kg) {
  if (!hull?.size) return {}; const far = 5 * Math.cbrt(Math.max(1, kg)), deck = hull.layout?.deck, row = deck?.length ? deck.reduce((/** @type {any} */ a, /** @type {any} */ b) => Math.abs(b[0] - at[2]) < Math.abs(a[0] - at[2]) ? b : a) : null, long = hull.size.hi[2] - hull.size.lo[2], end = Math.min(1, 3.2 * (0.5 - Math.abs(at[2] - (hull.size.hi[2] + hull.size.lo[2]) / 2) / long) + 0.15);
  const vents = Object.keys(hull.points ?? {}).filter(n => /^(fire|smoke|blast)_(?!mag)/.test(n)).map(n => deckUp(hull, hull.points[n])).map(p => ({ at: p.at, dir: p.dir ?? [0, 1, 0], sizeM: p.sizeM ?? 3, d: hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) })).filter(p => p.d > 3 && p.d < far).sort((a, b) => a.d - b.d).slice(0, 3).map(({ d, ...p }) => p);
  return { vents, hull: { half: row?.[2] ?? hull.size.hi[0] * Math.max(0.3, end), y: row?.[1] ?? deckAt(hull, at[2]) ?? Math.min(at[1], hull.size.hi[1] * 0.3), x: at[0], z: at[2] } };
}
/** 那一區給這一族效果用的點：先找同一區、名稱開頭對的，再找那一區隨便一個點，最後用分區的中央 @param {any} D @param {any} hull @param {string} zone @param {string} id @param {any} [named] 直接點名的點 @returns {Point} */
export function pointOf(D, hull, zone, id, named) {
  const P = hull?.points ?? {}, names = Object.keys(P), want = [named ?? []].flat(); for (const n of want) if (P[n]) return P[n];
  for (const head of D.points[familyOf(id)] ?? []) { const n = names.find(k => k.startsWith(head) && P[k].zone === zone); if (n) return P[n]; }
  const any = names.find(k => P[k].zone === zone); if (any) return P[any];
  const z = (hull?.zones ?? []).find((/** @type {any} */ q) => q.zone === zone); if (z?.at) return { at: [z.at[0], (z.y1 ?? z.at[1] + (z.r ?? 1)), z.at[2]], dir: [0, 1, 0], sizeM: z.z1 !== undefined ? Math.min(8, Math.abs(z.z1 - z.z0) * 0.12) : (z.r ?? 1) * 1.2 };
  return { at: [0, 1, 0], dir: [0, 1, 0], sizeM: undefined };
}

/** @param {readonly SimEvent[]} evs @param {Snapshot} snap @param {Book} book @param {(shot: number) => readonly number[] | undefined} [lastSeen] 被攔截的彈最後在哪 @returns {Cue[]} */
export function gather(evs, snap, book, lastSeen = () => undefined) {
  const { defaults: D } = book, out = /** @type {Cue[]} */ ([]), dt = book.stepSec;
  const when = (/** @type {any} */ e) => snap.t - (snap.step - e.step + 1 - (e.tau ?? 0)) * dt, view = (/** @type {number | undefined} */ id) => id === undefined ? undefined : snap.units.get(id);
  const kindOf = (/** @type {any} */ u) => u ? book.unit(u.unit) : null, seedOf = (/** @type {any} */ e, /** @type {string} */ id) => (Math.imul(e.id + 1, 0x9e3779b1) ^ hash(id)) >>> 0;
  /** 同一發彈炸到好幾艘會各有一筆：只演一次，直接命中的優先 @type {Map<string, any>} */ const shots = new Map();
  const rank = (/** @type {any} */ e) => e.kind === 'hit' && e.impact.result !== 'near-miss' ? 0 : e.kind === 'miss' ? 1 : 2;
  for (const e of /** @type {any[]} */ (evs)) if (e.impact && e.shot !== undefined && (e.kind === 'hit' || e.kind === 'miss')) { const k = `${e.shot}:${e.step}`, was = shots.get(k); if (!was || rank(e) < rank(was)) shots.set(k, e); }

  /** 從單位的一區演 @param {any} e @param {any} u @param {string} zone @param {string} id @param {any} [o] */
  const fromZone = (e, u, zone, id, o = {}) => {
    const h = book.hull(u.unit), q0 = pointOf(D, h, zone, id, o.at), p = held(id) ? deckUp(h, q0) : q0, air = kindOf(u)?.class === 'air', d = o.delaySec, late = Array.isArray(d) ? d[0] + (d[1] - d[0]) * ((e.id * 0.618) % 1) : d ?? 0;
    // 翻過來的船：那一區在水下，前兆是水面一閃一閃
    const at = onUnit(u, p.at); if (o.over) { out.push({ id, at: [at[0], 0, at[2]], t: when(e), seed: seedOf(e, id), zone, sec: o.sec, dose: { sizeM: p.sizeM, medium: 'surface', mat: 'water', how: 'capsized', vel: u.vel } }); return; }
    out.push({ id, at, t: when(e) + late, seed: seedOf(e, id), unit: u.id, zone, hand: e.hand, sec: o.sec, dose: { sizeM: p.sizeM, chargeKg: o.chargeKg, normal: onUnit(u, p.dir ?? [0, 1, 0], true), vel: u.vel, medium: air ? 'air' : 'skin', mat: 'steel', fire: u.zones[zone]?.fire || undefined, ...o.dose } });
  };
  for (const e of /** @type {any[]} */ (evs)) {
    const u = view(e.target ?? e.who), t = when(e);
    if (e.impact) {
      if ((e.kind === 'hit' || e.kind === 'miss') && e.shot !== undefined && shots.get(`${e.shot}:${e.step}`) !== e) continue;
      let q = e.impact; const w = e.weapon ? book.weapon(e.weapon) : null, from = kindOf(view(e.by))?.class;
      // 時間表的爆炸只說「在表面」：那裡是陸地就當土
      if (q.medium === 'surface' && q.mat === 'none') q = { ...q, ...(book.land(q.at[0], q.at[2]) ? { medium: 'ground', mat: 'soil' } : { mat: 'water' }) };
      let id = e.kind === 'crash' ? unitFx(D, kindOf(view(e.who) ?? u), 'crash') ?? 'break.crash' : e.kind === 'collapse' ? 'collapse.building' : e.data?.source === 'cookoff' && !q.fx ? cookoff(D, kindOf(u), q.chargeKg) : impactFx(D, q, w, from); if (!id) continue;
      const speed = hypot(q.vel[0], q.vel[1], q.vel[2]) || 1, how = e.kind === 'crash' ? (-q.vel[1] / speed < 0.36 ? 'flat' : 'steep') : q.weapon === 'torpedo' && q.medium === 'under' && q.normal[1] < -0.5 && u ? 'keel' : undefined;
      // 打在單位身上的釘在它身上，跟著走；打穿船殼才爆的，模擬只說「打穿了」，這裡當成爆在裡面
      const on = u && q.medium !== 'air' && e.kind === 'hit' && q.result !== 'near-miss', kind = on ? kindOf(u) : null, ship = on && (kind ? kind.class === 'ship' || kind.class === 'sub' : !!book.hull(u.unit)?.points), local = on ? offUnit(u, q.at) : null, deep = ship && q.medium === 'skin' && q.result === 'pen' && q.chargeKg > 0;
      out.push({ id, at: q.at, t, seed: q.seed ?? seedOf(e, id), hand: e.hand, dose: { ...q, ...(deep ? { medium: 'inside' } : {}), calMm: w?.calMm, ownKg: w?.chargeKg, how, ...(ship && local ? openings(book.hull(u.unit), local, q.chargeKg) : {}) }, ...(on ? { unit: u.id, local } : {}) });
      continue;
    }
    if (e.kind === 'intercepted') { const at = lastSeen(e.data.shot); if (at) out.push({ id: 'blast.he', at: /** @type {any} */ ([at[0], at[1], at[2]]), t, seed: seedOf(e, 'x'), dose: { chargeKg: book.weapon(e.weapon)?.chargeKg, medium: 'air', mat: 'none' } }); continue; }
    if (!u) continue; const kind = kindOf(u), hull = book.hull(u.unit), zoneInfo = (/** @type {string} */ z) => (hull?.zones ?? []).find((/** @type {any} */ x) => x.zone === z) ?? null;
    switch (e.kind) {
      case 'fire': {
        const w = e.weapon ? book.weapon(e.weapon) : null, id = w && weaponFx(D, w, 'launch', {}, kind?.class); if (!id) break;
        const m = e.data.muzzle ? hull?.muzzles?.[e.data.muzzle] : Object.values(hull?.muzzles ?? {})[0], len = Math.abs(hull?.size?.lo?.[2] ?? 4), to = view(e.target), at = onUnit(u, m?.at ?? [0, kind?.class === 'air' ? 0 : 3, kind?.class === 'air' ? -len * 0.9 : -len * 0.3]);
        let dir = onUnit(u, m?.dir ?? [0, 0, -1], true); if (to && !e.data.muzzle) { const d = [to.pos[0] - at[0], to.pos[1] - at[1], to.pos[2] - at[2]], l = hypot(d[0], d[1], d[2]) || 1; dir = [d[0] / l, d[1] / l, d[2] / l]; }
        out.push({ id, at, t, seed: seedOf(e, id), unit: u.id, hand: e.hand, sec: id.startsWith('trail.') ? 0.4 : undefined, dose: { calMm: e.data.calMm || w.calMm, vel: u.vel, normal: dir, medium: 'air', mat: 'steel' } }); break;
      }
      case 'zone': {
        const s = e.data.state; if (s === 'ok') break; const list = zoneFx(D, kind, zoneInfo(e.data.zone), s);
        // 會一直冒的（火、煙、漏）由快照那一邊撐著，這裡只演一次性的
        for (const f of list) if (!held(f.id)) fromZone(e, u, e.data.zone, f.id, f); break;
      }
      case 'chain': for (const f of zoneFx(D, kind, zoneInfo(e.data.to), 'chain')) fromZone(e, u, e.data.to, f.id, f); break;
      case 'cookoff-start': for (const id of D.events['cookoff-start']) fromZone(e, u, e.data.zone, id, { sec: e.data.sec, over: onUnit(u, [0, 1, 0], true)[1] < 0 }); break;
      case 'crack': { const c = hull?.cuts?.[e.data.cut], z = typeof c === 'number' ? c : c?.z ?? c?.at?.[2] ?? 0, wide = (hull?.size?.hi?.[0] ?? 8) * 2; for (const id of D.events.crack) out.push({ id, at: onUnit(u, [0, 1, z]), t, seed: seedOf(e, id), unit: u.id, dose: { sizeM: wide, vel: u.vel, normal: onUnit(u, [1, 0, 0], true), medium: 'skin', mat: 'steel', how: e.data.stage } }); break; }
      case 'capsize': { const wide = hull?.size?.hi?.[0] ?? 8, side = e.data.side === 'port' ? -1 : 1; for (const id of D.events.capsize) out.push({ id, at: onUnit(u, [side * wide, 0, 0]), t, seed: seedOf(e, id), unit: u.id, dose: { sizeM: wide * 2, vel: u.vel, normal: onUnit(u, [side, 0, 0], true), medium: 'surface', mat: 'water' } }); break; }
      case 'submerge': { const lo = hull?.size?.lo?.[2] ?? -40, hi = hull?.size?.hi?.[2] ?? 40, part = e.data.part, z = part === 'bow' ? lo * 0.8 : part === 'stern' ? hi * 0.8 : 0; for (const id of D.events[part === 'whole' ? 'submerge-whole' : 'submerge']) { const p = onUnit(u, [0, 0, z]); out.push({ id, at: [p[0], 0, p[2]], t, seed: seedOf(e, id), dose: { sizeM: part === 'whole' ? (hi - lo) * 0.5 : (hi - lo) * 0.2, medium: 'surface', mat: 'water' } }); } break; }
      case 'collapse': fromZone(e, u, e.data.zone, 'collapse.building'); break;
      case 'life': {
        // 核心現在還不發 crash：飛機沒了的那一刻，在它的位置演一次墜毀
        if (kind?.class === 'air' && e.data.life === 'gone') { const land = book.land(u.pos[0], u.pos[2]), v = hypot(u.vel[0], u.vel[1], u.vel[2]) || 1, id = unitFx(D, kind, 'crash') ?? 'break.crash'; out.push({ id, at: u.pos, t, seed: seedOf(e, id), dose: { ...airframe(kind, hull), fuelKg: left(kind, u), vel: u.vel, normal: [0, 1, 0], medium: land ? 'ground' : 'surface', mat: land ? 'soil' : 'water', how: -u.vel[1] / v < 0.36 ? 'flat' : 'steep', who: u.id } }); }
        // 被大的打到、當場散掉
        else if (kind?.class === 'air' && e.data.life === 'dying' && evs.some((/** @type {any} */ x) => x.kind === 'hit' && x.target === u.id && (x.impact?.chargeKg ?? 0) >= 5 && x.impact.result !== 'near-miss')) { const id = unitFx(D, kind, 'breakup') ?? 'break.aircraft'; out.push({ id, at: u.pos, t, seed: seedOf(e, id), unit: u.id, local: [0, 0, 0], dose: { ...airframe(kind, hull), who: u.id, vel: u.vel, normal: [0, 1, 0], medium: 'air', mat: 'steel' } }); }
        break;
      }
      default:
    }
  }
  return out;
}
/** 飛機多長多寬、散成幾塊：解體的演出照它縮放 @param {any} kind @param {any} hull */
const airframe = (kind, hull) => { const s = hull?.size, kg = kind?.massKg ?? kind?.move?.[0]?.params?.massKg, wide = s ? s.hi[0] - s.lo[0] : undefined; return { sizeM: s ? s.hi[2] - s.lo[2] : undefined, spanM: wide, massKg: kg, pieces: kind?.breakParts?.length || (kind?.prop && kind.engines?.length > 1 ? 7 : 5), jet: !kind?.prop }; };
/** 掉下去的時候還剩多少油（公斤）。快照沒有每一架的油量：有 `aux.fuel` 用它，沒有當剩六成；兵器表沒寫載油的，當全重的一成半（推估） @param {any} kind @param {any} u */
const left = (kind, u) => (kind?.fuel?.kg ?? (kind?.massKg ?? kind?.move?.[0]?.params?.massKg ?? 3000) * 0.15) * (u.aux?.fuel ?? 0.6);
/** 殉爆：帶的量大的船是彈藥庫 @param {any} D @param {any} unit @param {number} kg */
const cookoff = (D, unit, kg) => { const r = D.units[unit?.class ?? 'fixed'] ?? D.units.fixed; return unit?.fx?.cookoff ?? (r.big && kg > r.big.overKg ? r.big.cookoff : r.cookoff ?? 'blast.ordnance'); };
/** 這一族是不是「撐著」的 @param {string} id */
export const held = id => /^(fire|smoke|leak)\./.test(id) && id !== 'fire.flash' && id !== 'smoke.knocked' && id !== 'smoke.after-blast';

/** 一格最多開幾個新的；多的併進最近的同一族，炸藥量加起來 @param {Cue[]} cues @param {number} most @returns {Cue[]} */
export function merge(cues, most) {
  if (cues.length <= most) return cues;
  const keep = cues.slice(0, most).map(c => ({ ...c, dose: { ...c.dose } }));
  for (const c of cues.slice(most)) { let to = null, best = Infinity; for (const k of keep) if (familyOf(k.id) === familyOf(c.id)) { const d = hypot(k.at[0] - c.at[0], k.at[1] - c.at[1], k.at[2] - c.at[2]); if (d < best) { best = d; to = k; } } if (to) { to.dose.chargeKg = (to.dose.chargeKg ?? 0) + (c.dose.chargeKg ?? 0); to.hand ||= c.hand; } }
  return keep;
}

/** 這艘現在已經掉了哪幾件（`hull.json` 的 `drops`）：照那一區壞到幾成算 @param {any} hull @param {any} zones @returns {string[]} */
export const fallen = (hull, zones) => Object.keys(hull?.drops ?? {}).filter(n => { const d = hull.drops[n], z = zones?.[d.zone]; return !!z && hurtOf(z) >= (d.when ?? 1) - 1e-6; });
/** 壞到幾成 @param {{ hpFrac?: number, state?: string }} z */
const hurtOf = z => z.state === 'destroyed' ? 1 : 1 - (z.hpFrac ?? 1);
/**
 * 燒大了不只一個火點：先從那一區已經張開的破口冒出來，三級以上再沿著甲板多燒幾處，連成一片。位置固定，不用亂數
 * @param {any} hull @param {string} zone @param {number} fire @param {Point} first @param {{ hpFrac?: number, state?: string }} now @returns {[string, Point, number][]} [記號, 點, 火勢的幾成]
 */
export function spread(hull, zone, fire, first, now) {
  const lv = fireLevel(fire), out = /** @type {[string, Point, number][]} */ ([]); if (lv < 2) return out; const hurt = hurtOf(now), size = first.sizeM ?? 6;
  for (const n in hull?.breaches ?? {}) { const b = hull.breaches[n]; if (b.zone !== zone || hurt < (b.when ?? 0.7) || out.length >= (lv > 3 ? 2 : 1)) continue; const side = (b.dir?.[1] ?? 0) < 0.7; out.push([`:${n}`, { at: [b.at[0], b.at[1] + (side ? b.size[1] * 0.35 : 0), b.at[2]], dir: side ? [b.dir[0], 0.35, b.dir[2]] : [0, 1, 0], sizeM: Math.min(b.size[0], b.size[1]) * 0.6 }, 0.75]); }
  const z = (hull?.zones ?? []).find((/** @type {any} */ q) => q.zone === zone); if (z?.z0 === undefined || lv < 3) return out;
  const long = z.z1 - z.z0, more = Math.min(lv - 2, Math.floor(long / 14)); for (let i = 0; i < more; i++) { const at = Math.max(z.z0 + long * 0.08, Math.min(z.z1 - long * 0.08, first.at[2] + (i % 2 ? -1 : 1) * Math.min(long * 0.36, 26) * (1 + (i >> 1)))), y = deckAt(hull, at); if (y === null || y <= 0.5) continue; out.push([`:${i}`, { at: [first.at[0] * 0.4 + (i % 2 ? -1 : 1) * size * 0.35, y, at], dir: [0, 1, 0], sizeM: size * (0.85 - 0.12 * i) }, 1 - 0.14 * (i + 1)]); }
  return out;
}
/**
 * 會一直冒的，全部從現在的狀態算，不從事件記：存檔還原、快轉之後照樣長得出來
 * @param {Snapshot} snap @param {Book} book @param {{ fires?: any, slicks?: any, wrecks?: any } | null} world 會變的世界：持續的火、油、船骸
 * @returns {Map<string, { id: string, unit?: number, zone?: string, local?: readonly number[], at?: readonly number[], shot?: number, dose: Dose, sec?: number | null }>}
 */
export function standing(snap, book, world) {
  const D = book.defaults, out = new Map();
  for (const u of snap.units.values()) {
    if (u.life === 'gone') continue; const kind = book.unit(u.unit), hull = book.hull(u.unit), zones = /** @type {any} */ (u.zones);
    const add = (/** @type {string} */ zone, /** @type {string} */ id, /** @type {number | undefined} */ fire, /** @type {Point} */ p, /** @type {string} */ tag = '') => { if (kind?.class === 'ship' && onUnit(u, p.at)[1] < -0.5) return; /* 沉到水下的不冒 */ out.set(`${u.id}:${zone}:${id}${tag}`, { id, unit: u.id, zone, local: p.at, dose: { sizeM: p.sizeM, fire, hurt: zones[zone]?.hpFrac === undefined ? undefined : 1 - zones[zone].hpFrac, normal: p.dir ?? [0, 1, 0], medium: kind?.class === 'air' ? 'air' : 'skin', mat: 'steel', ...(tag ? { how: 'more' } : {}) } }); };
    const put = (/** @type {string} */ zone, /** @type {string} */ id, /** @type {number | undefined} */ fire) => { const p = pointOf(D, hull, zone, id); add(zone, id, fire, held(id) ? deckUp(hull, p) : p); if (kind?.class === 'ship' && id.startsWith('fire.') && fire) for (const [tag, q, k] of spread(hull, zone, fire, p, zones[zone])) add(zone, id, fire * k, q, tag); };
    for (const zone in zones) {
      const z = zones[zone], info = (hull?.zones ?? []).find((/** @type {any} */ x) => x.zone === zone) ?? null; if (z.state === 'ok' && !(z.fire > 0)) continue;
      const list = z.state === 'ok' ? [] : zoneFx(D, kind, info, z.state).filter(f => held(f.id)), burning = list.find(f => f.id.startsWith('fire.'))?.id ?? unitFx(D, kind, 'fire');
      if (z.fire > 0 && burning) put(zone, fireLevel(z.fire) > 1 || kind?.class === 'air' ? burning : unitFx(D, kind, 'hurt') ?? burning, z.fire);
      for (const f of list) if (!f.id.startsWith('fire.')) put(zone, f.id, undefined);
      // 壞了但沒在燒：一縷灰煙。燒不燒看模擬的火勢，不看效果
      if (!(z.fire > 0) && list.length && list.every(f => f.id.startsWith('fire.'))) { const id = unitFx(D, kind, 'hurt'); if (id && held(id)) put(zone, id, undefined); }
    }
  }
  const w = /** @type {any} */ (snap).world ?? world, list = (/** @type {any} */ x) => Array.isArray(x) ? x : [], K = D.world;
  list(w?.fires).forEach((f, i) => { const id = f.fx ?? (f.kind === 'oil' ? K.oil : K.fires); out.set(`f${f.id ?? i}`, { id, at: f.at, dose: { sizeM: (f.radiusM ?? 5) * 1.2, fire: f.size ?? f.fire ?? 0.7, medium: 'ground' } }); });
  list(w?.slicks).forEach((s, i) => { out.set(`o${s.id ?? i}`, { id: K.slicks, at: s.at, dose: { sizeM: s.radiusM ?? 40, medium: 'surface' }, sec: 300 }); if (s.burning) out.set(`b${s.id ?? i}`, { id: K.oil, at: s.at, dose: { sizeM: Math.min(60, (s.radiusM ?? 20) * 0.6), fire: 0.7, medium: 'surface' } }); });
  list(w?.wrecks).forEach((k, i) => { if (k.at?.[1] < -5) out.set(`w${k.id ?? i}`, { id: K.wrecks, at: [k.at[0], 0, k.at[2]], dose: { sizeM: 40, medium: 'surface' }, sec: 300 }); });
  for (const s of snap.shots.values()) { const info = book.weapon(s.weapon), from = book.unit(snap.units.get(s.by)?.unit ?? '')?.class, id = info && weaponFx(D, info, 'trail', {}, from); if (id && (id !== 'trail.tracer' || info.class !== 'gun' || s.id % 3 === 0)) out.set(`s${s.id}`, { id, shot: s.id, dose: { calMm: info.calMm, sizeM: info.class === 'missile' || info.class === 'rocket' ? Math.max(0.3, Math.cbrt(info.massKg ?? 100) * 0.08) : undefined, medium: 'air' } }); }
  return out;
}
