// 亂數對局：同型的敵船、長得一樣的中立船、只有雷達光點的飛機、母艦沉、上一段就沉的、後來才進場的、煙，全部混在一起。檢查三件事：
// 一、不偷看：真的世界隨便改（沉、搬走、對調、晚進場），在這一方看到的第一次不一樣以前，做的事要一個字都不差。
// 二、不發呆：開打前就知道的敵隊還有活著的，打人的那一隊不可以停著不動、又沒在打誰超過 `IDLE` 秒。
// 三、有人去：目標一直活著、看得到，最後要有人打到它。
// 短的在 `blind.test.js`；長的：`node engine/sense/test/blind.mjs [幾種] [從第幾號]`
import { fileURLToPath } from 'node:url';
import { open, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { makeSense } from '../index.js';
import { fromSave } from '../../core/save.js';
import { BEHAVIORS } from '../../core/test/fakes.js';

const SEC = 60, FAST = 60, GUN = { ...setup().tables.weapons.gun, maxM: 9000, rpm: 20, damage: { kind: 'blast', power: 0, radiusM: 0 } };
/** 停著沒事最多幾秒：看滿一個地方 10 秒、一輪命令、再加起步 */
export const IDLE = 45;
/** 在幾公尺以內打轉都算停著：船停不下來，會繞圈子 */
const ROUND = 600;
/** 自己的亂數：同一號每次都一樣 @param {number} n */
const dice = n => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const keyOf = at => `${Math.round(at[0])},${Math.round(at[2])}`;

/** 編一場 @param {number} seed */
export function story(seed) {
  const r = dice(seed * 6151 + 11), pick = l => l[Math.floor(r() * l.length)], num = (a, b) => Math.round(a + r() * (b - a)), spots = [], place = (lo, hi) => { for (;;) { const a = r() * Math.PI * 2, d = num(lo, hi), p = [Math.round(Math.sin(a) * d), 0, Math.round(-Math.cos(a) * d)]; if (spots.every(q => Math.hypot(q[0] - p[0], q[2] - p[2]) > 900)) { spots.push(p); return p; } } };
  const ships = [], far = pick([9000, 16000, 26000]), sets = 'abcd'.slice(0, num(1, 4)).split('');
  for (const id of sets) { const n = r() < 0.25 ? 2 : 1, at = place(2500, far), more = r(); ships.push({ id, side: 'blue', type: pick(['one', 'one', 'two', 'fake']), at: Array.from({ length: n }, (_, i) => [at[0] + i * 400, 0, at[2]]), go: r() < 0.25 ? place(3000, 12000) : null, dead: id !== 'a' && more < 0.12, late: id !== 'a' && more > 0.85 ? num(20, 300) : 0 }); }
  for (let i = 0, n = num(0, 2); i < n; i++) ships.push({ id: 'n' + i, side: 'green', type: pick(['one', 'fake', 'two']), at: [place(2500, 14000)], go: null, dead: false, late: 0 });
  const cv = r() < 0.35 ? { at: place(3000, 9000), launch: r() < 0.5 ? num(10, 200) : 0, sink: r() < 0.6 ? num(20, 260) : 0 } : null, drone = r() < 0.4 ? place(5000, 20000) : null;
  const smokes = []; for (const s of ships) if (r() < 0.45) smokes.push({ at: s.at[0], t: num(1, 200), life: num(25, 260) });
  const target = cv && r() < 0.4 ? 'air' : sets.length > 1 && r() < 0.2 ? ['a', 'b'] : 'a', at = [num(-4000, 4000), 0, num(-4000, 4000)], then = pick([undefined, 'next', 'next', 'nearest', 'standing', 'leave']);
  const order = { do: r() < 0.9 ? 'attack' : 'follow', target, ...(then ? { ifTargetGone: then } : {}) }, standing = pick([null, null, null, { do: 'hold', at }, { do: 'patrol', area: { at, r: 800 } }, { do: 'attack', target: sets.at(-1) }, { do: 'attack', target: 'any' }, { do: 'goto', at }]);
  return { seed, kind: pick(['ship', 'ship', 'ship', 'fort']), sensors: r() < 0.5 ? 'eye' : 'both', id: r() < 0.7 ? 'always' : 'by-sensor', ships, cv, drone, smokes, order, standing, sinks: ships.flatMap(s => s.at.map(p => ({ key: keyOf(p), t: r() < 0.45 ? num(5, 400) : 0 }))), sec: 420 };
}
/** 把真的世界改一改，簡報（隊名、開場位置、命令）不變 @param {ReturnType<typeof story>} s @param {number} n */
export function twist(s, n) {
  const r = dice(s.seed * 31 + n * 977 + 5), num = (a, b) => Math.round(a + r() * (b - a)), keys = s.ships.filter(k => !k.dead).flatMap(k => k.at.map(keyOf)), any = () => keys[Math.floor(r() * keys.length)], x = structuredClone(s); x.acts = [];
  for (let i = 0, k = num(1, 3); i < k; i++) {
    const what = r(), t = r() < 0.4 ? 0 : num(1, 300);
    if (what < 0.35) {
      // 兩艘看起來一樣的，一開場就互換：在哪裡、什麼時候沉都換。遠遠看，兩場一個字都不差
      const l = s.ships.filter(q => !q.dead && !q.late && !q.go), pool = l.flatMap(q => q.at.map(p => ({ key: keyOf(p), side: q.side, look: q.type === 'fake' ? 'one' : q.type }))), a = pool[Math.floor(r() * pool.length)], b = pool.filter(q => q !== a && q.look === a?.look && q.side === a.side)[0]; if (!a || !b) continue;
      const [p, q] = [a, b].map(k => x.sinks.find(z => z.key === k.key)); [p.t, q.t] = [q.t, p.t]; x.acts.push({ t: 0, do: 'swap', a: a.key, b: b.key });
    } else if (what < 0.42) x.acts.push({ t, do: 'swap', a: any(), b: any() }); else if (what < 0.55) x.acts.push({ t, do: 'move', a: any(), to: [num(-15000, 15000), 0, num(-15000, 15000)] });
    else if (what < 0.75) { const k2 = any(), it = x.sinks.find(q => q.key === k2); it.t = it.t && r() < 0.5 ? 0 : num(1, 400); } else if (what < 0.85) { const l = x.ships.find(q => q.late); if (l) l.late = num(5, 400); else x.sinks[0].t = 0; }
    else if (x.cv) { if (r() < 0.5) x.cv.launch = x.cv.launch ? 0 : num(5, 200); else x.cv.sink = num(20, 260); } else x.acts.push({ t: 1, do: 'swap', a: any(), b: any() });
  }
  return x;
}
/** 演一場，抄下紅方看到的與做的。`stop(紀錄)` 回 true 就不演了 @param {any} s @param {{ stop?: (log: any[]) => boolean, each?: (b: any, t: number, log: any[]) => string | void }} [o] */
export function play(s, { stop, each } = {}) {
  const log = [], at = new Map(), born = new Set(), put = (what, x) => log.push([what, typeof x === 'string' ? x : JSON.stringify(x)]); let step = 0;
  const mind = B => ({ ...B, create(d) { const q = B.create(d), k = keyOf(d.at); if (d.spec.tag === 'it' && !born.has(k)) { born.add(k); q.key = k; at.set(k, q); } return q; },
    step(q, c, ...r) {
      if (q.key) { for (const a of s.acts ?? []) if (a.a === q.key && Math.max(1, a.t * SEC) === step) { if (a.do === 'move') q.pos = [...a.to]; else { const o = at.get(a.b); if (o && o !== q && q.life === 'ok' && o.life === 'ok') { [q.pos, o.pos] = [o.pos, q.pos]; [q.hdg, o.hdg] = [o.hdg, q.hdg]; [q.speed, o.speed] = [o.speed, q.speed]; } } } const k = s.sinks.find(z => z.key === q.key); if (k?.t && step >= k.t * SEC && q.life === 'ok') q.life = 'dying'; }
      if (q.spec.tag === 'cv' && s.cv.sink && step >= s.cv.sink * SEC && q.life === 'ok') q.life = 'dying'; B.step(q, c, ...r); },
    think(q, o, list, ...r) { const p = B.think(q, o, list, ...r); if (q.spec.tag === 'me') put('do', [step, o, list]); return p; },
    control(q, p, w) { const c = B.control(q, p, w); if (q.spec.tag === 'me') put('do', [step, 'fire', c.fire.map(f => f.contact)]); return c; } });
  const move = (maxSpeed, accel, turnRate) => [{ kind: 'surface', params: { maxSpeed, accel, turnRate } }], see = s.sensors === 'eye' ? [eye()] : [eye(), radar()], it = { ...UNITS.hull, tag: 'it', zones: [], weapons: [], sensors: [], move: move(12, 1, 0.2) }, arms = [{ weapon: 'gun', range: 9000 }];
  const units = { ship: { ...UNITS.hull, tag: 'me', zones: [], weapons: arms, sensors: see, move: move(FAST, 5, 0.5) }, fort: { ...UNITS.post, tag: 'me', zones: [], weapons: arms, sensors: see }, one: it, two: it, fake: { ...it, mistakenFor: 'one' }, cv: { ...UNITS.deck, tag: 'cv', zones: [], sensors: [], carries: [{ what: 'jet', count: 2, intervalSec: 4, exit: 'deck' }] }, jet: { ...UNITS.jet, zones: [], weapons: [], sensors: [] }, drone: { ...UNITS.jet, tag: 'x', zones: [], weapons: [], sensors: [] } };
  // 紅方看到的：情報那一份，加上正看得到的是不是正在沉、認得出來的是哪一隊。感測前後各抄一次
  const real = makeSense(), look = x => { if (x.side !== 'red') return; put('see', x.intel.list.map(({ unit: _, ...c }) => { const w = x.intel.who[c.id], u = w.uid ? x.unit(w.uid) : null, looks = k => [k.unit, x.spec[k.unit].mistakenFor], sure = u && (c.level === 'confirmed' || w.was === true || (c.level === 'suspect' && x.units.every(o => o.group === u.group || !looks(o).includes(c.type)))); return [c, w.eye, w.eye && u ? [u.body.life !== 'ok', u.left, u.entered] : 0, sure ? [u.name, c.level === 'suspect' ? 0 : u.index] : 0]; })); };
  const b = open({ units, weapons: { gun: GUN }, relations: [['blue', 'red', 'enemy']], rules: { friendlyFire: 'warn', friendlyId: s.id }, world: { radiusKm: 60, bounds: {}, anchors: {} },
    events: [...s.smokes.map((k, i) => ({ id: 'e' + i, when: { t: k.t }, do: { area: { id: 's' + i, kind: 'smoke', at: k.at, radiusM: 900, topM: 3000, blocks: ['eye', 'radar'], lifeSec: k.life } } })), ...s.ships.filter(k => k.late).map(k => ({ id: 'l' + k.id, when: { t: k.late }, do: { spawn: k.id } })), ...(s.cv?.launch ? [{ id: 'up', when: { t: s.cv.launch }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }] : [])],
    groups: [group('me', 'red', s.kind, [0, 0, 0], { more: { ammo: { gun: 9999 } }, standing: s.standing && { to: 'me', ...s.standing }, order: { to: 'me', ...s.order } }),
      ...s.ships.map(k => group(k.id, k.side, k.type, k.at[0], { count: k.at.length, at: k.at, enter: k.late ? 'event' : 'start', order: k.go && { to: k.id, do: 'goto', at: k.go }, more: { ammo: {}, ...(k.dead ? { carried: k.at.map(() => ({ life: 'gone' })) } : {}) } })),
      ...(s.cv ? [group('cv', 'blue', 'cv', s.cv.at, quiet), group('air', 'blue', 'jet', s.cv.at, { count: 2, speed: 120, enter: 'event', more: { aboard: 'cv', ammo: {} }, order: { to: 'air', do: 'goto', at: [30000, 900, 0] } })] : []), ...(s.drone ? [group('drone', 'green', 'drone', [s.drone[0], 1500, s.drone[2]], { ...quiet, speed: 100, order: { to: 'drone', do: 'patrol', area: { at: s.drone, r: 5000 }, alt: 1500 } })] : [])] },
  { behaviors: Object.fromEntries(Object.entries(BEHAVIORS).map(([k, B]) => [k, mind(B)])), sense: { step(x) { look(x); real.step(x); look(x); } } });
  for (step = 1; step <= s.sec * SEC; step++) { b.step(1); for (const e of b.drain()) if ((e.kind === 'order-state' || e.kind === 'alert' || e.kind === 'leave') && e.who === 1) put('do', [step, e.kind, e.data]); if (stop?.(log)) break; const bad = each?.(b, step, log); if (bad) return { b, log, bad }; }
  return { b, log, bad: '' };
}
/** 和原來那一場第一個不同的地方：是「看到的」就沒事（後面本來就該不一樣），是「做的」就是偷看 @param {any[]} base @param {any} x */
export function peek(base, x) { let k = 0, bad = ''; play(x, { stop(log) { for (; k < log.length; k++) { const a = log[k], b = base[k]; if (a[1] === b?.[1]) continue; bad = a[0] === 'see' && b?.[0] === 'see' ? '' : `第 ${k} 筆：${(b ?? ['沒有']).join(' ').slice(0, 300)}　／　${a.join(' ').slice(0, 300)}`; return true; } return false; } }); return bad; }


/** 有沒有在打誰、在走。`fired`＝有沒有打過它一定會去打的那一個 @param {ReturnType<typeof story>} s */
export function busy(s) {
  const fight = s.order.do === 'attack', open = s.ships.filter(k => k.side === 'blue' && !k.dead && !k.late).map(k => k.id), still = s.kind === 'fort'; let since = 0, from = [0, 0, 0], left = false;
  return play({ ...s, sec: 700 }, { each(b, n, log) {
    if (n % 30 || !fight || s.standing || still || left) return; const snap = b.snapshot(), me = snap.units.get(1); if (!me) { left = true; return; }
    // 還在找、還可以打的：開打前就知道在場上的同類。命令已經做完的不算
    const doing = log.findLast(l => l[0] === 'do' && l[1].includes('"goal"')), goal = JSON.parse(doing[1])[1].goal; if (goal.kind !== 'attack' || goal.away) { since = n; from = [...me.pos]; return; }
    const moved = Math.hypot(me.pos[0] - from[0], me.pos[2] - from[2]) > ROUND; if (goal.contact || moved) { since = n; from = [...me.pos]; return; }
    if (n - since <= IDLE * SEC) return;
    // 停著：還有沒有別的可以去。同一類、開打前就知道在場上、它不知道已經沒了的才算；只剩目標那一隊，留在最後看到的地方是對的
    const v = b.save(), S = fromSave(v, v).S, t = (S.squads[0].order ?? s.order).target, rest = S.squads.filter(q => open.includes(q.id) && ![t].flat().includes(q.id) && (t === 'any' || t !== 'air') && q.members.some(i => { const u = S.units[i - 1]; return !['gone', 'landed'].includes(u.known.red?.at); }));
    if (!rest.length) { since = n; from = [...me.pos]; return; }
    if (n - since > IDLE * SEC) return `第 ${n / SEC} 秒：停著 ${(n - since) / SEC} 秒沒事做，外面還有 ${rest.map(q => q.id).join()}　${JSON.stringify(goal)}`;
  } }).bad;
}
/** 目標活著、不動、沒有煙擋著：打人的那一隊最後要打到它。別的船都不會沉，所以不可以被絆住 @param {ReturnType<typeof story>} s */
export function reach(s) {
  if (s.kind === 'fort' || s.order.do !== 'attack' || s.order.target !== 'a') return ''; const x = { ...s, sinks: [], smokes: s.smokes.filter(k => k.life < 200), cv: s.cv && { ...s.cv, sink: 0, launch: 0 }, sec: 1500, ships: s.ships.map(k => ({ ...k, go: null })) }; let hit = 0;
  play(x, { each(b, n) { if (n % 60) return; for (const c of b.intel('red')) if (c.unit && c.level !== 'unknown' && b.snapshot().units.get(c.unit)?.group === 'a') { const me = b.snapshot().units.get(1); if (Math.hypot(me.pos[0] - c.pos[0], me.pos[2] - c.pos[2]) < 7300) hit++; } return hit > 3 ? '夠了' : undefined; } }); return hit > 3 ? '' : '目標一直活著，1,500 秒沒有人走到看得出它是什麼的地方';
}
/** 一號的三種檢查，沒有不對就是空的 @param {number} seed @param {number} [ways] 真的世界改幾種 */
export function wrong(seed, ways = 3) {
  const s = story(seed), base = play(s).log, out = [];
  for (let i = 0; i < ways; i++) { const l = peek(base, twist(s, i)); if (l) out.push(`偷看（第 ${i} 種改法）${l}`); }
  const b = busy(s); if (b) out.push('發呆：' + b); const c = reach(s); if (c) out.push('沒人去：' + c); return out;
}
/** @param {number} from @param {number} count @param {number} [ways] */
export function many(from, count, ways) { const bad = []; for (let i = from; i < from + count; i++) { let l; try { l = wrong(i, ways); } catch (e) { l = [String(/** @type {Error} */ (e).stack).split('\n').slice(0, 4).join(' ')]; } for (const why of l) bad.push({ seed: i, why }); } return bad; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = 300, from = 0] = process.argv.slice(2).map(Number), bad = many(from, n); console.log(`不偷看、不發呆、有人去：${n} 種（第 ${from} 號起），不對的 ${bad.length} 件`);
  for (const b of bad.slice(0, 12)) console.log(`第 ${b.seed} 號：${b.why}`); process.exitCode = bad.length ? 1 : 0;
}
