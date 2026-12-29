// 分類名額與每步耗時：開打前算一次，列出哪一類超過幾個。**名額超過只列出、不擋**；只有每步耗時超過硬保護才擋。
import { SLOTS, slotOf, roleUnit } from './roster.js';
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** `have`＝最多同時有幾個、`max`＝名額、`why`＝戰役檔寫的理由，沒寫是空字串 @typedef {{ item: string, have: number, max: number, over: number, why: string }} Over */

/**
 * 這一場每一類最多同時有幾個，超過名額的列出來。算法：開場就在的，加上時間表會叫進來的，全部當成同時在場（最壞的那一刻）。佈景物、背景單位不算。
 * @param {BattleSetup} setup @param {readonly { item: string, why: string }[]} [budget] 戰役檔那一段的 `budget`，只拿來抄理由 @returns {Over[]}
 */
export function overSlots(setup, budget = []) {
  const n = /** @type {Record<string, number>} */ ({ ship: 0, air: 0, vehicle: 0, fixed: 0, squad: 0 }), units = /** @type {any} */ (setup.tables.units ?? {});
  for (const g of setup.groups) if (g.presence === 'full') n[slotOf(units[g.unit].class)] += g.count;
  for (const r of /** @type {any[]} */ (setup.roles)) if (!r.shareWith && (r.ifNotChosen !== 'absent' || r.id === roleUnit(/** @type {any[]} */ (setup.roles), setup.player?.role ?? ''))) n[slotOf(units[r.unit].class)]++;
  return SLOTS.filter(k => n[k] > setup.slots[k]).map(k => ({ item: 'slots.' + k, have: n[k], max: setup.slots[k], over: n[k] - setup.slots[k], why: budget.find(b => b.item === 'slots.' + k)?.why ?? '' }));
}
/** 一行一類，給人看 @param {Over[]} list */
export const sayOver = list => list.map(o => `${o.item} 最多同時 ${o.have} 個，名額 ${o.max}，超過 ${o.over} 個${o.why ? `（理由：${o.why}）` : '（未說明）'}`);
/**
 * 每步耗時過不過得了硬保護。`phone`＝手機比量的那一台慢幾倍（1-9 才量得到，先當 1）
 * @param {number} ms 平均每步幾毫秒 @param {{ stepMs: number }} guard @param {number} [phone] @returns {{ ok: boolean, ms: number, max: number }}
 */
export const stepCost = (ms, guard, phone = 1) => ({ ok: ms * phone <= guard.stepMs, ms: ms * phone, max: guard.stepMs });
/**
 * 開場量到有餘裕，名額放開幾倍（最多 `autoOpenMax`）。用一半的門檻當「有餘裕」，往下取到 0.25 倍，手機量測的小抖動才不會每次不同
 * @param {number} ms @param {import('../public.d.ts').Limits} limits @param {number} [phone] @returns {import('../public.d.ts').SlotCounts}
 */
export function openSlots(ms, limits, phone = 1) {
  const s = limits.slots, room = limits.guard.stepMs / 2 / Math.max(1e-6, ms * phone), f = Math.max(1, Math.min(s.autoOpenMax, Math.floor(room * 4) / 4)), up = (/** @type {number} */ v) => Math.floor(v * f);
  const all = (/** @type {any} */ o) => /** @type {any} */ (Object.fromEntries(Object.entries(o).map(([k, v]) => [k, up(/** @type {number} */ (v))])));
  return { factor: f, ship: up(s.ship), air: up(s.air), vehicle: up(s.vehicle), fixed: up(s.fixed), squad: up(s.squad), attackers: all(s.attackers), inflight: all(s.inflight) };
}
