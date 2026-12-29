// 測試共用的小工具：開一場、跑幾秒、收事件、像人一樣亂按。
import { makeCore } from '../index.js';
import { parts, setup, RULES, SIT, group } from './fakes.js';
import { next, stream } from '../rng.js';

/** 開一場 @param {any} [x] 開場換哪幾格 @param {any} [p] 零件換哪幾樣 @param {any} [rules] */
export const open = (x = {}, p = {}, rules = RULES) => { const core = makeCore(parts(p)); return Object.assign(core.createBattle(setup(x), rules), { core, rules }); };
/** 跑幾秒，回傳這段時間的事件 @param {any} b @param {number} sec @param {(b: any, step: number) => void} [each] 每一步之前 */
export function run(b, sec, each) { const out = []; for (let i = 0, n = Math.round(sec * 60); i < n; i++) { each?.(b, b.clock.step); if (!b.step(1)) break; if (i % 60 === 59) out.push(...b.drain()); } out.push(...b.drain()); return out; }
/** 跑到結束 @param {any} b @param {number} [max] 最多幾秒 */
export function finish(b, max = 1900, each) { const ev = run(b, max, each); return { ev, r: b.result(), sec: b.clock.step / 60 }; }
export const of = (ev, kind) => ev.filter(e => e.kind === kind);
export const unit = (b, id) => b.snapshot().units.get(id);
export const named = (b, g) => [...b.snapshot().units.values()].filter(u => u.group === g);
/** 像人一樣亂按：同一個種子按得一樣。回傳每一步之前要叫的函式 */
export function hands(seed, sit = SIT) {
  const rng = stream(seed, 'hands'), v = { x: 0, y: 0 };
  return (b, n) => {
    if (n === 0) b.sit(sit); if (n % 20 === 0) { v.x = Math.round((next(rng) - 0.5) * 200); v.y = Math.round((next(rng) - 0.5) * 60); b.act('steer', { as: 'stick', ...v }); }
    if (n % 90 === 0) b.act('target.next'); if (n % 50 === 0) b.act('fire.main', undefined, next(rng) < 0.5); if (n % 400 === 399) b.act('drop.main', 2);
  };
}
/** 熱鬧的一場：兩艘船、一座砲、兩架電腦飛機打玩家這一邊的四架與玩家 */
export const BUSY = () => ({
  groups: [group('bb', 'red', 'hull', [0, 0, 0], { count: 2, speed: 10, order: { to: 'bb', do: 'goto', at: [9000, 0, -9000] } }), group('post', 'red', 'post', [1500, 0, 800]), group('cap', 'red', 'jet', [3000, 900, -4000], { count: 2, speed: 160, order: { to: 'cap', do: 'intercept', target: 'any' } }),
    group('wing', 'blue', 'jet', [-800, 500, 5000], { count: 4, speed: 160, more: { loadout: 'fish' }, order: { to: 'wing', do: 'attack', target: 'bb', releaseM: 2000 } })],
});
