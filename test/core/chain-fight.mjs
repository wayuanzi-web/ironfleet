// 測試用：真的核心連打好幾段。假的行為、武器、平海（engine/core/test/fakes.js），真的判定、帶入、存檔、重播。
// `setupOf` 是 engine/schema/ 的 buildSetup() 做好幾段以前的替身：任務與要一起數的，直接叫核心的 `taskOf`、`watchList`，和它以後的接法一樣。
import { makeCore, makeRoute, carryIn, applyCarry } from '../../engine/core/index.js';
import { parts, setup, group, RULES, SPECS } from '../../engine/core/test/fakes.js';
import { goalOf } from './goal-of.mjs';
import { KINDS } from './route-lab.mjs';
export const swap = n => n, RT = makeRoute({ resolve: (_run, B) => B, goalOf: (run, B) => goalOf(run, B, swap, KINDS), swap, kinds: KINDS });
export const ARM = 'breakthrough', core = makeCore(parts());
/** 三顆星都是「贏」 */ export const STARS = [{ win: true }, { win: true }, { win: true }];
/** 一段：沒寫的照預設。`pilot`＝玩家那一架多寫的 */
export const part = (id, x = {}) => ({ id, groups: [group('bb', 'red', 'hull', [0, 0, 0])], endWhen: { t: 6 }, sets: {}, events: [], ...x, roles: { pilot: { side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [0, 900, 9000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'end' }, ...x.pilot }, ...x.roles } });
/** 一條鏈 @param {any[]} segs @param {any} goal 整條鏈的任務；null＝每一段自己的 */
export const campaign = (segs, goal, x = {}) => ({ id: 'mini', chains: [{ id: 'c', scene: 's', arms: [ARM], steps: segs.map(s => ({ seg: s.id, roles: ['pilot'] })), ...(goal ? { goal: { [ARM]: { stars: STARS, ...goal } } } : {}), ...x.chain }], segments: segs, choices: x.choices ?? [], transits: [] });
export const start = B => ({ schema: 1, campaign: B.id, scene: 's', chain: 'c', arms: ARM, rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [] });
/** 走到下一段的門口，還沒打 */
export function enter(run, B, x = {}) { const n = RT.nextStep(run, B); if (n.kind !== 'seg') throw Error('下一步不是段：' + n.kind); return { ...run, path: [...run.path, { kind: 'seg', step: n.step, seg: n.seg, role: 'pilot', loadout: null, assists: [], seed: 7, slots: null, restarts: 0, result: null, ...x }] }; }
/** 最後一步那一段的開場 */
export function setupOf(run, B) {
  const cur = run.path.at(-1), S = B.segments.find(s => s.id === cur.seg), into = carryIn(run, B, { holds: RT.holdsBefore(run, B) }), R = applyCarry({ id: 'pilot', more: S.roles.pilot.more ?? {} }, into.groups.pilot);
  return setup({ run, groups: S.groups.map(g => applyCarry(g, into.groups[g.id])), sets: S.sets, events: S.events, endWhen: S.endWhen, worldState: null, goal: RT.taskOf(run, B), watch: RT.watchList(run, B), chainState: RT.chainState(run, B), role: { ...S.roles.pilot, more: R.more }, ...S.more });
}
/** 玩家那一架的編號：分隊先排，角色在後 */
export const me = b => [...b.snapshot().units.values()].find(u => u.group === 'pilot')?.id;
export const sit = b => b.sit({ unit: me(b), seat: 'air', preset: 'fighter', assists: [], turnFeel: 'arcade' });
/** 打最後一步那一段。`each(b, 第幾步)`＝每一步以前做什麼；沒寫就只是坐著 */
export function battle(run, B, each = () => {}, max = 400) {
  const b = core.createBattle(setupOf(run, B), RULES), ev = []; sit(b);
  while (!b.result() && b.clock.step < max * 60) { each(b, b.clock.step); if (!b.step(1)) break; ev.push(...b.drain()); }
  const r = b.result(); if (!r) throw Error(`${run.path.at(-1).seg} 收不了場`);
  return { b, ev, r, sec: r.step / 60, run: { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: r }] } };
}
/** 照順序打：一段一支 `each` */
export function campaignRun(B, scripts, run = start(B)) { const fights = []; for (const f of scripts) { const x = battle(enter(run, B), B, f); fights.push(x); run = x.run; } const n = RT.nextStep(run, B); return { run, fights, next: n, end: n.kind === 'end' ? RT.settleChain(run, B) : null }; }
export { group, SPECS };
