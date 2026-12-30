// 挑效果：一件事 → 演哪一個編號、哪一種樣子。沒寫 fx 的照 defaults.json。純函式，不碰畫面。
/** @typedef {import('./types.js').Spec} Spec */
/** @typedef {import('./types.js').Dose} Dose */
/** @typedef {import('./types.js').When} When */
/** @typedef {import('./types.js').Look} Look */
/** @typedef {{ class?: string, calMm?: number, chargeKg?: number, massKg?: number, fx?: Readonly<Record<string, string>> }} WeaponInfo */
/** @typedef {{ class?: string, fx?: Readonly<Record<string, string>> }} UnitInfo */
/** @typedef {{ zone?: string, kind?: string, fx?: any, at?: readonly number[] }} ZoneInfo */
/** @typedef {any} Defaults */

const WET = ['surface', 'under'];
export const familyOf = (/** @type {string} */ id) => id.slice(0, id.indexOf('.'));
/** 一條「在哪裡、打到什麼」的條件合不合 @param {any} w @param {any} q */
export const fits = (w, q) => !w || Object.keys(w).every(k => k === 'id' || k === 'parts' || w[k].includes(q[k]));
/** 字串直接用；一張表就由上往下第一個符合的 @param {any} list @param {Dose} q @returns {string | undefined} */
const first = (list, q) => typeof list === 'string' ? list : list?.find((/** @type {any} */ r) => fits(r, q))?.id;

/** 這種武器在預設表的哪一列 @param {Defaults} D @param {WeaponInfo} w @param {string} [from] 從哪一種單位打出來 */
export function weaponRow(D, w, from = '') {
  const mm = w.calMm ?? 0;
  return D.weapons.find((/** @type {any} */ r) => r.class.includes(w.class) && (r.charge === undefined || r.charge === (w.chargeKg ?? 0) > 0) && (r.toMm === undefined || mm <= r.toMm) && (r.overMm === undefined || mm > r.overMm) && (!r.from || r.from.includes(from)));
}
/** 武器的哪一格：launch、trail、burst、dud @param {Defaults} D @param {WeaponInfo} w @param {'launch' | 'trail' | 'burst' | 'dud'} slot @param {Dose} q @param {string} [from] */
export const weaponFx = (D, w, slot, q, from) => w.fx?.[slot] ?? first(weaponRow(D, w, from)?.[slot], q);

/** 命中、落空、爆炸：先看結果，再看自己寫的，最後查預設 @param {Defaults} D @param {any} impact @param {WeaponInfo | null} weapon @param {string} [from] @returns {string | undefined} */
export function impactFx(D, impact, weapon, from) {
  const w = weapon ?? { class: impact.weapon, chargeKg: impact.chargeKg };
  if (impact.result === 'dud') return weaponFx(D, w, 'dud', impact, from);
  // 機槍彈本來就不會爆：打進海裡、土裡照介質演，不當成跳彈
  if (D.results[impact.result] && !WET.includes(impact.medium) && impact.medium !== 'ground') return D.results[impact.result];
  if (impact.fx) return impact.fx;
  return weaponFx(D, w, 'burst', impact, from);
}
/** 一區變成壓制、摧毀、被引爆時演哪幾個 @param {Defaults} D @param {UnitInfo | null} unit @param {ZoneInfo | null} zone @param {'suppressed' | 'destroyed' | 'chain'} slot @returns {{ id: string, at?: any, chargeKg?: number, delaySec?: any, sec?: number | null }[]} */
export function zoneFx(D, unit, zone, slot) {
  const own = zone?.fx?.[slot]; if (own) return own;
  const by = D.zonesBy[unit?.class ?? ''], kind = zone?.kind ?? '', row = by ? by[kind] ?? by[''] : D.zones[kind] ?? D.zones[''];
  return (row[slot] ?? []).map((/** @type {string} */ id) => ({ id }));
}
/** 單位的哪一格：engine、wake、crash、breakup、fire、hurt、cookoff @param {Defaults} D @param {UnitInfo | null} unit @param {string} slot @returns {string | undefined} */
export const unitFx = (D, unit, slot) => unit?.fx?.[slot] ?? D.units[unit?.class ?? '']?.[slot];

/** 改過名的照舊找得到；真的沒有就用同一族的，再沒有就用內建那一個 @param {Readonly<Record<string, Spec>>} table @param {string} id @param {string} builtin @returns {{ spec: Spec | null, id: string, why: string }} */
export function find(table, id, builtin) {
  if (Object.hasOwn(table, id)) return { spec: table[id], id, why: '' };
  for (const s of Object.values(table)) { const to = s.moved?.[id]; if (to && Object.hasOwn(table, to)) return { spec: table[to], id: to, why: '' }; }
  const f = familyOf(id), k = Object.keys(table).find(x => familyOf(x) === f) ?? (Object.hasOwn(table, builtin) ? builtin : '');
  return { spec: k ? table[k] : null, id: k, why: `沒有這個效果：${id}` };
}
/** 哪一種樣子：第一個條件全符合的；都不符合用最外層。那個樣子沒有火的，自己寫 `lightSec: 0` @param {Spec} spec @param {Dose} q */
export function look(spec, q) {
  for (const [name, l] of Object.entries(spec.looks ?? {})) if (fits(l.when, q)) return { name, parts: l.parts === 'default' ? spec.parts ?? [] : l.parts, then: l.then ?? spec.then ?? [], lightSec: l.lightSec ?? spec.lightSec ?? 0 };
  return { name: '', parts: spec.parts ?? [], then: spec.then ?? [], lightSec: spec.lightSec ?? 0 };
}
