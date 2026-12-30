// 快照：給畫面看的唯讀樣子。每個單位、每枚彈的物件只建一次，之後換裡面的值；位置直接指向模擬那一份，不複製。只在收到的那一次呼叫裡有效。
import { STEP, wrap } from './geom.js';
import { sayKeys } from './keys.js';
/** @typedef {import('../public.d.ts').Snapshot} Snapshot */
/** @typedef {import('./battle.js').Sim} Sim */

/** 這一步換了命中、沉沒也不必重建：分區直接指向單位那一份 @param {import('./roster.js').Unit} u */
const view = u => ({ id: u.id, unit: u.unit, group: u.name, side: u.side, pos: u.body.pos, rot: u.body.rot, vel: u.body.vel, prevPos: u.body.prevPos, prevRot: u.body.prevRot, zones: u.body.zones, life: u.body.life, rest: u.body.rest, parts: u.body.parts, aux: u.body.aux });
/** 在場的單位的樣子。快照一份、玩法零件一份，各更新各的：玩法零件看到什麼，不能和畫面有沒有拍有關 @param {readonly import('./roster.js').Unit[]} units */
export function unitViews(units) {
  const map = /** @type {Map<number, any>} */ (new Map());
  return { map, refresh() { for (const u of units) { if (!u.entered || u.left !== null) { map.delete(u.id); continue; } let v = map.get(u.id); if (!v) map.set(u.id, v = view(u)); v.life = u.body.life; v.rest = u.body.rest; v.zones = u.body.zones; v.parts = u.body.parts; v.aux = u.body.aux; v.pos = u.body.pos; v.rot = u.body.rot; v.vel = u.body.vel; if (u.body.sink && u.body.life === 'dying') v.sink = u.body.sink; else if (v.sink) delete v.sink; } } };
}
/** @param {Sim} sim @param {{ rate: () => number, pausedBy: () => any }} clock @param {boolean} freeze */
export function makeSnapshot(sim, clock, freeze) {
  const { S, R } = sim, V = unitViews(S.units), units = V.map, shots = new Map(), contacts = /** @type {any[]} */ ([]), views = /** @type {Record<string, any>} */ ({}), keys = /** @type {Record<string, any>} */ ({});
  const player = { unit: /** @type {number | null} */ (null), auto: /** @type {string[]} */ ([]), keys, target: /** @type {any} */ (null), stat: /** @type {Record<string, number>} */ ({}) };
  const snap = /** @type {any} */ ({ step: 0, t: 0, rate: 1, pausedBy: null, units, shots, player, intel: { contacts }, rampage: null, bar: null, closing: null, areas: [], env: S.env, worldRev: 0, world: { props: S.world.props, marks: S.world.marks, fires: S.world.fires, slicks: S.world.slicks, wrecks: S.world.wrecks } });
  function shots1() { shots.clear(); for (const s of S.live) { let v = views[s.id]; if (!v) v = views[s.id] = { id: s.id, weapon: s.weapon, by: s.by, pos: s.pos, vel: s.vel }; shots.set(s.id, v); } for (const id in views) if (!shots.has(Number(id))) delete views[id]; }
  function intel1() {
    contacts.length = 0; const I = R.playerSide ? S.intel[R.playerSide] : null, q = S.me.unit ? S.squads[R.by(S.me.unit).group] : null; if (!I) return;
    for (const c of q && q.side === R.playerSide ? sim.I.list(q) : I.list) { if (c.id < 0) { contacts.push({ ...c, unit: -c.id }); continue; } const w = I.who[c.id]; contacts.push(w?.eye && w.uid && R.here(R.by(w.uid)) ? { ...c, unit: w.uid } : c); }
  }
  /** 選到的目標，加上它在情報裡是哪一筆 @param {{ unit: number, contact: number, zone?: string }} t */
  function aimAt(t) { const c = R.playerSide ? sim.I.about(R.playerSide, t.unit) : null; const { contact: _, ...x } = t; return c ? { ...x, contact: c.id } : x; }
  function rampage1() {
    const r = sim.ctx.setup.rampage; if (!r) return null; let left = 0; const by = new Map();
    for (const u of S.units) { if (!R.hostile(u.side) || u.presence !== 'full') continue; if (!u.cleared) left++; const g = by.get(u.name) ?? { group: u.name, total: 0, cleared: 0, entered: 0, batch: 1, batches: 1, state: 'idle', nextSec: null, fromDeg: null }; g.total++; if (u.cleared) g.cleared++; if (u.came) g.entered++; if (u.wait) g.state = 'standby'; by.set(u.name, g); }
    const ago = S.combo.at < 0 ? Infinity : (S.step - S.combo.at) * STEP, on = ago < r.comboSec;
    return { left, combo: r.showCombo ? { count: on ? S.combo.n : 0, leftSec: on ? r.comboSec - ago : 0, ofSec: r.comboSec } : null, timeLeftSec: Math.max(0, r.failAfterSec - r.usedSec - (S.end.dueAt ?? S.step * STEP)), groups: [...by.values()] };
  }
  /** @returns {Snapshot} */
  return () => {
    V.refresh(); shots1(); intel1(); const me = S.me, u = R.by(me.unit);
    snap.step = S.step; snap.t = S.step * STEP; snap.rate = clock.rate(); snap.pausedBy = clock.pausedBy();
    player.unit = me.unit || null; player.auto = Object.keys(me.auto).filter(k => me.auto[k] && !(me.hold[k] > S.step)); player.target = me.target && aimAt(me.target); sayKeys(sim, keys);
    if (u) { player.stat = { ...u.body.aux, speed: u.body.speed, hdg: wrap(u.body.hdg), alt: u.body.pos[1], fuel: u.body.fuel, hull: u.body.hull }; }
    const bar = S.time.bar === undefined ? /** @type {any} */ (sim.ctx.setup.bar) : S.time.bar; snap.bar = bar ? { text: bar.text, args: bar.args ?? {}, ...sim.measure(bar.show), ticks: bar.ticks ?? [] } : null;
    snap.rampage = rampage1(); snap.closing = S.end.stopAt !== null && S.done.at < 0 ? { why: S.end.why, since: Math.round(S.end.stopAt / STEP) } : S.done.set >= 0 && S.done.at >= S.step ? { why: S.end.ended, since: S.done.set } : null;
    snap.areas = S.world.areas.map((/** @type {any} */ a) => ({ id: a.id, kind: a.kind, at: a.at, radiusM: a.radiusM, topM: a.topM })); snap.worldRev = S.world.rev;
    return freeze ? frozen(structuredClone(snap)) : snap;
  };
}
/** 凍起來，寫的人會丟例外 @param {any} v @returns {any} */
export function frozen(v) { if (v && typeof v === 'object' && !Object.isFrozen(v)) { if (v instanceof Map) { for (const x of v.values()) frozen(x); v.set = v.delete = v.clear = () => { throw Error('快照只能讀'); }; } else if (!ArrayBuffer.isView(v)) { Object.freeze(v); for (const x of Object.values(v)) frozen(x); } } return v; }
