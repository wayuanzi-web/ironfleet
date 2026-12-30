// 跟丟與接回的亂數測試：固定砲座、走不過去的車、煙來煙散、好幾隊依序打、預設命令，混在一起演。
// 短的在 `lost.test.js`；長的：`node engine/sense/test/lost.mjs [幾種] [從第幾號]`
import { fileURLToPath } from 'node:url';
import { open, eye, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS } from '../../core/test/fakes.js';

const GUN = { ...setup().tables.weapons.gun, maxM: 9000, rpm: 20, damage: { kind: 'blast', power: 0, radiusM: 0 } }, SEC = 60, FAST = 40;
/** 自己的亂數：同一號每次都一樣 @param {number} n */
const dice = n => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** 編一場 @param {number} seed */
export function story(seed) {
  const r = dice(seed * 7919 + 3), pick = l => l[Math.floor(r() * l.length)], num = (a, b) => Math.round(a + r() * (b - a)), kind = pick(['ship', 'ship', 'fort', 'stuck']), foes = [];
  for (let i = 0, n = num(1, 3); i < n; i++) { const a = r() * Math.PI * 2, d = num(1200, 5000); foes.push({ id: 'abc'[i], at: [Math.sin(a) * d, 0, -Math.cos(a) * d], count: r() < 0.3 ? 2 : 1, sink: r() < 0.5 ? num(5, 200) : 0 }); }
  const smokes = []; for (const f of foes) if (r() < 0.75) smokes.push({ at: f.at, t: num(3, 150), life: r() < 0.7 ? num(25, 160) : 0 });
  const at = [num(-2500, 2500), 0, num(-2500, 2500)];
  return { seed, kind, foes, smokes, doing: r() < 0.85 ? 'attack' : 'follow', then: pick([undefined, 'next', 'nearest', 'standing', 'leave']), standing: pick([null, null, { do: 'hold', at }, { do: 'patrol', area: { at, r: 800 } }, { do: 'withdraw' }]), sec: 420 };
}
/** 演一場。`hide`＝在煙裡沒了（看不到的時候才沉），用來比電腦知不知道 */
export function play(s, { hide = false, sec = s.sec } = {}) {
  const log = [], drown = B => ({ ...B, create: d => ({ ...B.create(d), n: 0 }), step(q, c, ...r) { B.step(q, c, ...r); q.n++; if (q.n === (q.spec.sink ?? 0) * SEC) q.life = 'dying'; if (q.spec.wall && Math.hypot(q.pos[0], q.pos[2]) > 700) { q.pos[0] = q.last[0]; q.pos[2] = q.last[1]; q.speed = 0; } q.last = [q.pos[0], q.pos[2]]; },
    think(q, o, list, ...r) { if (o.id === 'me') log.push([JSON.stringify(o.goal), o.goal.contact, o.goal.kind, list.map(c => c.id).join()]); return B.think(q, o, list, ...r); } });
  const hull = { ...UNITS.hull, zones: [], weapons: [{ weapon: 'gun', range: 9000 }], sensors: [eye()], move: [{ ...UNITS.hull.move[0], params: { ...UNITS.hull.move[0].params, maxSpeed: FAST, accel: 5, turnRate: 0.5 } }] }, blank = { ...UNITS.hull, zones: [], weapons: [], sensors: [], move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] };
  const units = { ship: hull, stuck: { ...hull, wall: true }, fort: { ...UNITS.post, zones: [], weapons: [{ weapon: 'gun', range: 9000 }], sensors: [eye()] } }; for (const f of s.foes) { const puff = s.smokes.find(k => k.at === f.at); units['u' + f.id] = { ...blank, sink: hide ? (puff ? puff.t + 2 : 0) : f.sink }; }
  const b = open({ units, weapons: { gun: GUN }, world: { radiusKm: 30, bounds: {}, anchors: {} }, events: s.smokes.map((k, i) => ({ id: 'e' + i, when: { t: k.t }, do: { area: { id: 's' + i, kind: 'smoke', at: k.at, radiusM: 700, topM: 3000, blocks: ['eye', 'radar'], ...(k.life ? { lifeSec: k.life } : {}) } } })),
    groups: [group('me', 'red', s.kind, [0, 0, 0], { more: { ammo: { gun: 9999 } }, standing: s.standing && { to: 'me', ...s.standing }, order: { to: 'me', do: s.doing, target: 'a', ...(s.then ? { ifTargetGone: s.then } : {}) } }), ...s.foes.map(f => group(f.id, 'blue', 'u' + f.id, f.at, { ...quiet, count: f.count, at: Array.from({ length: f.count }, (_, i) => [f.at[0] + i * 200, 0, f.at[2]]) }))] }, { behaviors: { ...BEHAVIORS, surface: drown(BEHAVIORS.surface), static: drown(BEHAVIORS.static) } });
  return { b, log, sec };
}
const named = (b, id) => [...b.snapshot().units.values()].filter(u => u.group === id), dead = u => u.life === 'dying' || u.life === 'gone';

/** 一場裡哪裡不對，沒有就是空字串 @param {ReturnType<typeof story>} s */
export function wrong(s) {
  const { b, log } = play(s), uids = named(b, 'a').map(u => u.id), rest = new Set(); let told = false, clear = 0, idle = 0, met = false;
  const far = Math.max(...s.foes.map(f => Math.hypot(f.at[0], f.at[2]))) + 2600, longest = far / FAST * 2 + 60 + 25;
  for (let t = 0; t < s.sec * 2; t++) {
    b.step(30); const ev = b.drain(), list = b.intel('red'), goal = log.at(-1), now = goal && list.find(c => c.id === goal[1]), sure = list.filter(c => c.unit && c.iff === 'enemy' && c.level === 'confirmed' && c.ageSec === 0);
    for (const e of ev) if (e.kind === 'order-state' && e.who === 1 && e.data.why === 'target-gone') { told = true; if (!uids.every(i => { const u = b.snapshot().units.get(i); return !u || dead(u); }) && !rest.size) return `第 ${t / 2} 秒說目標沒了，它還活著`; }
    if (ev.some(e => e.kind === 'leave' && e.who === 1) && !told) return `第 ${t / 2} 秒離場了，沒有人看到目標沒了`;
    const seen = sure.filter(c => uids.includes(c.unit) && !dead(b.snapshot().units.get(c.unit))); if (seen.length) met = true;
    const switched = told || uids.every(i => dead(b.snapshot().units.get(i) ?? { life: 'gone' }));
    // 目標又看得清楚了：三秒內要接回來
    clear = !switched && seen.length ? clear + 0.5 : 0; if (clear > 3) { if (goal[2] !== s.doing) return `第 ${t / 2} 秒目標看得清楚，還在做 ${goal[2]}`; if (s.doing === 'attack' && !uids.includes(now?.unit)) return `第 ${t / 2} 秒目標看得清楚，打的是 ${now?.unit ?? '沒有'}`; }
    // 有看得清楚的敵人、沒有預設命令、命令還在的，不可以一直沒事做
    idle = s.doing === 'attack' && !told && (!s.standing || s.standing.do === 'withdraw') && sure.some(c => !dead(b.snapshot().units.get(c.unit))) && !now ? idle + 0.5 : 0; if (idle > longest) return `第 ${t / 2} 秒：旁邊有敵人，閒了 ${idle} 秒`;
    if (idle > 5 && met && s.kind === 'fort') return `第 ${t / 2} 秒：固定的砲位旁邊有敵人，閒了 ${idle} 秒`;
  }
  // 煙不散、在煙裡沒了：電腦收到的命令和沒有沒的時候一個字都不差
  const x = { ...s, foes: s.foes.map(f => ({ ...f, sink: 0 })), smokes: s.smokes.map(k => ({ ...k, life: 0 })) }; if (!x.smokes.length) return '';
  const [p, q] = [false, true].map(hide => { const g = play(x, { hide, sec: 240 }); g.b.step(240 * SEC); return g.log.map(l => l[0]); }), k = p.findIndex((l, i) => l !== q[i]); return k < 0 && p.length === q.length ? '' : `煙裡沒了，電腦第 ${k} 次想的時候就知道了：${p[k]}　${q[k]}`;
}
/** @param {number} from @param {number} count */
export function many(from, count) { const bad = []; for (let i = from; i < from + count; i++) { let why; try { why = wrong(story(i)); } catch (e) { why = String(/** @type {Error} */ (e).stack).split('\n').slice(0, 3).join(' '); } if (why) bad.push({ seed: i, why }); } return bad; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = 1000, from = 0] = process.argv.slice(2).map(Number), bad = many(from, n); console.log(`跟丟與接回：${n} 種（第 ${from} 號起），不對的 ${bad.length} 種`);
  for (const b of bad.slice(0, 12)) console.log(`第 ${b.seed} 號：${b.why}`); process.exitCode = bad.length ? 1 : 0;
}
