// 一場假的仗：給展示頁與瀏覽器測試用。形狀照 engine/public.d.ts 的 Snapshot、BattlePort；戰場核心進主線以後換成真的。
// 不是模擬：飛法、射擊、來襲都是最簡單的，只為了讓每個零件有東西可以畫。
import { binds, splitRef } from '../../engine/padkit/seat.js';

const TAU = Math.PI * 2;
// 鍵上的字跟著武器走的那幾個，每種座位先給一個像樣的
const AT = { ship: { 'fire.main': 'gun', 'fire.second': 'gun', 'fire.third': 'torpedo', save: 'smoke', 'cam.weapon': 'splash', 'view.sight': 'binocular', 'view.home': 'ship' }, sub: { 'fire.main': 'tube', 'fire.second': 'tube', 'fire.fourth': 'gun', save: 'decoy', 'cam.weapon': 'torpedo', 'view.sight': 'scope', 'view.home': 'sub', 'ammo.next': 'depth' }, tank: { 'fire.main': 'gun', 'fire.second': 'mg', 'fire.third': 'mg-roof', save: 'smoke', 'cam.weapon': 'shell', 'view.sight': 'gunsight', 'view.home': 'land' }, infantry: { 'fire.main': 'rifle', 'fire.second': 'grenade', 'fire.third': 'sidearm', 'fire.fourth': 'charge', save: 'cover', 'cam.weapon': 'rocket', 'view.sight': 'raise', 'view.home': 'land' }, bomber: { save: 'corkscrew', 'fire.main': 'mg', 'view.sight': 'bombsight' } };
const AMMO = { 'fire.main': [600, 600], 'drop.main': [2, 2], 'drop.tank': [1, 1], 'fire.second': [8, 8], 'fire.third': [6, 6], 'fire.fourth': [4, 4], save: [12, 12] };
/** @param {{ spec: any, actions: readonly any[], labels: readonly any[], foes?: number, seed?: number, rampage?: boolean }} o */
export function openFake({ spec, actions, labels, foes = 14, seed = 7, rampage = false }) {
  const defs = Object.fromEntries(actions.map((a) => [a.id, a]));
  let rnd = seed;
  const rand = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };
  const log = [], refs = new Set(), picks = {}, ammo = structuredClone(AMMO), reload = {}, on = {};
  const sets = [spec.keys, ...Object.values(spec.phases), ...spec.views.map((v) => v.keys || {})];
  for (const k of sets) for (const b of Object.values(k)) for (const x of binds(b)) refs.add(x.do);
  for (const r of refs) { const d = defs[splitRef(r).id]; if (d.hold) refs.add(d.hold); }
  for (const t of ['tmp.return', 'tmp.result', 'tmp.retry']) refs.add(t);
  const air = ['air', 'bomber'].includes(spec.seat);
  const me = { x: 0, y: air ? 900 : 0, z: 0, yaw: 0, pitch: 0, roll: 0, power: 0.7, speed: air ? 150 : 14 };
  const enemies = [...Array(foes)].map((_, i) => {
    const plane = air ? i % 3 === 1 : i % 4 === 1, a = (rand() - 0.5) * (i < foes * 0.7 ? 1.1 : TAU), d = 1200 + rand() * 7000;
    return { id: 100 + i, plane, ally: i % 7 === 6, x: Math.sin(a) * d, z: -Math.cos(a) * d, y: plane ? 500 + rand() * 900 : 0, yaw: rand() * TAU, v: plane ? 130 : 12, eta: i % 5 === 1 ? 6 + rand() * 10 : null, name: plane ? 'plane' : 'ship' };
  });
  let t = 0, step = 0, stick = { x: 0, y: 0 }, firing = false, target = enemies.find((e) => !e.ally)?.id ?? null, code = '', closing = null;
  const shots = new Map();
  let shotId = 1;
  const why = (ref) => {
    const { id } = splitRef(ref);
    if (['steer', 'look', 'target.pick', 'course.set', 'aim.drag', 'sys.pause'].includes(id)) return '';
    if (!refs.has(ref) && !refs.has(id) && defs[id]?.only !== 'hint') return 'none';
    if (id === 'special' && ref === 'special:deck') return 'none';
    if (code && !id.startsWith('view') && !id.startsWith('sys') && !id.startsWith('power') && !id.startsWith('tmp')) return code;
    if (!rampage && ammo[id] && ammo[id][0] <= 0) return 'empty';
    return reload[id] > 0 ? 'reloading' : '';
  };
  const key = (ref) => {
    const { id } = splitRef(ref), d = defs[id], v = d.values || [], s = { why: why(ref) };
    const mine = AT[spec.seat]?.[id];
    if (d.text === 'at' || (mine && d.text !== 'pick')) s.at = mine ?? labels.find((l) => l.act === id && l.at && !['unlock', 'wide'].includes(l.at))?.at;
    if (d.text === 'pick') s.pick = picks[id] ?? mine ?? v[0];
    if (ammo[id]) s.sub = rampage ? { inf: true } : { n: ammo[id][0] };
    if (reload[id] > 0) { s.reload = 1 - reload[id] / 6; s.sub = { sec: reload[id] }; }
    if (d.input === 'toggle' || ref.includes(':')) s.on = on[ref] ?? on[id] ?? false;
    if (id === 'auto') { if (s.on) s.next = 'off'; } else if (d.input === 'toggle' && !ref.includes(':') && v.length) s.next = s.on ? v[1] : v[0];
    else if (v.length && !ref.includes(':')) { const now = picks[id] ?? mine ?? v[0]; s.pick = now; s.next = v[(v.indexOf(now) + 1) % v.length]; }
    return s;
  };
  const port = {
    why,
    act(a, v, up) {
      const c = why(a);
      if (c && c !== 'none' && !up) return c;
      log.push({ step, a, ...(v !== undefined && { v }), ...(up && { up }) });
      if (a === 'steer') stick = up ? { x: 0, y: 0 } : v;
      else if (a === 'fire.main') firing = !up;
      else if (a.startsWith('power.') && typeof v === 'number') me.power = v;
      else if (a === 'target.pick') target = v.unit;
      else if (a === 'target.next' || a === 'target.main') { const e = enemies.filter((x) => !x.ally); target = a === 'target.main' ? e[0].id : e[(e.findIndex((x) => x.id === target) + 1) % e.length].id; }
      else if (a === 'tmp.return' || a === 'tmp.result') closing = { why: 'over', since: step };
      else if (up) return '';
      else if (['drop.main', 'fire.second', 'fire.third', 'fire.fourth'].includes(a)) { ammo[a][0]--; reload[a] = 6; const id = shotId++; shots.set(id, { id, weapon: a, by: 1, pos: [me.x, me.y, me.z], vel: [Math.sin(me.yaw) * 260, -20, -Math.cos(me.yaw) * 260], etaSec: 9, left: 9 }); }
      else if (a === 'save') { ammo.save[0]--; for (const e of enemies) if (e.eta !== null && e.eta < 5) e.eta += 14; }
      else if (typeof v === 'string') { const vals = defs[a].values || []; if (defs[a].input === 'toggle') { for (const r of refs) if (splitRef(r).id === a) on[r] = false; on[`${a}:${v}`] = v !== 'off'; on[a] = v === vals[0] ? !on[a] || vals.length > 2 : false; } else { picks[a] = v; for (const r of refs) if (splitRef(r).id === a) on[r] = r === `${a}:${v}`; } }
      else if (defs[a].cat === 'power') for (const r of refs) if (defs[splitRef(r).id].cat === 'power') on[r] = r === a;
      return '';
    },
    requestRate: () => () => {},
  };
  function advance(dt) {
    t += dt; step = Math.round(t * 60);
    me.roll += ((stick.x / 127) * 1.1 - me.roll) * Math.min(1, dt * 4);
    me.yaw += Math.sin(me.roll) * dt * (air ? 0.45 : 0.08); me.pitch += ((stick.y / 127) * 0.6 - me.pitch) * Math.min(1, dt * 2);
    const v = me.speed * (0.4 + me.power);
    me.x += Math.sin(me.yaw) * v * dt; me.z -= Math.cos(me.yaw) * v * dt; if (air) me.y = Math.min(4000, Math.max(60, me.y + Math.sin(me.pitch) * v * dt));
    for (const e of enemies) { e.x += Math.sin(e.yaw) * e.v * dt; e.z -= Math.cos(e.yaw) * e.v * dt; e.yaw += dt * (e.plane ? 0.12 : 0.004); if (e.eta !== null) { e.eta -= dt; if (e.eta < 0) e.eta = 12 + rand() * 8; } }
    for (const k in reload) reload[k] = Math.max(0, reload[k] - dt);
    if (firing && !rampage) ammo['fire.main'][0] = Math.max(0, ammo['fire.main'][0] - dt * 40);
    for (const [id, s] of shots) { s.left -= dt; s.etaSec = Math.max(0, s.left); s.pos = s.pos.map((p, i) => p + s.vel[i] * dt); if (s.left <= 0) shots.delete(id); }
  }
  const unit = (id, x, y, z, yaw, side, type) => ({ id, unit: type, group: 'g', side, pos: [x, y, z], rot: [0, 0, 0, 1], vel: [0, 0, 0], prevPos: [x, y, z], prevRot: [0, 0, 0, 1], zones: {}, life: 'ok', rest: null, parts: {}, aux: { throttle: me.power, yaw } });
  return {
    port, log, me, ammo, reload, enemies,
    get step() { return step; },
    /** 全部動作變成不能用的這一種原因；空字串＝照常 */
    set code(c) { code = c; }, get code() { return code; },
    advance,
    /** @returns {any} */
    snapshot() {
      const keys = Object.fromEntries([...refs].map((r) => [r, key(r)]));
      if (ammo['fire.main']) for (const k of Object.values(keys)) if (k.sub?.n !== undefined) k.sub.n = Math.floor(k.sub.n);
      return {
        step, t, rate: 1, pausedBy: null, shots, areas: [], worldRev: 0, closing,
        units: new Map([[1, unit(1, me.x, me.y, me.z, me.yaw, 'us', 'me')], ...enemies.map((e) => [e.id, unit(e.id, e.x, e.y, e.z, e.yaw, e.ally ? 'us' : 'foe', e.name)])]),
        player: { unit: 1, auto: [], keys, target: target === null ? null : { unit: target }, stat: { speed: me.speed * (0.4 + me.power), alt: me.y, hull: 0.82, throttle: me.power, fuel: 0.6, ammo: ammo['fire.main'][0], depth: 40, battery: 0.7, noise: 0.3, heading: ((me.yaw / TAU) * 360 + 3600) % 360, crew: 0.9, engine: 1, turret: 0.2, health: 1, stamina: 0.8, flood: 0.1, trim: 2 } },
        intel: { contacts: enemies.map((e) => ({ id: e.id, unit: e.id, type: e.name, level: 'confirmed', pos: [e.x, e.y, e.z], vel: [Math.sin(e.yaw) * e.v, 0, -Math.cos(e.yaw) * e.v], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1, ...(e.eta !== null && !e.ally && { threat: { target: 1, etaSec: e.eta } }) })) },
        rampage: null,
        bar: { text: 'demo.bar', args: { n: Math.min(6, Math.floor(t / 5)), of: 6 }, have: Math.min(6, t / 5), need: 6, ticks: [2, 4] },
      };
    },
  };
}
