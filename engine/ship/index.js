// 水面船的行為：核心叫的那幾支都在這裡，每一支只有幾行，真正的算法分在同一個資料夾的幾個檔。狀態是一包純資料，存檔時不帶兵器表。
import { byHand, lamp, ACTIONS } from './wheel.js';
import { quat } from '../core/geom.js';
import { openZones, setZone } from '../core/damage.js';
import { makeFlood } from './flood/index.js';
import { generic } from './flood/generic.js';
import { KNOBS } from './flood/phys.js';
import { sail, steer, engine } from './helm.js';
import { openKeep } from './keep.js';
import { decide } from './course.js';
import { deepWater } from './avoid.js';
import { battery, openGuns, pick, shoot, dice, BLIND } from './guns.js';
import { organs, feel, sight } from './works.js';
import { take } from './wounds.js';
import { weak, burn, BEAT } from './blaze.js';
import { ruleOf } from './verdict.js';
import { rooms, relay, dip, begin, worry, again, look, hurry, now, out, AHEAD } from './doom.js';
/** @typedef {import('../core/parts.js').Behavior} Behavior */
/** @typedef {import('./course.js').Known} Known */
/** @typedef {{ sink: any, half: number, guns: import('./guns.js').Mount[], reach: number, organs: ReturnType<typeof organs>, weak: ReturnType<typeof weak>, rooms: ReturnType<typeof rooms>, rule: any, deckY: number, torpM2: number, arms: Record<string, any> }} Body */

/** 擱淺了要倒車幾步才鬆得開、最多倒幾步〔預設值〕 */
const FREE = 20 * 60, ASTERN = 60 * 60;
/** 浮沉每幾次算一次火、記一次傷口（每秒 20 次） */
const FIRES = Math.round(BEAT * 20), SCARS = 20;
const NONE = /** @type {any[]} */ ([]);
const PAD = /** @type {any} */ ({});
/** 沒有專屬沉沒檔的，照長寬吃水噸數算一份 @param {any} spec */
function plainSink(spec) {
  const { lo, hi } = spec.size, L = hi[2] - lo[2], B = hi[0] - lo[0], T = spec.draft, D = spec.tons, deck = (spec.zones ?? []).some((/** @type {any} */ z) => z.kind === 'flightdeck');
  const type = deck ? 'carrier' : spec.cargo === 'oil' ? 'tanker' : spec.cargo && spec.cargo !== 'none' ? 'cargo' : L > 170 ? 'capital' : 'destroyer'; return generic({ id: spec.id ?? 'ship', lengthM: L, beamM: B, draftM: T, massT: D, type });
}
/** 水面船的行為。`flood` 沒給就自己開；`ahead`＝每一核心步往後預跑幾小步 @param {{ flood?: ReturnType<typeof makeFlood>, ahead?: number }} [o] @returns {Behavior} */
export function makeShip({ flood = makeFlood(), ahead: AHEAD_STEPS = AHEAD } = {}) {
  /** 同一種兵器只算一次不會變的那一份 @type {WeakMap<object, Known & Body>} */ const known = new WeakMap();
  /** @param {any} spec @param {any} tables @returns {Known & Body} */
  function learn(spec, tables) {
    let K = known.get(spec); if (K) return K; const units = tables.units ?? {}, key = Object.keys(units).find(id => units[id] === spec) ?? spec.id /* 表上的代號帶包名，兵器表自己的不帶 */, halves = /** @type {Record<string, number>} */ ({}), air = new Set(['air']);
    for (const id in units) { const u = units[id]; if (u.class === 'ship' || u.class === 'sub') halves[id] = ((u.size?.hi[2] ?? 60) - (u.size?.lo[2] ?? -60)) / 2; if (u.class === 'air') air.add(id); }
    let gunM = 0; for (const w of spec.weapons ?? []) gunM = Math.max(gunM, w.range ?? 0);
    const guns = battery(spec, tables, tables.hulls?.[key]); for (const m of guns) for (const k of m.kinds) if (k.sea) gunM = Math.max(gunM, k.far);
    const sink = tables.sinks?.[key] ?? plainSink(spec), zones = spec.zones ?? [];
    halves.ship = 100; K = { weak: weak(zones), rooms: rooms(sink, zones), rule: ruleOf(tables.sinkKinds, sink.classify), deckY: sink.stations[sink.stations.length >> 1].deckY, arms: tables.weapons ?? {}, torpM2: sink.knobs?.torpA ?? KNOBS.torpA, guns, reach: Math.max(0, ...guns.flatMap(m => m.kinds.map(k => k.far))), organs: organs(zones), move: spec.move[0].params, halfOf: t => halves[t] ?? 0, air: t => air.has(t), gunM: gunM || 8000, dodges: spec.nerve?.dodgeTorpedo === true, draft: spec.draft ?? 5, sink, half: ((spec.size?.hi[2] ?? 60) - (spec.size?.lo[2] ?? -60)) / 2 };
    known.set(spec, K); return K;
  }
  /** 浮沉的樣子抄到船上 @param {any} s */
  function settle(s) {
    const p = flood.pose(s.flood, PAD); s.heel = p.heel; s.trim = p.trim; s.sunkM = p.sink; s.pos[1] = -p.sink; s.wet = p.floodT; s.maxHeel = Math.max(s.maxHeel, Math.abs(p.heel)); s.wetOut = !p.power; s.power = s.on && p.power && !s.dead;
    if (p.state === 'dying' && s.life !== 'gone') s.life = 'dying'; if (p.state === 'under' || p.state === 'settled' || p.state === 'capsized') { s.life = 'gone'; s.rest = p.state === 'under' ? null : p.state; s.vel.fill(0); s.speed = 0; } else if (p.state === 'aground') s.rest = 'aground'; return p;
  }
  /** 輪到浮沉：走一小步，看有沒有開始沉、有沒有救 @param {any} s @param {import('../core/parts.js').World} world */
  function sinkStep(s, world) {
    const depth = flood.seabed(s.flood, world, s.pos, s.hdg); flood.step(s.flood, depth); relay(s); again(s); const p = settle(s);
    if (s.life === 'dying') { if (!s.scene && s.sinkClass === null) begin(flood, s, depth); dip(s); } else if (s.life !== 'gone') worry(flood, s, depth, p);
    if (p.state === 'under') s.news.push({ kind: 'submerge', data: { part: 'whole' } });   // 斷成幾截的，最後一截看不見才算，只說一次
    if (s.life === 'gone') { hurry(flood, s); if (s.sinkClass === null) now(s); }
  }
  return {
    create({ spec, at, hdg, speed, initial, carried: from, tables, step, id, more }) {
      const carried = /** @type {any} */ (from);
      const K = learn(spec, tables), F = flood.create(K.sink, more?.sink ?? undefined, { initial, from: carried?.flood ?? undefined }), jam = /** @type {Record<string, number>} */ ({ 'jam-left': -1, 'jam-right': 1, 'jam-mid': 0 })[initial.rudder] ?? null;
      const s = { K, spec, id, half: K.half, pos: [...at], vel: [0, 0, 0], hdg, speed, rudder: jam ?? 0, yaw: 0, push: initial.speedFrac ?? 1, push0: initial.speedFrac ?? 1, dead: false, wetOut: false, jammed: false, t: step, guns: openGuns(K.guns, step, id), aimErr: 1, gap: 1, blur: 1, on: initial.power !== 'off', power: initial.power !== 'off', jam, stuck: false, back: 0, pull: 0,
        life: carried?.life ?? 'ok', rest: carried?.rest ?? null, heel: 0, trim: 0, wet: 0, fuel: initial.fuel ?? 1, zones: openZones(spec.zones ?? [], initial, carried, step), flood: F, light: 0,
        tough: more?.hpScale ?? 1, hangar: initial.hangar ?? carried?.hangar ?? spec.hangar ?? 'empty', parked: initial.parked ?? 0, blaze: {}, beat: 0, gut: 0, left: 1, burnt: false, chained: false,
        hits: /** @type {{ side: number, z: number }[]} */ (structuredClone(carried?.flood?.hits ?? [])), lastHit: step, look: 0, calm: false, sunkM: 0, maxHeel: 0, boom: null, boomBy: '', broke: false, turned: '', dips: 0, scene: null, run: null, sink: null, sinkClass: carried?.sinkClass ?? null, also: [...(carried?.also ?? [])], cause: '', why: null, scars: carried?.flood ?? null,
        keep: openKeep(hdg, step), idle: { hdg, speed }, tail: { x: 0, z: 0, vx: 0, vz: 0, at: -1 }, comb: { hdg, id: 0, until: -1, side: 1 }, dodge: { dh: 0, slow: 1 }, hand: /** @type {{ t: number, order: number } | null} */ (null), turnOff: /** @type {{ hdg: number, slow: number } | null} */ (null), news: /** @type {any[]} */ ([]) };
      settle(s); return s;
    },
    think(s, q, intel, _world, skill, _rng, step) { s.t = step; feel(s, s.K.organs, () => dice(s.guns)); s.power = s.on && !s.wetOut && !s.dead; s.blur = sight(s, s.K.organs, BLIND); pick(s, s.K, q, intel, skill, step); return decide(s, s.K, q, intel, step); },
    control: (s, p) => ({ move: { throttle: engine(s, p.speed, s.K.move), rudder: p.hard || steer(s, p.hdg, s.K.move) }, aim: NONE, fire: s.life === 'ok' || s.life === 'doomed' ? shoot(s, s.K, s.t++) : NONE }),
    fromActions: byHand, actions: ACTIONS, keys: lamp,
    /** 前面太淺就繞；已經擱淺的倒車一分鐘，出不來就留著打 */
    guard(s, c, world, due) {
      if (s.life === 'dying' || s.life === 'gone') return c; if (due) s.turnOff = s.K.move.beachable ? null : deepWater(s, world, s.K.draft + Math.max(0, -s.pos[1]));
      if (s.back > 0) { s.back -= 1; return { ...c, move: { throttle: -1, rudder: 0 } }; }
      const t = s.turnOff; return t ? { ...c, move: { throttle: t.slow < 0 ? -1 : c.move.throttle * t.slow, rudder: steer(s, t.hdg, s.K.move) } } : c;
    },
    step(s, c, world, i, subs) {
      const dt = 1 / 60 / subs; if (i === 0) look(flood, s, world, AHEAD_STEPS); if (s.life === 'gone') return; if (s.life === 'dying') { sail(s, { throttle: 0, rudder: s.rudder }, s.K.move, dt); return; }
      const need = s.K.draft - s.pos[1], ahead = s.half * 0.9 * (s.speed < 0 ? -1 : 1); if (world.depth(s.pos[0] + Math.sin(s.hdg) * ahead, s.pos[2] - Math.cos(s.hdg) * ahead) < need) { if (!s.stuck || s.speed !== 0) { if (!s.stuck && s.rest !== 'aground') s.back = ASTERN; s.stuck = true; s.pull = 0; s.rest = 'aground'; s.speed = 0; } }
      // 擱住的：倒得動就倒出來
      if (s.stuck) { const b = -s.half * 0.9; s.pull = s.power && c.move.throttle < 0 ? s.pull + 1 : 0; if (s.pull > FREE * subs && world.depth(s.pos[0] + Math.sin(s.hdg) * b, s.pos[2] - Math.cos(s.hdg) * b) >= need) { s.stuck = false; s.speed = -0.05; s.rest = null; } }
      sail(s, c.move, s.K.move, dt);
    },
    float(s, _steps, world) {
      if (s.life === 'gone') return; s.beat++; if (s.beat % FIRES === 0) burn(flood, s); if (!s.flood.S) return; sinkStep(s, world); if (s.beat % SCARS === 0) s.scars = { ...flood.wounds(s.flood), hits: s.hits.map((/** @type {any} */ h) => ({ ...h })) };
    },
    hurt: (s, d) => take(flood, s, s.tough === 1 ? d : { ...d, power: d.power / s.tough }),
    pose(s, b) {
      for (let i = 0; i < 3; i++) { b.pos[i] = s.pos[i]; b.vel[i] = s.vel[i]; } quat(s.hdg, s.trim, s.heel, b.rot); b.hdg = s.hdg; b.speed = Math.abs(s.speed); b.heel = s.heel; b.life = s.life; b.rest = s.rest; b.zones = s.zones; b.fuel = s.fuel; b.power = s.power; b.aux.rudder = s.rudder;
      b.hull = s.left; b.cause = s.cause; b.why = s.why; b.flood = s.scars; if (b.sinkClass !== s.sinkClass) { b.sinkClass = s.sinkClass; b.also = [...s.also]; } if (s.sink) { b.sink = s.sink; s.sink = null; }
      for (const { local, ...n } of s.news.splice(0)) b.news.push(local ? { ...n, at: out(s, local) } : n);
    },
    set(s, what, v, step) { if (what === 'power') s.on = s.power = v === 'on'; else if (what === 'light') s.light = v.to === 'on' ? 1 : 0; else if (what === 'hangar') s.hangar = v; else if (what === 'zone') for (const k in v) setZone(s.spec.zones ?? [], s.zones, k, v[k], step); },
    save: ({ K, spec, flood: F, run, ...rest }) => ({ ...rest, flood: flood.save(F), run: run && { ...run, a: flood.saveAhead(run.a) } }),
    restore(j, { spec, tables }) { const K = learn(spec, tables); return { K, spec, ...j, flood: flood.restore(j.flood, K.sink), run: j.run && { ...j.run, a: flood.restoreAhead(j.run.a, K.sink) } }; },
  };
}
