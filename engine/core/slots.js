// 分類名額與每步耗時：開打前算一次，列出哪一類超過幾個。**名額超過只列出、不擋**；只有每步耗時超過硬保護才擋。
import { SLOTS, slotOf, roleUnit } from './roster.js';
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** `have`＝最多同時有幾個、`max`＝名額、`why`＝戰役檔寫的理由，沒寫是空字串 @typedef {{ item: string, have: number, max: number, over: number, why: string }} Over */

/**
 * 這一場每一類最多同時有幾個，超過名額的列出來。算法：開場就在的，加上時間表會叫進來的，全部當成同時在場（最壞的那一刻）；分批進場的算它自己寫的同場上限。佈景物、背景單位不算。
 * @param {BattleSetup} setup @param {readonly { item: string, why: string }[]} [budget] 戰役檔那一段的 `budget`，只拿來抄理由 @returns {Over[]}
 */
export function overSlots(setup, budget = []) {
  const n = /** @type {Record<string, number>} */ ({ ship: 0, air: 0, vehicle: 0, fixed: 0, squad: 0 }), units = /** @type {any} */ (setup.tables.units ?? {});
  const waves = /** @type {any[]} */ (setup.scale ?? []), batched = new Set(waves.flatMap(w => w.groups));
  for (const g of setup.groups) if (g.presence === 'full' && !batched.has(g.id)) n[slotOf(units[g.unit].class)] += g.count;
  for (const w of waves) { const g = setup.groups.find(x => x.id === w.groups[0]); if (g?.presence === 'full') n[slotOf(units[g.unit].class)] += Math.min(w.liveMax, w.total); }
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
/** 「不限」換成的數字：存檔與重播要過 JSON，不放無限大；真正擋住的是彈池與每步耗時 */
const NO_LIMIT = 999;
/**
 * 戰役檔的 `budget` 放寬名額：只往上加，寫得比現在小的不縮。`tris` `particles` 這些是畫面的，這裡不管；`when` 不是 `always` 的名額也照開（名額開場就定，中途不變）
 * @param {import('../public.d.ts').SlotCounts} slots @param {readonly { item: string, to: number | 'unlimited' }[]} [budget] @returns {import('../public.d.ts').SlotCounts}
 */
export function grant(slots, budget = []) {
  const out = /** @type {any} */ ({ ...slots, attackers: { ...slots.attackers }, inflight: { ...slots.inflight } });
  for (const { item, to } of budget) { const [kind, k] = item.split('.'), at = kind === 'slots' ? out : out[kind]; if (k && at && typeof at[k] === 'number') at[k] = Math.max(at[k], to === 'unlimited' ? NO_LIMIT : to); }
  return out;
}
/**
 * 開場試跑，量一步幾毫秒：先跑一秒暖身，再量一秒；超過 `capMs` 就先停，用已經量到的。拿來量的那一場丟掉，不可以接著打
 * @param {{ step: (n: number) => number }} battle @param {() => number} now 真實毫秒 @param {number} [capMs] @returns {number}
 */
export function trial(battle, now, capMs = 400) {
  const from = now(); battle.step(30); if (now() - from > capMs / 2) return (now() - from) / 30;
  battle.step(30); const t = now(); let n = 0; while (n < 60 && now() - from < capMs) { const k = battle.step(10); if (!k) break; n += k; } return n ? (now() - t) / n : Infinity;
}
