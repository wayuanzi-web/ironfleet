// 測試用的假零件：五種假單位、六種假武器、假的平海世界（和一份有島的）、假的感測。數字都是隨便定的，只求好算；真的在各領域自己的資料夾。
import { bearing, clamp, flat, quat, wrap } from '../geom.js';
import { next } from '../rng.js';

// ════════ 世界 ════════
/** 平海：到處一樣深。`live` 裡的彈坑、遮蔽區、殘骸照樣查得到 */
export const flatSea = (deep = 200) => ({ create: ({ setup, live, env }) => sea(setup, live, env, () => -deep) });
/** 有島：原點一座圓錐島，外面 300 公尺是 5 公尺淺灘 */
export const island = { create: ({ setup, live, env }) => sea(setup, live, env, (x, z) => { const d = Math.hypot(x, z); return d < 1000 ? 100 - d / 10 : d < 1300 ? -5 : -200; }) };
function sea(setup, live, env, ground) {
  const W = setup.world, tide = W.tideM ?? 0, anchors = W.anchors ?? {};
  const height = (x, z) => { let h = ground(x, z); for (const m of live.marks) { const d = Math.hypot(x - m.at[0], z - m.at[2]); if (d < m.radiusM) h -= m.depthM * (1 - (d / m.radiusM) ** 2); } return h; };
  const depth = (x, z) => Math.max(0, tide - height(x, z));
  return {
    height, depth, slope(x, z, out) { const a = (height(x + 1, z) - height(x - 1, z)) / 2, b = (height(x, z + 1) - height(x, z - 1)) / 2; out.deg = Math.atan(Math.hypot(a, b)) * 180 / Math.PI; out.dir = Math.atan2(-a, b); },
    ground: (x, z) => depth(x, z) > 0 ? 'water' : 'sand', cover: () => 0, props: () => 0,
    block(a, b, out) { out.hit = false; out.t = 1; out.prop = -1; const h0 = a[1] - height(a[0], a[2]), h1 = b[1] - height(b[0], b[2]); if (h0 > 0 && h1 <= 0) { out.hit = true; out.t = h0 / (h0 - h1); } },
    sight(a, b, kind) {
      for (let i = 1; i < 24; i++) { const t = i / 24, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t; if (height(x, z) > y && height(x, z) > 0) return 0; for (const c of live.areas) if (c.blocks.includes(kind) && y < c.topM && Math.hypot(x - c.at[0], z - c.at[2]) < c.radiusM) return 0; }
      return flat(a, b) <= (env.visibilityKm ?? 20) * 1000 ? 1 : 0;
    },
    wave: (x, z) => depth(x, z) > 0 ? (env.sea ?? 0) * 0.1 : 0, wind(_x, _y, _z, out) { out.x = 0; out.y = 0; out.z = 0; }, light: (x) => (env.light ?? 0.2) + (env.lamp && Math.abs(x - env.lamp) < 500 ? 0.8 : 0),
    inArea(name, x, z) { const a = anchors[name]; return !!a && Math.hypot(x - a.at[0], z - a.at.at(-1)) <= (a.r ?? 0); },
  };
}

// ════════ 感測：固定距離內看得到，位置有一點誤差 ════════
export const eyes = (range = 15000) => ({ step({ side, index, intel, units, hostile, world, step, rng }) {
  if ((step + index) % 15) return;
  for (const u of units) {
    if (u.presence === 'decor' || !u.entered || u.left !== null || u.body.life === 'gone') continue; const c0 = intel.list.find(c => intel.who[c.id].uid === u.id); let near = Infinity;
    if (u.side === side) near = 0; else for (const e of units) if (e.side === side && e.entered && e.left === null && e.body.life !== 'gone' && e.body.life !== 'dying') { const d = flat(e.body.pos, u.body.pos); if (d < near && d < range && world.sight(e.body.pos, u.body.pos, 'eye') > 0) near = d; }
    if (near === Infinity) { if (c0) { c0.ageSec += 0.25; intel.who[c0.id].eye = false; if (c0.ageSec > 10) intel.list.splice(intel.list.indexOf(c0), 1); } continue; }
    const c = c0 ?? { id: intel.next++, type: '', level: 'unknown', pos: [0, 0, 0], vel: [0, 0, 0], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1 }; if (!c0) { intel.list.push(c); intel.who[c.id] = { uid: u.id, eye: true, told: '' }; }
    const err = near * 0.002; c.type = u.cls; c.level = near < range * 0.3 ? 'confirmed' : near < range * 0.6 ? 'suspect' : 'unknown'; c.pos = u.body.pos.map((v, i) => i === 1 ? v : v + (next(rng) - 0.5) * err); c.vel = [...u.body.vel]; c.errM = err; c.ageSec = 0; intel.who[c.id].eye = true;
  }
} });

// ════════ 單位 ════════
const zonesOf = (spec, d) => Object.fromEntries((spec.zones ?? []).map(z => { const c = d.carried?.zones?.[z.zone], s = d.initial.all ?? d.initial.zones?.[z.zone] ?? 'ok'; const state = c?.state ?? s; return [z.zone, { state, hp: c?.hp ?? (state === 'ok' ? 1 : 0), hpFrac: c?.hp ?? (state === 'ok' ? 1 : 0), fire: d.carried?.fires?.find(f => f.zone === z.zone)?.size ?? 0 }]; }));
/** 分區挨打：離命中點最近的那一區 */
function wound(s, d) {
  const l = s.spec.zones ?? [], out = []; if (!l.length || !(d.power > 0)) return out; let best = l[0]; for (const z of l) if (Math.abs((z.z ?? 0) - d.local[2]) < Math.abs((best.z ?? 0) - d.local[2])) best = z;
  const z = s.zones[best.zone], from = z.state; z.hp = Math.max(0, z.hp - d.power / (best.hp ?? 50)); z.hpFrac = z.hp; if (z.hp <= 0) z.state = 'destroyed'; else if (d.power >= (best.suppress ?? Infinity)) z.state = 'suppressed'; if (d.igniteP > 0.5) z.fire = 1;
  out.push({ zone: best.zone, from, to: z.state }); return out;
}
/** 五種假單位共用的：質點往目的地開 */
function mover(o) {
  return {
    actions: ['steer', 'power.full', 'fire.main', 'drop.main'],
    create(d) {
      const p = d.spec.move[0].params, s = { spec: d.spec, pos: [...d.at], hdg: d.hdg, speed: d.speed, pitch: 0, bank: 0, vel: [0, 0, 0], life: 'ok', rest: null, hull: 1, hp: d.spec.hp ?? 100, zones: zonesOf(d.spec, d), power: d.initial.power !== 'off', light: 0, hole: 0, side: 0, flood: 0, sinkClass: null, down: 0, fuel: d.initial.fuel ?? 1, fine: 0, vmax: p.maxSpeed * (d.initial.speedFrac ?? 1), jam: { 'jam-left': -1, 'jam-right': 1, 'jam-mid': 0 }[d.initial.rudder] ?? null, landed: 0, bogged: 0, heel: 0 };
      o.start?.(s, d); return s;
    },
    think(s, q, intel, _w, skill, rng) {
      const g = q.goal; let c = intel.find(x => x.id === g.contact) ?? null; if (!c && (g.kind === 'self' || g.kind === 'none' || g.kind === 'hold')) c = null; const hot = c && c.level !== 'unknown' ? c : null;
      const x = g.x + (q.index ? q.index * 40 : 0), z = g.z, d = Math.hypot(x - s.pos[0], z - s.pos[2]); let hdg = d > 5 ? bearing(s.pos[0], s.pos[2], x, z) : Number.isNaN(g.hdg) ? s.hdg : g.hdg;
      if (o.pass && hot && d < 400) hdg = s.hdg;                                // 飛過頭再繞回來
      return { hdg, alt: g.y, speed: Number.isNaN(g.speed) ? (g.kind === 'self' || g.kind === 'none' || (g.kind === 'hold' && d < 50) ? (o.pass ? s.vmax * 0.8 : 0) : s.vmax) : g.speed, target: g.target, contact: hot ? hot.id : 0, part: g.part, d, jitter: (next(rng) - 0.5) * 0.02 * skill.aimErr, g: { kind: g.kind, x, z, r: g.r } };
    },
    control(s, p) {
      const w = s.spec.weapons ?? [], fire = p.contact || p.g.kind === 'attack-area' ? w.filter(k => k.ai !== false && p.d < k.range).map(k => ({ weapon: k.weapon, contact: p.contact, part: p.part || null, target: null })) : [];
      return { move: { turn: clamp(wrap(p.hdg + p.jitter - s.hdg) * 3, -1, 1), climb: clamp((p.alt - s.pos[1]) / 200, -1, 1), throttle: clamp(p.speed / s.vmax, 0, 1) }, aim: [{ mounts: 'all', at: [p.g.x, 0, p.g.z], lead: true }], fire };
    },
    fromActions(s, { held, edges, target }) {
      const st = held.steer ?? { x: 0, y: 0 }, w = s.spec.weapons ?? [], fire = []; if (held['fire.main']) fire.push({ weapon: w[0].weapon, target: target?.unit ?? 0 }); for (const e of edges) if (e.a === 'drop.main' && !e.up) fire.push({ weapon: w[1].weapon, target: target?.unit ?? 0, count: typeof e.v === 'number' ? e.v : 1 });
      return { move: { turn: st.x / 127, climb: st.y / 127, throttle: held['power.full'] ? 1 : 0.7 }, aim: [], fire };
    },
    guard(s, c, w) { if (!o.pass) return c; return s.pos[1] - Math.max(0, w.height(s.pos[0], s.pos[2])) < 40 ? { ...c, move: { ...c.move, climb: 1 } } : c; },
    step(s, c, w, _i, subs) {
      const dt = 1 / 60 / subs, m = s.jam === null ? c.move : { ...c.move, turn: s.jam }, p = s.spec.move[0].params;
      if (s.life === 'gone') { s.speed = 0; s.vel = [0, 0, 0]; return; }
      if (s.life === 'dying') { s.down += dt; o.fall(s, w, dt); return; }
      const able = s.power && !s.bogged; s.speed += clamp((able ? m.throttle * s.vmax : 0) - s.speed, -p.accel * dt, p.accel * dt); s.hdg = wrap(s.hdg + m.turn * p.turnRate * dt * (o.pass ? 1 : Math.min(1, s.speed / 3))); s.bank = m.turn * (o.pass ? 1 : 0); s.pitch = o.pass ? m.climb * 0.5 : 0;
      const h = s.speed * Math.cos(s.pitch); s.vel[0] = Math.sin(s.hdg) * h; s.vel[1] = s.speed * Math.sin(s.pitch); s.vel[2] = -Math.cos(s.hdg) * h; for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] * dt;
      if (s.fuel > 0 && p.burn) s.fuel = Math.max(0, s.fuel - p.burn * dt); o.ground?.(s, w);
    },
    hurt(s, d) {
      if (d.kind === 'underwater') { s.hole += d.holeM2; s.side += Math.sign(d.local[0]) * d.holeM2; return { result: 'burst', killed: false, cause: d.cause, zones: [] }; }
      const zones = wound(s, d); if (s.spec.hp) { s.hp -= d.power; s.hull = Math.max(0, s.hp / s.spec.hp); if (s.hp <= 0 && s.life !== 'dying' && s.life !== 'gone') { s.life = 'dying'; } }
      if ((s.spec.zones ?? []).some(z => z.kind === 'engine') && s.spec.zones.filter(z => z.kind === 'engine').every(z => s.zones[z.zone].state !== 'ok')) s.power = false;
      return { result: d.power > 0 ? 'burst' : 'no-pen', killed: s.life === 'dying', cause: d.cause, zones };
    },
    pose(s, b) {
      for (let i = 0; i < 3; i++) { b.pos[i] = s.pos[i]; b.vel[i] = s.vel[i]; } quat(s.hdg, s.pitch, s.bank + s.heel, b.rot); b.hdg = s.hdg; b.speed = s.speed; b.heel = s.heel; b.life = s.life; b.rest = s.rest; b.zones = s.zones; b.hull = s.hull; b.fuel = s.fuel; b.power = s.power; b.sinkClass = s.sinkClass; b.flood = s.flood; b.aux.fine = s.fine; b.aux.landed = s.landed; b.aux.bogged = s.bogged; b.aux.lamp = s.light;
    },
    toFine(s) { s.fine = 1; }, toCoarse(s) { s.fine = 0; },
    set(s, what, v) { if (what === 'power') s.power = v === 'on'; else if (what === 'light') s.light = v.to === 'on' ? 1 : 0; else for (const [k, st] of Object.entries(v)) if (s.zones[k]) s.zones[k].state = st; },
    keys(s, a, out) { const w = (s.spec.weapons ?? [])[a === 'drop.main' ? 1 : 0]; out.why = w ? '' : 'none'; if (w && /main$/.test(a)) out.store = w.weapon; },
    ...o.more,
  };
}
const crash = (s, w, dt) => { s.vel[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] * dt; if (s.pos[1] <= Math.max(0, w.height(s.pos[0], s.pos[2]))) { s.life = 'gone'; s.vel = [0, 0, 0]; s.speed = 0; } };
const stay = s => { s.life = 'gone'; s.speed = 0; s.vel = [0, 0, 0]; };
export const plane = mover({ pass: true, fall: crash, ground(s, w) { if (s.pos[1] <= Math.max(0, w.height(s.pos[0], s.pos[2]))) s.life = 'dying'; } });
export const gunPost = mover({ fall: stay }); export const vehicle = mover({ fall: stay, ground(s, w) { const d = w.depth(s.pos[0], s.pos[2]); s.pos[1] = d > 0 ? 0 : w.height(s.pos[0], s.pos[2]); s.bogged = d > (s.spec.fordM ?? 1) ? 1 : 0; } });
export const team = mover({ fall: stay });
/** 浮沉：破口進水，進到四分之一是致命傷，滿了就沉；沉法看哪一邊破得多 */
export function flooding(s, sec) {
  if (s.life === 'gone') return; const cap = s.spec.tons; s.flood = Math.min(cap, s.flood + s.hole * sec * 2 + (s.flood > cap / 4 ? cap * sec / 240 : 0)); s.heel = clamp(s.side / (s.hole || 1), -1, 1) * (s.flood / cap) * 0.8; s.hull = 1 - s.flood / cap;
  if (s.life === 'ok' && s.flood > cap / 4) s.life = 'doomed'; if (s.life !== 'dying' && s.flood >= cap) { s.life = 'dying'; s.sinkClass = s.heel < -0.4 ? 'cap-left' : s.heel > 0.4 ? 'cap-right' : 'even'; }
}
export const ship = mover({
  start(s, d) { s.pos[1] = 0; const c = d.carried; if (c?.flood) s.flood = c.flood; if (c?.heel) s.heel = c.heel; if (c?.life) { s.life = c.life; s.rest = c.rest ?? null; } for (const f of d.initial.flood ?? []) s.flood += f.frac * d.spec.tons / 4; if (d.initial.flood?.length) s.hole = 0.01; },
  fall(s, w, dt) { s.speed = 0; s.vel = [0, -3, 0]; s.pos[1] -= 3 * dt; if (-s.pos[1] >= w.depth(s.pos[0], s.pos[2])) { s.life = 'gone'; s.rest = 'settled'; s.vel = [0, 0, 0]; } },
  ground(s, w) { if (w.depth(s.pos[0], s.pos[2]) < (s.spec.draft ?? 0)) { s.rest = 'aground'; s.speed = 0; s.vel = [0, 0, 0]; s.bogged = 1; } },
  more: { float: (s, steps) => flooding(s, steps / 60) },
});
/** 段間只跑浮沉：核心把前段的船交過來，過 `sec` 秒 */
export const settle = (u, sec) => { const s = { spec: SPECS.hull, life: u.life, rest: u.rest, flood: u.flood, hole: u.flood > 0 ? 0.2 : 0, side: Math.sign(u.heel) * 0.2, heel: u.heel, hull: 1, sinkClass: null }; for (let t = 0; t < sec; t += 1) flooding(s, Math.min(1, sec - t)); return { life: s.life === 'dying' ? 'gone' : s.life, rest: s.life === 'dying' ? 'settled' : s.rest, flood: s.flood, heel: s.heel }; };

// ════════ 武器 ════════
const aimed = (spec, from, to, aim, rng, s, up = 3) => {
  const p = [...from.body.pos]; p[1] += up; let q = to ? to.body.pos : aim?.[0]?.at ?? [p[0] + Math.sin(from.body.hdg) * 1000, p[1], p[2] - Math.cos(from.body.hdg) * 1000]; const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1, t = d / spec.speed; if (to) q = q.map((v, i) => v + to.body.vel[i] * t);
  const e = (spec.spread ?? 0) * d; q = q.map(v => v + (next(rng) - 0.5) * e); const k = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1; for (let i = 0; i < 3; i++) { s.pos[i] = p[i]; s.vel[i] = (q[i] - p[i]) / k * spec.speed; }
};
const fly = (_w, s) => { for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; };
const damage = (w, s, _t, _to, rng) => ({ kind: w.damage.kind, power: w.damage.power, radiusM: w.damage.radiusM ?? 0, holeM2: w.damage.holeM2 ?? 0, igniteP: w.damage.igniteP ?? 0, ...(w.dud && next(rng) < w.dud ? { dud: true } : {}) });
const within = (w, from, to) => !to || flat(from.body.pos, to.body.pos) <= (w.maxM ?? 1e9) ? '' : 'too-far';
export const direct = { canFire: within, spawn(w, a, b, aim, rng, s) { aimed(w, a, b, aim, rng, s); s.dies = 600; }, step: fly, onHit: damage };
export const bomb = { spawn(_w, a, _b, _aim, _rng, s) { for (let i = 0; i < 3; i++) { s.pos[i] = a.body.pos[i]; s.vel[i] = a.body.vel[i]; } s.pos[1] -= 3; s.dies = 6000; }, step(_w, s) { s.vel[1] -= 9.8 / 60; fly(_w, s); }, onHit: damage };
export const missile = { canFire: within, spawn(w, a, b, aim, rng, s) { aimed(w, a, b, aim, rng, s); s.dies = 3600; s.seek = { t: b?.id ?? 0 }; }, step(w, s, to) { if (to) { const d = Math.hypot(...to.body.pos.map((v, i) => v - s.pos[i])) || 1; for (let i = 0; i < 3; i++) s.vel[i] = (to.body.pos[i] + (i === 1 ? 3 : 0) - s.pos[i]) / d * w.speed; } fly(w, s); }, onHit: damage };
export const torpedo = { canFire: within, spawn(w, a, b, aim, rng, s) { aimed(w, a, b, aim, rng, s, 0); s.pos[1] = -3; s.vel[1] = 0; s.dies = 60 * 240; }, step: fly, onHit: damage };

// ════════ 兵器表 ════════
const Z = (zone, kind, z, hp = 50, x = {}) => ({ zone, kind, z, hp, ...x });
export const SPECS = {
  jet: { class: 'air', move: [{ kind: 'fixed-wing', params: { maxSpeed: 200, accel: 30, turnRate: 0.35, burn: 0.0002 } }], hp: 60, size: { lo: [-6, -2, -8], hi: [6, 2, 8] }, zones: [Z('wing', 'wing', 0, 60)], seats: [{ seat: 'air', preset: 'fighter', takeover: true }], weapons: [{ weapon: 'gun', range: 900 }, { weapon: 'egg', range: 300 }, { weapon: 'fish', range: 2500 }, { weapon: 'dart', range: 8000 }], loadouts: { default: [{ store: 'gun', count: 400 }, { store: 'egg', count: 4 }], fish: [{ store: 'gun', count: 400 }, { store: 'fish', count: 2 }], dart: [{ store: 'gun', count: 400 }, { store: 'dart', count: 8 }] } },
  hull: { class: 'ship', tons: 2000, draft: 6, cargo: 'oil', move: [{ kind: 'surface', params: { maxSpeed: 15, accel: 0.4, turnRate: 0.05 } }], size: { lo: [-12, -8, -100], hi: [12, 20, 100] }, zones: [Z('turret-a', 'turret', -60), Z('turret-b', 'turret', 60), Z('aa-1', 'aa', -20, 10, { suppress: 5 }), Z('aa-2', 'aa', 20, 10, { suppress: 5 }), Z('engine', 'engine', 40), Z('rudder', 'rudder', 95), Z('bridge', 'bridge', 0), Z('magazine', 'magazine', -80)], seats: [{ seat: 'ship', preset: 'captain', takeover: false }], weapons: [{ weapon: 'shell', range: 9000 }], loadouts: { default: [{ store: 'shell', count: 200 }] } },
  deck: { class: 'ship', tons: 1600, draft: 6, hangar: 'planes', move: [{ kind: 'surface', params: { maxSpeed: 16, accel: 0.4, turnRate: 0.05 } }], size: { lo: [-14, -8, -110], hi: [14, 20, 110] }, zones: [Z('deck', 'flightdeck', 0, 40), Z('engine', 'engine', 60), Z('aa-1', 'aa', -50, 10)], weapons: [], loadouts: {} },
  post: { class: 'fixed', move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }], hp: 40, size: { lo: [-5, 0, -5], hi: [5, 8, 5] }, zones: [Z('gun', 'gun', 0, 40, { suppress: 8 })], weapons: [{ weapon: 'gun', range: 2000 }], loadouts: { default: [{ store: 'gun', count: 900 }] } },
  strip: { class: 'fixed', move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }], size: { lo: [-20, 0, -500], hi: [20, 1, 500] }, zones: [Z('seg-1', 'runway', -400), Z('seg-2', 'runway', -130), Z('seg-3', 'runway', 130), Z('seg-4', 'runway', 400)] },
  track: { class: 'vehicle', fordM: 1, move: [{ kind: 'tracked', params: { maxSpeed: 12, accel: 2, turnRate: 0.5 } }], hp: 80, size: { lo: [-2, 0, -4], hi: [2, 3, 4] }, zones: [Z('hull', 'hull', 0, 80), Z('track-l', 'track', -3, 20), Z('gun', 'gun', 3, 40)], seats: [{ seat: 'tank', preset: 'commander', takeover: true }], weapons: [{ weapon: 'shell', range: 1500 }], loadouts: { default: [{ store: 'shell', count: 40 }] } },
  team: { class: 'squad', move: [{ kind: 'walk', params: { maxSpeed: 2, accel: 2, turnRate: 3 } }], hp: 30, size: { lo: [-10, 0, -10], hi: [10, 2, 10] }, weapons: [], loadouts: {} },
};
export const ARMS = {
  gun: { class: 'gun', speed: 900, rpm: 900, calMm: 20, chargeKg: 0.01, maxM: 2500, spread: 0.004, damage: { kind: 'pierce', power: 12 } },
  egg: { class: 'bomb', speed: 1, reloadSec: 0.2, chargeKg: 120, damage: { kind: 'blast', power: 60, radiusM: 20, igniteP: 1 }, signatureDive: { minDeg: 40, maxM: 1500, minM: 300, missMaxM: 30 } },
  fish: { class: 'torpedo', speed: 25, reloadSec: 2, chargeKg: 270, maxM: 9000, damage: { kind: 'underwater', power: 0, holeM2: 4 } },
  dart: { class: 'missile', speed: 600, reloadSec: 1, chargeKg: 20, maxM: 20000, damage: { kind: 'blast', power: 100, radiusM: 5 } },
  shell: { class: 'shell', speed: 700, reloadSec: 6, calMm: 127, chargeKg: 3, spread: 0.02, damage: { kind: 'pierce', power: 25 } },
};
export const BEHAVIORS = { 'fixed-wing': plane, surface: ship, static: gunPost, tracked: vehicle, walk: team };
export const WEAPONS = { gun: direct, shell: direct, flak: direct, bomb, missile, torpedo };
export const parts = (x = {}) => ({ behaviors: BEHAVIORS, weapons: WEAPONS, world: flatSea(), sense: eyes(), engine: '0.1.0', content: 'test-1', ...x });
export const RULES = { id: 'strike', start: () => ({ hits: 0, ticks: 0 }), onEvent(_c, s, e) { if (e.kind === 'hit') s.hits++; }, tick(_c, s) { s.ticks++; }, end: (_c, s) => ({ ...s }) };

// ════════ 開場 ════════
const SKILL = { reactSec: 1.2, aimErr: 1, fireGap: 1, attackers: { air: 2, ship: 3, fixed: 5, vehicle: 2 }, arriveGapSec: 6, intelErr: 1, decoy: { vsPlayer: 0.3, byEnemy: 0.2 } };
export const SLOTS = { factor: 1, ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12, attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 }, inflight: { missile: 16, bomb: 24, torpedo: 8 } };
export const group = (id, side, unit, at, x = {}) => ({ id, side, unit, count: 1, at, hdg: 0, speed: 0, order: null, standing: null, presence: 'full', enter: 'start', alert: 'alert', more: {}, ...x });
export const WIN = { win: { sink: { group: 'any', atLeast: 1 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false };
/** 一場假的平海：藍方一架玩家飛機，紅方一艘船。`x` 蓋掉哪幾格 */
export function setup(x = {}) {
  const role = { id: 'pilot', side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [0, 600, 6000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'end' }, ...x.role };
  const seg = { kind: 'seg', step: 'one', seg: 'one', role: role.id, loadout: null, assists: [], seed: 7, slots: SLOTS, restarts: 0, result: null };
  return { run: { schema: 1, campaign: 'test', scene: 'a', chain: 'only', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [seg] }, play: 'strike', seed: 7, difficulty: { level: 'normal', enemy: SKILL, ally: SKILL }, slots: SLOTS, env: { sea: 0, visibilityKm: 40 }, world: { radiusKm: 40, bounds: {}, anchors: {} }, worldState: null,
    sides: ['blue', 'red', 'green'], relations: [['blue', 'red', 'enemy'], ['red', 'green', 'enemy']], rules: { friendlyFire: 'warn', friendlyId: 'always' }, tables: { units: SPECS, weapons: ARMS, mode: { strike: {} } }, groups: [group('bb', 'red', 'hull', [0, 0, 0])], sets: {}, lanes: [], events: [], choices: [], scale: [], rampage: null, boost: null,
    roles: [role], player: { role: role.id, seat: 'air', preset: 'fighter' }, goal: WIN, bar: null, endWhen: null, pickedOrder: null, watch: [], chainState: { restarts: { one: 0 }, livesLeft: null, chose: {}, counts: {} }, ...x, ...(x.role ? { roles: x.roles ?? [role], role: undefined } : {}) };
}
export const SIT = { unit: 2, seat: 'air', preset: 'fighter', assists: [], turnFeel: 'arcade' };
