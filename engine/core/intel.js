// 一方的共同情報怎麼讀：最近的敵人、命令說的是哪一筆、交給電腦與武器的樣子。電腦那一側要知道別人在哪、是誰，全部走這裡，拿到的東西裡沒有真的單位。
import { flat } from './geom.js';
/** 情報的位置最多照速度往前推幾步：雷達幾秒才更新一次，推一下才瞄得準；跟丟的不會一直推下去 */
const LEAD = 120;
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Squad} Squad */
/**
 * 武器看得到的目標，內容一律來自情報。`id`＝情報編號，不是單位編號；`cls`＝以為是哪一類（`ship` `air` `missile`…，看不出來是空字串）；`errM`＝最多差幾公尺；`bearingOnly`＝只知道方位，距離是猜的。
 * `size`＝看得出型號才有：那個型號的外框（自己的座標：右、上、後，船頭是負的），看錯了就是看錯的那一種；`hdg`＝照情報的速度推的航向，幾乎不動、看不出來是 null。
 * `from`＝位置怎麼來的：`sight` 正看得到（玩家親手瞄）、`intel` 情報、`seeker` 自己的導引頭、`guess` 都沒有，照最後的往前推
 * @typedef {{ id: number, type: string, cls: string, errM: number, bearingOnly: boolean, size: { lo: number[], hi: number[] } | null, hdg: number | null, from: 'sight' | 'intel' | 'seeker' | 'guess', body: { pos: number[], vel: number[] } }} Mark
 */

/** 照速度推航向；每秒不到半公尺的看不出來 @param {ArrayLike<number>} v */
export const headOf = v => Math.hypot(v[0], v[2]) < 0.5 ? null : Math.atan2(v[0], -v[2]);

/** @param {{ S: { step: number, intel: Record<string, any>, squads: Squad[] }, R: import('./roster.js').Roster, spec: Record<string, any>, always: boolean }} x `always`＝自己這一方不用看就知道 */
export function openIntel({ S, R, spec, always }) {
  const lists = /** @type {{ step: number, list: any[] }[]} */ ([]);
  /** 情報的這一筆真的是哪一個單位；彈是 null。只有核心能問 @param {Squad} q @param {any} c @returns {Unit | null} */
  const unitOf = (q, c) => { const w = S.intel[q.side].who[c.id]; return w?.uid ? R.by(w.uid) : null; };
  /** 這一隊以為它是哪一邊：自己這一隊的一直認得；感測沒有填的（不分辨的替身）照真的 @param {Squad} q @param {any} c */
  function iff(q, c) {
    const u = unitOf(q, c); if (u && u.group === q.index) return 'friend'; if (c.iff) return c.iff; if (!u) return 'unknown';
    const r = R.relation(q.side, u.side); return r === 'ally' ? 'friend' : r;
  }
  /** 可以當目標的：以為是敵人，或不知道是誰；彈不算 @param {Squad} q @param {any} c */
  const foe = (q, c) => { const i = iff(q, c); return (i === 'enemy' || i === 'unknown') && !!unitOf(q, c); };
  /** 正看得到：只算肉眼，畫面上真的有它的模型。雷達、聲納的光點不算 @param {string} side @param {any} c */
  const eyed = (side, c) => S.intel[side].who[c.id]?.eye === true;
  /** 正看著它，而且看得出來已經沒救、沒人了。沒看到、只有光點的不會知道 @param {Squad} q @param {any} c */
  const spent = (q, c) => { const u = /** @type {Unit} */ (unitOf(q, c)); return eyed(q.side, c) && (!R.able(u) || u.cleared); };
  /** 認得出是敵人：射得出去的 @param {Squad} q @param {any} c */
  const plain = (q, c) => c.level !== 'unknown' && iff(q, c) === 'enemy';
  /** 去看過、看不出名堂的，命令裡不再理它 @param {Squad} q @param {any} c */
  const dull = (q, c) => q.no.some(n => n.id === c.id);
  /** 最近的敵人 @param {Squad} q @param {ArrayLike<number>} from @param {boolean} [clear] 只要認得出是敵人的 @returns {any} */
  function nearest(q, from, clear) { let b = null, d = Infinity; for (const c of S.intel[q.side]?.list ?? []) { if (!foe(q, c) || spent(q, c) || (clear ? !plain(q, c) : dull(q, c))) continue; const m = flat(from, c.pos); if (m < d) { d = m; b = c; } } return b; }
  /** 這個單位看起來是不是那一種 @param {number} i @param {string} type */
  const named = (i, type) => { const n = R.by(i).unit; return n === type || spec[n].mistakenFor === type; };
  /** 這一筆像不像那幾個單位：0 認清楚就是、1 種類對得上、2 只知道類別或什麼都不知道、−1 不是。兩筆看起來一樣的，答案一定一樣 @param {Squad} q @param {any} c @param {readonly number[]} ids */
  function like(q, c, ids) {
    const u = unitOf(q, c), was = S.intel[q.side].who[c.id].was; if (!u || u.group === q.index) return -1; if (exact(c, q.side)) return ids.includes(u.id) ? 0 : -1;
    // 認出過、忘到只剩光點的，還記得它不是別的
    if (c.level === 'unknown') return was ? ids.some(i => named(i, was)) ? 2 : -1 : !c.type || ids.some(i => R.by(i).cls === c.type) ? 2 : -1; return ids.some(i => named(i, c.type)) ? 1 : -1;
  }
  /** 認清楚了，說得出是哪一個 @param {any} c @param {string} side */
  const exact = (c, side) => !c.iff || c.level === 'confirmed' || S.intel[side].who[c.id].was === true;
  const alone = /** @type {Map<string, boolean>} */ (new Map());
  /** 種類看得出來，而這一場看起來像那一種的只有它那一隊：不必靠近也知道是那一隊的。照開打前的名單，一場裡不會變 @param {any} c @param {Unit} u */
  function only(c, u) { if (c.level === 'unknown') return false; const k = c.type + '|' + u.group; let v = alone.get(k); if (v === undefined) alone.set(k, v = named(u.id, c.type) && R.units.every(o => o.group === u.group || !named(o.id, c.type))); return v; }
  /** 這一筆是不是那幾個：0 說得準、1 種類對得上、2 只是一個光點、−1 不是 @param {Squad} q @param {any} c @param {readonly number[]} ids */
  function grade(q, c, ids) { const k = like(q, c, ids); return k === 1 && ids.some(i => only(c, R.by(i))) ? 0 : k; }
  /** 命令說的那幾個單位，在情報裡最像的是哪一筆；一樣像的挑近的 @param {Squad} q @param {readonly number[]} ids @param {ArrayLike<number>} from @returns {any} */
  function find(q, ids, from) {
    let b = null, best = 9, d = Infinity; for (const c of S.intel[q.side]?.list ?? []) { const k = like(q, c, ids); if (k < 0 || k > best || spent(q, c) || dull(q, c)) continue; const m = flat(from, c.pos); if (k < best || m < d) { best = k; d = m; b = c; } } return b;
  }
  /** 交給這一隊的清單。`by-sensor` 時自己這一隊的另外放：位置準、一定認得，編號是單位編號的負數 @param {Squad} q @returns {any[]} */
  function list(q) {
    const l = S.intel[q.side]?.list ?? []; if (always) return l; const k = lists[q.index] ??= { step: -1, list: [] }; if (k.step === S.step) return k.list; k.step = S.step; k.list = l.filter((/** @type {any} */ c) => unitOf(q, c)?.group !== q.index);
    for (const i of q.members) { const u = R.by(i); if (R.here(u)) k.list.push({ id: -i, type: u.unit, level: 'confirmed', iff: 'friend', pos: [...u.body.pos], vel: [...u.body.vel], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1, step: S.step }); }
    return k.list;
  }
  /** 這個單位在這一方的情報裡是哪一筆 @param {string} side @param {number} uid */
  const about = (side, uid) => { const I = S.intel[side]; if (I) for (const c of I.list) if (I.who[c.id]?.uid === uid) return c; return null; };
  /** 情報的這一個編號還在不在 @param {string} side @param {number} id */
  const byId = (side, id) => { const I = S.intel[side]; if (I) for (const c of I.list) if (c.id === id) return c; return null; };
  /** 這一筆現在大概在哪，只用情報寫的位置與速度；只有方位的距離是猜的，不推 @param {any} c @param {number[]} out */
  const ahead = (c, out) => { const t = c.bearingOnly ? 0 : Math.min(LEAD, Math.max(0, S.step - (c.step ?? S.step))) / 60; for (let i = 0; i < 3; i++) out[i] = c.pos[i] + c.vel[i] * t; return out; };
  /** 交給武器的樣子：位置從情報寫的那一步推到現在。情報本身不改 @param {any} c @returns {Mark} */
  const markOf = c => ({ id: c.id, type: c.type ?? '', cls: spec[c.type]?.class ?? c.type ?? '', errM: c.errM ?? 0, bearingOnly: !!c.bearingOnly, size: sizeOf(c), hdg: headOf(c.vel), from: 'intel', body: { pos: ahead(c, [0, 0, 0]), vel: [...c.vel] } });
  /** 看得出型號才知道多大 @param {any} c */
  const sizeOf = c => { const z = c.level === 'unknown' ? null : spec[c.type]?.size; return z ? { lo: [...z.lo], hi: [...z.hi] } : null; };
  return { iff, foe, eyed, spent, plain, nearest, find, list, about, byId, markOf, like, exact, only, grade };
}
/** @typedef {ReturnType<typeof openIntel>} IntelView */
