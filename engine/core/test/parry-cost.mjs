// 量防空全開打每步多久：12 艘各 40 座砲逐座開火，16 枚有耐久的飛彈在天上。單獨跑：node engine/core/test/parry-cost.mjs
import { open } from './lab.js';
import { group, BEHAVIORS, WEAPONS, SPECS, ARMS, SLOTS } from './fakes.js';
import { next } from '../rng.js';
/** 每座幾步射一枚：每秒 0.55 枚，普通難度〔經典版的數字〕 */
const EVERY = 109, S = BEHAVIORS.surface, many = Array.from({ length: 40 }, (_, i) => ({ id: 'g' + i, at: [i % 2 ? 6 : -6, 8, i * 4 - 80], errRad: 0.02, rounds: 8 }));
const aa = (on, tag) => ({ ...S, create: d => ({ ...S.create(d), t: d.id, c: 0, all: [] }), think(s, q, list, ...r) { s.all = list.filter(c => c.type === tag).map(c => c.id); return S.think(s, q, list, ...r); }, control(s, p, w) { const c = S.control(s, p, w); s.t++; const fire = []; if (on && s.all.length) for (let i = 0; i < 40; i++) if ((s.t + i * 31) % EVERY === 0) fire.push({ weapon: 'gun', contact: s.all[i % s.all.length], gun: many[i], muzzle: many[i].id }); return { ...c, fire }; } });
// 飛彈繞著艦隊飛，一直在天上
const orbit = { ...WEAPONS.missile, canFire: () => '', spawn(_w, a, _t, _m, rng, s) { const r = next(rng) * 6.28; s.pos = [Math.sin(r) * 1500, 60, Math.cos(r) * 1500]; s.vel = [Math.cos(r) * 290, 0, -Math.sin(r) * 290]; s.dies = 36000; }, step(_w, s) { const k = 290 / 1500 / 60, c = Math.cos(k), d = Math.sin(k), [x, , z] = s.vel; s.vel[0] = x * c + z * d; s.vel[2] = z * c - x * d; for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; } };
/** 情報的替身：只看得到飛著的飛彈 */
const sees = { step(x) { if (x.step % 15) return; const I = x.intel; I.list.length = 0; for (const k in I.who) delete I.who[k]; for (const s of x.shots) if (s.on && s.side !== x.side && s.cls === 'missile') { I.list.push({ id: s.id, type: 'missile', level: 'confirmed', iff: 'enemy', pos: [...s.pos], vel: [...s.vel], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1, step: x.step }); I.who[s.id] = { uid: 0, shot: s.id, eye: true, told: '' }; } } };
function time(on, hp) {
  const weapons = { ...ARMS, gun: { ...ARMS.gun, rpm: 60, maxM: 9000 }, dart: { ...ARMS.dart, reloadSec: 0.01, fuzeSpec: { hp, signature: { eye: 1 } } } }, shooter = { ...BEHAVIORS.static, control: () => ({ move: { turn: 0, climb: 0, throttle: 0 }, aim: [], fire: [{ weapon: 'dart' }] }) };
  const b = open({ player: null, roles: [], goal: null, slots: { ...SLOTS, inflight: { missile: 64, bomb: 24, torpedo: 8 } }, tables: { units: { ...SPECS, hull: { ...SPECS.hull, weapons: [], loadouts: { default: [{ store: 'gun', count: 1e9 }] } } }, weapons, mode: { strike: {} } }, groups: [...Array.from({ length: 12 }, (_, i) => group('a' + i, 'red', 'hull', [(i % 4) * 700 - 1050, 0, Math.floor(i / 4) * 700 - 700], { speed: 8 })), group('p', 'blue', 'post', [9000, 0, 0], { more: { ammo: { dart: 16 } } })] }, { behaviors: { ...BEHAVIORS, surface: aa(on, 'missile'), static: shooter }, weapons: { ...WEAPONS, missile: orbit }, sense: sees, marks: false });
  b.step(300); const l = []; for (let i = 0; i < 1800; i++) { const t = performance.now(); b.step(1); l.push(performance.now() - t); } const ev = b.drain(); l.sort((a, c) => a - c); return { ms: +(l.reduce((a, c) => a + c) / l.length).toFixed(3), p99: +l[Math.floor(l.length * 0.99)].toFixed(3), fire: ev.filter(e => e.kind === 'fire').length };
}
time(true, 1e9); console.log(JSON.stringify({ quiet: time(false, 1e9), aa: time(true, 1e9), plain: time(true, null) }));
