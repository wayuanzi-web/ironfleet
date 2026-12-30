// 水面船的行為：核心叫的那幾支都在這裡，每一支只有幾行，真正的算法分在同一個資料夾的幾個檔。狀態是一包純資料，存檔時不帶兵器表。
import { quat } from '../core/geom.js';
import { openZones, spread, setZone, gapTo } from '../core/damage.js';
import { makeFlood } from './flood/index.js';
import { generic } from './flood/generic.js';
import { sail, steer, engine } from './helm.js';
import { openKeep } from './keep.js';
import { decide } from './course.js';
import { deepWater } from './avoid.js';
import { battery, openGuns, pick, shoot, dice, BLIND } from './guns.js';
import { organs, feel, sight, RUDDER_M } from './works.js';
/** @typedef {import('../core/parts.js').Behavior} Behavior */
/** @typedef {import('./course.js').Known} Known */
/** @typedef {{ sink: any, half: number, guns: import('./guns.js').Mount[], reach: number, organs: ReturnType<typeof organs> }} Body */

/** 擱淺了要倒車幾步才鬆得開、最多倒幾步〔預設值〕 */
const FREE = 20 * 60, ASTERN = 60 * 60;
const NONE = /** @type {any[]} */ ([]);
const PAD = /** @type {any} */ ({});
/** 沒有專屬沉沒檔的，照長寬吃水噸數算一份 @param {any} spec */
function plainSink(spec) {
  const { lo, hi } = spec.size, L = hi[2] - lo[2], B = hi[0] - lo[0], T = spec.draft, D = spec.tons, deck = (spec.zones ?? []).some((/** @type {any} */ z) => z.kind === 'flightdeck');
  const type = deck ? 'carrier' : spec.cargo === 'oil' ? 'tanker' : spec.cargo && spec.cargo !== 'none' ? 'cargo' : L > 170 ? 'capital' : 'destroyer'; return generic({ id: spec.id ?? 'ship', lengthM: L, beamM: B, draftM: T, massT: D, type });
}
/** 一場的水面船共用一份。`flood` 沒給就自己開 @param {{ flood?: ReturnType<typeof makeFlood> }} [o] @returns {Behavior} */
export function makeShip({ flood = makeFlood() } = {}) {
  /** 同一種兵器只算一次不會變的那一份 @type {WeakMap<object, Known & Body>} */ const known = new WeakMap();
  /** @param {any} spec @param {any} tables @returns {Known & Body} */
  function learn(spec, tables) {
    let K = known.get(spec); if (K) return K; const units = tables.units ?? {}, halves = /** @type {Record<string, number>} */ ({}), air = new Set(['air']);
    for (const id in units) { const u = units[id]; if (u.class === 'ship' || u.class === 'sub') halves[id] = ((u.size?.hi[2] ?? 60) - (u.size?.lo[2] ?? -60)) / 2; if (u.class === 'air') air.add(id); }
    let gunM = 0; for (const w of spec.weapons ?? []) gunM = Math.max(gunM, w.range ?? 0);
    const guns = battery(spec, tables); for (const m of guns) for (const k of m.kinds) if (k.sea) gunM = Math.max(gunM, k.far);
    halves.ship = 100; K = { guns, reach: Math.max(0, ...guns.flatMap(m => m.kinds.map(k => k.far))), organs: organs(spec.zones ?? []), move: spec.move[0].params, halfOf: t => halves[t] ?? 0, air: t => air.has(t), gunM: gunM || 8000, dodges: spec.nerve?.dodgeTorpedo === true, draft: spec.draft ?? 5, sink: tables.sinks?.[spec.id] ?? plainSink(spec), half: ((spec.size?.hi[2] ?? 60) - (spec.size?.lo[2] ?? -60)) / 2 };
    known.set(spec, K); return K;
  }
  /** 浮沉的樣子抄到船上 @param {any} s */
  function settle(s) {
    const p = flood.pose(s.flood, PAD); s.heel = p.heel; s.trim = p.trim; s.pos[1] = -p.sink; s.wet = p.floodT; s.wetOut = !p.power; s.power = s.on && p.power && !s.dead;
    if (p.state === 'dying' && s.life !== 'gone') s.life = 'dying'; if (p.state === 'under' || p.state === 'settled' || p.state === 'capsized') { s.life = 'gone'; s.rest = p.state === 'under' ? null : p.state; s.vel.fill(0); s.speed = 0; } else if (p.state === 'aground') s.rest = 'aground';
  }
  return {
    create({ spec, at, hdg, speed, initial, carried, tables, step, id, more }) {
      const K = learn(spec, tables), F = flood.create(K.sink, more?.sink ?? undefined, { initial, from: carried?.flood ?? undefined }), jam = /** @type {Record<string, number>} */ ({ 'jam-left': -1, 'jam-right': 1, 'jam-mid': 0 })[initial.rudder] ?? null;
      const s = { K, spec, id, half: K.half, pos: [...at], vel: [0, 0, 0], hdg, speed, rudder: jam ?? 0, yaw: 0, push: initial.speedFrac ?? 1, push0: initial.speedFrac ?? 1, dead: false, wetOut: false, jammed: false, t: step, guns: openGuns(K.guns, step, id), aimErr: 1, gap: 1, blur: 1, on: initial.power !== 'off', power: initial.power !== 'off', jam, stuck: false, back: 0, pull: 0,
        life: carried?.life ?? 'ok', rest: carried?.rest ?? null, heel: 0, trim: 0, wet: 0, fuel: initial.fuel ?? 1, zones: openZones(spec.zones ?? [], initial, carried, step), flood: F, light: 0,
        keep: openKeep(hdg, step), idle: { hdg, speed }, tail: { x: 0, z: 0, vx: 0, vz: 0, at: -1 }, comb: { hdg, id: 0, until: -1, side: 1 }, dodge: { dh: 0, slow: 1 }, turnOff: /** @type {{ hdg: number, slow: number } | null} */ (null), news: /** @type {any[]} */ ([]) };
      settle(s); return s;
    },
    think(s, q, intel, _world, skill, _rng, step) { s.t = step; feel(s, s.K.organs, () => dice(s.guns)); s.power = s.on && !s.wetOut && !s.dead; s.blur = sight(s, s.K.organs, BLIND); pick(s, s.K, q, intel, skill, step); return decide(s, s.K, q, intel, step); },
    control: (s, p) => ({ move: { throttle: engine(s, p.speed, s.K.move), rudder: p.hard || steer(s, p.hdg, s.K.move) }, aim: NONE, fire: s.life === 'ok' ? shoot(s, s.K, s.t++) : NONE }),
    /** 前面太淺就繞；已經擱淺的倒車一分鐘，出不來就留著打 */
    guard(s, c, world, due) {
      if (s.life === 'dying' || s.life === 'gone') return c; if (due) s.turnOff = s.K.move.beachable ? null : deepWater(s, world, s.K.draft + Math.max(0, -s.pos[1]));
      if (s.back > 0) { s.back -= 1; return { ...c, move: { throttle: -1, rudder: 0 } }; }
      const t = s.turnOff; return t ? { ...c, move: { throttle: t.slow < 0 ? -1 : c.move.throttle * t.slow, rudder: steer(s, t.hdg, s.K.move) } } : c;
    },
    step(s, c, world, _i, subs) {
      const dt = 1 / 60 / subs; if (s.life === 'gone') return; if (s.life === 'dying') { sail(s, { throttle: 0, rudder: s.rudder }, s.K.move, dt); return; }
      const need = s.K.draft - s.pos[1], ahead = s.half * 0.9 * (s.speed < 0 ? -1 : 1); if (world.depth(s.pos[0] + Math.sin(s.hdg) * ahead, s.pos[2] - Math.cos(s.hdg) * ahead) < need) { if (!s.stuck || s.speed !== 0) { if (!s.stuck && s.rest !== 'aground') s.back = ASTERN; s.stuck = true; s.pull = 0; s.rest = 'aground'; s.speed = 0; } }
      // 擱住的：倒得動就倒出來
      if (s.stuck) { const b = -s.half * 0.9; s.pull = s.power && c.move.throttle < 0 ? s.pull + 1 : 0; if (s.pull > FREE * subs && world.depth(s.pos[0] + Math.sin(s.hdg) * b, s.pos[2] - Math.cos(s.hdg) * b) >= need) { s.stuck = false; s.speed = -0.05; s.rest = null; } }
      sail(s, c.move, s.K.move, dt);
    },
    float(s, _steps, world) { if (s.life === 'gone' || !s.flood.S) return; flood.step(s.flood, flood.seabed(s.flood, world, s.pos, s.hdg)); settle(s); },
    hurt(s, d) {
      if (d.kind === 'underwater') { const y = d.local[1]; flood.hole(s.flood, { local: [d.local[0], y, d.local[2]], areaM2: d.holeM2 || undefined, kind: 'underwater' });
        for (const z of s.K.organs.steer) if (z.kind === 'rudder' && gapTo(z, d.local, s.spec.size.hi[0]) < RUDDER_M) setZone(s.spec.zones, s.zones, z.zone, 'destroyed', s.t); return { result: 'burst', killed: false, cause: d.cause, zones: [] }; }
      return spread(s.spec.zones ?? [], s.zones, d, { half: s.spec.size.hi[0] });
    },
    pose(s, b) {
      for (let i = 0; i < 3; i++) { b.pos[i] = s.pos[i]; b.vel[i] = s.vel[i]; } quat(s.hdg, s.trim, s.heel, b.rot); b.hdg = s.hdg; b.speed = Math.abs(s.speed); b.heel = s.heel; b.life = s.life; b.rest = s.rest; b.zones = s.zones; b.fuel = s.fuel; b.power = s.power; b.aux.rudder = s.rudder;
      for (const n of s.news.splice(0)) b.news.push(n);
    },
    set(s, what, v, step) { if (what === 'power') s.on = s.power = v === 'on'; else if (what === 'light') s.light = v.to === 'on' ? 1 : 0; else if (what === 'zone') for (const k in v) setZone(s.spec.zones ?? [], s.zones, k, v[k], step); },
    save: ({ K, spec, flood: F, ...rest }) => ({ ...rest, flood: flood.save(F) }),
    restore(j, { spec, tables }) { const K = learn(spec, tables); return { K, spec, ...j, flood: flood.restore(j.flood, K.sink) }; },
  };
}
