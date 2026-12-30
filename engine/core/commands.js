// 命令：只下給分隊。每隊兩份：`standing`（預設）與 `order`（現在的）；`order` 做完、做不到、目標沒了又沒寫 `ifTargetGone`，就回到 `standing`。都沒有就只自衛。
// 目標跟丟只是暫時的：命令還在，先去做別的（打看得到的敵人、照預設命令走），再看到就接回來。自己這一方親眼看到它沒了，才算目標沒了。
// 這裡把命令換成 `goal`（去哪、打誰），電腦駕駛照它開；敵人在哪只讀共同情報，不看名冊。
import { bearing, wrap, flat } from './geom.js';
import { station, hunt } from './roster.js';
/** @typedef {import('../public.d.ts').Command} Command */
/** @typedef {import('./roster.js').Squad} Squad */
/** @typedef {import('./roster.js').Unit} Unit */

/** 每種命令一定要有的參數（寫成清單＝至少一個） @type {Record<string, (string | string[])[]>} */
export const KINDS = {
  goto: ['at'], 'follow-route': ['route'], follow: ['target'], patrol: ['area'], escort: ['target'], attack: ['target'], 'attack-area': [['area', 'at']], intercept: ['target'],
  'set-depth': ['depthM'], convoy: ['route'], retreat: [], withdraw: [], hold: [], launch: ['group'], unload: ['at'],
};
/** 代號登記了，還沒有單位會做 */
export const LATER = ['ram', 'clear', 'lure'];
/** 跟著別方的：在它正後方幾公尺。它自己的隊形看不到，不照它的排 */
const TAIL = { type: 'column', spacingM: 200 };
const GONE = ['next', 'standing', 'nearest', 'leave'];
/** 到了算到幾公尺內 */
const ARRIVE = /** @type {Record<string, number>} */ ({ air: 500, ship: 200, sub: 200, vehicle: 30, squad: 10, fixed: 1 });
/** 之字只寫 `true` 的：每幾秒換邊、偏多少（弧度）；預設值，4-3b 做船隊時再調 */
const ZIGZAG = { periodSec: 90, rad: Math.PI / 6 };
/** 晚幾秒算趕不上 */
const LATE_SEC = 5;
/** 去最後看到的地方看一眼：最多花直直開過去的幾倍時間，再加幾秒。繞不過去、過不了海的到時候就不去了 */
const LOOK = { times: 2, sec: 60 };
/** 一走就回不來的：目標只是跟丟的時候，不照這幾種預設命令做 */
const AWAY = ['withdraw', 'retreat'];

/** 命令能不能收；`""`＝能 @param {any} c @param {import('./roster.js').Roster} R @returns {string} */
export function why(c, R) {
  if (!c || typeof c.do !== 'string') return 'order-unknown';
  if (LATER.includes(c.do)) return 'order-not-ready';
  const need = KINDS[c.do]; if (!need) return 'order-unknown';
  const to = [c.to].flat(); if (!to.length || to.some(g => !R.squad(g))) return 'order-no-group';
  if (need.some(k => [k].flat().every(x => c[x] === undefined || c[x] === null))) return 'order-bad-param';
  if (c.ifTargetGone && !GONE.includes(c.ifTargetGone)) return 'order-bad-param';
  for (const t of [c.target, c.with, c.from, c.releaseWith === 'leader' ? null : c.releaseWith, c.do === 'launch' || c.do === 'unload' ? c.group : null].flat()) if (t && t !== 'any') try { R.ids(t); } catch { return 'order-no-target'; }
  return '';
}
/** 現在聽哪一份 @param {Squad} q @returns {any} */
export const current = q => q.order ?? (q.state === 'done' || q.state === 'failed' ? null : q.standing);

/** 位置的三種寫法：一點、`{ at }`、純海面自己帶的接點名 @param {any} x @param {any} world @returns {{ at: number[], r: number } | null} */
export function spot(x, world) {
  if (typeof x === 'string') { const a = world?.anchors?.[x]; return a ? spot(a, world) : null; }
  if (Array.isArray(x)) return typeof x[0] === 'number' ? { at: x.length === 2 ? [x[0], 0, x[1]] : x, r: 0 } : null;
  if (!x) return null;
  if (x.at) return { at: x.at.length === 2 ? [x.at[0], 0, x.at[1]] : x.at, r: x.r ?? x.radiusM ?? 0 };
  const l = x.poly ?? x.line; if (!l) return null;
  const c = [0, 0, 0]; for (const p of l) { c[0] += p[0] / l.length; c[2] += p.at(-1) / l.length; }
  return { at: c, r: Math.max(...l.map((/** @type {any} */ p) => Math.hypot(p[0] - c[0], p.at(-1) - c[2]))) };
}

/**
 * 每次電腦思考前叫：看命令走到哪、把目的地寫進 `q.goal`。
 * @param {Squad} q
 * @param {{ R: import('./roster.js').Roster, step: number, world: any, center: number[], seen: (side: string, id: number) => ArrayLike<number> | null, sure?: (side: string, id: number) => boolean, other?: (side: string, from: ArrayLike<number>) => number, course: (side: string, id: number) => number, nearest: (side: string, from: ArrayLike<number>) => number,
 *   launch?: (q: Squad, c: any) => string, unload?: (q: Squad, c: any) => 'busy' | 'done' | 'no-hold', home?: (u: Unit) => Unit | null, knows?: (side: string, u: Unit) => boolean, near?: (q: Squad, u: Unit, p: { at: number[], r: number }) => boolean, loading?: (q: Squad) => boolean,
 *   say: (q: Squad, state: 'active' | 'done' | 'late' | 'failed', why: string) => void, vmax: (u: Unit) => number }} x `seen`＝這一方情報裡那個單位在哪，看不到是 null；`sure`＝看得出來是它那一種，不是只有一個光點（沒給＝都是）；`other`＝最近的、認得出是敵人的，沒有是 0（沒給＝沒有）；`knows`＝它沒了，這一方知不知道（沒給＝都知道）；`course`＝情報裡它往哪走，看不出來是 NaN；`nearest`＝最近的敵人編號，沒有是 0；`launch`、`unload`、`home`、`near`、`loading`＝搭載（`hold.js`）；`loading`＝這一隊還有人正在放出來，帶頭的先到也不算整隊到了
 */
export function drive(q, x) {
  const { R } = x, me = q.members.map(R.by).find(R.able), g = q.goal;
  if (!me) return; const pos = me.body.pos;
  /** 別方的這一個還算不算目標：真的沒了，還要這一方看到了才算數 */
  const hunted = (/** @type {Unit} */ u) => (u.left === null && !u.cleared && u.body.life !== 'dying' && u.body.life !== 'gone') || x.knows?.(q.side, u) === false;
  /** 看得出來是它，不是只有一個光點 @param {number} id */
  const sure = id => x.sure?.(q.side, id) ?? true;
  // 放在一邊的命令：又看到目標，或知道它沒了，就接回來
  if (q.aside) { const { order, saw } = q.aside, l = R.ids(order.target).filter(i => hunted(R.by(i))); if (!l.length || l.some(i => x.seen(q.side, i) && (!saw || sure(i)))) { q.order = order; q.aside = null; q.state = 'active'; } }
  const c = current(q), near = ARRIVE[me.cls] ?? 200;
  const at = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ py = g.y) => { g.x = px; g.z = pz; g.y = py; };
  const reset = () => { g.kind = 'none'; g.target = 0; g.part = ''; g.away = false; g.hdg = NaN; g.speed = NaN; g.r = 0; };
  /** 這份做完了 @param {'done' | 'failed'} state @param {string} why2 */
  const finish = (state, why2) => { x.say(q, state, why2); if (q.order) { q.order = null; q.state = 'active'; } else q.state = state; q.leg = 0; q.fired = 0; q.since = x.step; q.hunt = hunt(); reset(); at(pos[0], pos[2], pos[1]); };
  if (!c) { if (g.kind !== 'self') { reset(); g.kind = 'self'; at(pos[0], pos[2], pos[1]); } return; }
  if (g.kind !== c.do) { reset(); g.kind = c.do; g.y = c.alt ?? pos[1]; }
  g.speed = c.speed ?? NaN;
  const reach = (/** @type {ArrayLike<number>} */ p) => flat(pos, p) <= near;
  const arrive = (/** @type {ArrayLike<number>} */ p) => {
    if (c.arriveAt == null) return;
    const left = c.arriveAt - x.step / 60, v = x.vmax(me), d = flat(pos, p);
    g.speed = left > 0 ? Math.min(v, Math.max(0.7 * v, d / left)) : v;
    if (q.state === 'active' && d / v > left + LATE_SEC) { q.state = 'late'; x.say(q, 'late', 'too-far'); }
  };
  /** 看到目標了，記住在哪裡。只有一個光點、還看不出是不是它的：從來沒認出過它就先過去看；認出過的不算，回 `false` @param {number} id @param {ArrayLike<number>} p */
  const found = (id, p) => { const h = q.hunt; if (!sure(id)) { if (!h.saw) h.by = -1; return !h.saw; } h.by = -1; h.saw = true; h.been = false; h.x = p[0]; h.z = p[2]; return true; };
  /**
   * 看不到目標。先後：看到過又跟丟、手上有別的敵人就先打；沒有就去最後看到的地方（從來沒看到過的，去它開場的位置）看一眼；看過了、去不了，就照預設命令走；沒有預設命令的，去看看不出是誰的光點，也沒有就留在那裡
   * @param {Unit} u 命令說的那一個 @param {boolean} fight 是不是打人的命令 @param {number} blip 看不出是不是它的光點，沒有是 0
   */
  const lost = (u, fight, blip) => {
    const h = q.hunt, o = fight && (h.saw || h.been) ? x.other?.(q.side, pos) ?? 0 : 0, p = o ? x.seen(q.side, o) : null; g.target = 0; g.part = ''; g.r = 0;
    if (p) { g.target = o; h.by = -1; at(p[0], p[2], me.cls === 'air' ? Math.max(pos[1], p[1]) : pos[1]); return; }
    if (!h.saw && !h.been) { h.x = u.at[0]; h.z = u.at[2]; }
    if (!h.been) {
      const d = flat(pos, [h.x, 0, h.z]), v = Math.max(0.1, c.speed ?? x.vmax(me) * (c.speedFrac ?? 1)); if (h.by < 0) h.by = x.step + Math.round((d / v * LOOK.times + LOOK.sec) * 60);
      if (d > near && x.step < h.by && me.cls !== 'fixed') { at(h.x, h.z); return; }
      h.been = true; if (d > near && me.cls !== 'air') { h.x = pos[0]; h.z = pos[2]; }                  // 到不了的留在現在這裡
    }
    if (q.order && q.standing && !AWAY.includes(q.standing.do)) { q.aside = { order: q.order, saw: h.saw }; q.order = null; q.state = 'active'; reset(); drive(q, x); return; }
    const b = blip ? x.seen(q.side, blip) : null; if (b) { if (fight) g.target = blip; at(b[0], b[2]); } else at(h.x, h.z);
  };
  /** 換了目標，舊的位置就不算了 */
  const chase = () => { const of = [c.target].flat().join(); if (q.hunt.of !== of) { q.hunt = hunt(); q.hunt.of = of; } };
  /** 往右、往後幾公尺，換成往東、往南 @param {number} h 帶頭的航向 @param {readonly number[]} o */
  const beside = (h, [right, back]) => { const s = Math.sin(h), k = Math.cos(h); return [k * right - s * back, s * right + k * back]; };
  /** 也跟著這一隊、排在我前面的有幾個：沒寫 `slot` 的照分隊先後一隊接一隊往後排，不會疊在一起；圍成圓陣的不排隊 @param {Squad} l */
  const ahead = l => { let k = 0; for (const s of R.squads) { if (s.index >= q.index) break; const o = current(s); if (s === l || s.side !== q.side || !o || (o.do !== 'follow' && o.do !== 'escort') || o.slot !== undefined || s.more?.formation?.type === 'ring' || !s.members.some(i => R.able(R.by(i)))) continue; if (R.squads[R.ids(o.target).map(R.by).find(u => R.relation(q.side, u.side) === 'ally' && R.able(u))?.group ?? -1] === l) k += s.members.length; } return k; };
  switch (c.do) {
    case 'goto': { const p = spot(c.at, x.world); if (!p) return finish('failed', 'no-place'); at(p.at[0], p.at[2], c.alt ?? p.at[1]); g.hdg = c.hdg ?? NaN; arrive(p.at); if (reach(p.at) && !x.loading?.(q)) finish('done', 'arrived'); return; }
    case 'follow-route': case 'convoy': {
      if (c.do === 'convoy' && c.scatterWhen !== 'never' && q.members.filter(i => (c.scatterWhen === 'lost2' ? !R.able(R.by(i)) : R.by(i).last)).length >= (c.scatterWhen === 'lost2' ? 2 : 1)) { g.away = true; at(pos[0], pos[2]); return; }
      const l = c.route, p = l[q.leg]; if (!p) return finish('done', 'arrived');
      const to = spot(p, x.world); if (!to) return finish('failed', 'no-place');
      at(to.at[0], to.at[2], c.alt ?? (p.length === 3 ? to.at[1] : pos[1]));
      if (c.zigzag) { const Z = c.zigzag === true ? ZIGZAG : c.zigzag, turn = Math.floor(x.step / 60 / Z.periodSec) % 2 ? -1 : 1, b = bearing(pos[0], pos[2], g.x, g.z) + turn * Z.rad, d = Math.max(near * 2, flat(pos, to.at)); at(pos[0] + Math.sin(b) * d, pos[2] - Math.cos(b) * d); }
      if (reach(to.at) && (c.loop || q.leg < l.length - 1 || !x.loading?.(q))) { q.leg++; if (q.leg >= l.length) { if (c.loop) q.leg = 0; else finish('done', 'arrived'); } }
      return;
    }
    case 'patrol': {
      const p = spot(c.area, x.world); if (!p) return finish('failed', 'no-place');
      const r = Math.max(p.r * 0.7, near * 2), a = q.leg * Math.PI / 2, t = [p.at[0] + Math.sin(a) * r, 0, p.at[2] - Math.cos(a) * r]; at(t[0], t[2], c.alt ?? pos[1]); if (reach(t)) q.leg = (q.leg + 1) % 4;
      return;
    }
    case 'follow': case 'escort': {
      const all = R.ids(c.target).map(R.by), own = all.find(u => R.relation(q.side, u.side) === 'ally' && R.able(u)), live = all.filter(u => R.relation(q.side, u.side) !== 'ally' && hunted(u)); g.r = c.maxM ?? 0;
      if (own) {
        const p = own.body.pos, l = R.squads[own.group], n = l.members.length, f = l.more?.formation, y = me.cls === 'air' ? p[1] : pos[1]; g.hdg = own.body.hdg;
        // 自己排圓陣的：圍著他們，目的地是他們的正中間
        if (q.more?.formation?.type === 'ring') { let k = 0, sx = 0, sz = 0; for (const u of all) if (R.relation(q.side, u.side) === 'ally' && R.able(u)) { k++; sx += u.body.pos[0]; sz += u.body.pos[2]; } at(sx / k, sz / k, y); return; }
        const [r1, b1] = station(f, Math.max(c.slot ?? n + ahead(l), n), n), [r0, b0] = station(f, l.members.indexOf(own.id), n), o = beside(own.body.hdg, [r1 - r0, b1 - b0]); at(p[0] + o[0], p[2] + o[1], y); return;
      }
      if (!live.length) return gone();
      // 不是自己人的：在哪、往哪走只有情報知道；還沒看到就往它開場的位置去找，和 attack 一樣
      chase(); const there = live.filter(u => x.seen(q.side, u.id)), seen = there.find(u => sure(u.id)) ?? there[0], p = seen ? x.seen(q.side, seen.id) : null; if (!seen || !p || !found(seen.id, p)) return lost(live[0], false, p ? seen.id : 0);
      const h = x.course(q.side, seen.id), o = Number.isNaN(h) ? [0, 0] : beside(h, station(TAIL, 1)); at(p[0] + o[0], p[2] + o[1], me.cls === 'air' ? p[1] : pos[1]); g.hdg = h; return;
    }
    case 'attack': case 'intercept': {
      const all = c.target === 'any' ? null : R.ids(c.target), live = all?.filter(i => hunted(R.by(i)));
      if (live && !live.length) return gone();
      let best = 0, d = Infinity; g.part = c.part ?? '';
      if (!live) best = x.nearest(q.side, pos); else { const l = live.filter(i => x.seen(q.side, i)), s = l.filter(sure); for (const i of s.length ? s : l) { const p = /** @type {ArrayLike<number>} */ (x.seen(q.side, i)); if (flat(pos, p) < d) { d = flat(pos, p); best = i; } } }
      g.target = best; const p = best ? x.seen(q.side, best) : null; if (live) { chase(); if (!p || !found(best, p)) return lost(R.by(live[0]), true, best); }
      if (p) at(p[0], p[2], me.cls === 'air' ? c.releaseAltM ?? Math.max(pos[1], p[1]) : pos[1]); else at(x.center[0], x.center[2]);
      g.r = c.releaseM ?? 0; if (p) arrive(p); return;
    }
    case 'attack-area': {
      const p = spot(c.at ?? c.area, x.world); if (!p) return finish('failed', 'no-place');
      const b = bearing(pos[0], pos[2], p.at[0], p.at[2]), m = (c.creep ?? 0) * (x.step - q.since) / 60; at(p.at[0] + Math.sin(b) * m, p.at[2] - Math.cos(b) * m, p.at[1]); g.r = p.r; arrive(p.at);
      if (c.rounds != null && q.fired >= c.rounds) finish('done', 'fired'); return;
    }
    case 'set-depth': g.x = pos[0] + Math.sin(me.body.hdg) * 1000; g.z = pos[2] - Math.cos(me.body.hdg) * 1000; g.y = -c.depthM; if (Math.abs(pos[1] + c.depthM) < 3) finish('done', 'arrived'); return;
    case 'retreat': case 'withdraw': {
      if (q.members.every(i => R.by(i).left !== null || !R.here(R.by(i)))) return finish('done', 'left');
      // 從船上放出來的，撤退是回船上，不是離場
      const back = c.do === 'withdraw' && !c.via ? x.home?.(me) : null; if (back) { g.away = false; at(back.body.pos[0], back.body.pos[2], me.cls === 'air' ? Math.max(150, back.body.box.hi[1] + 100) : pos[1]); g.hdg = NaN; return; }
      const via = spot(c.via, x.world); g.away = true;
      if (via && !reach(via.at)) { at(via.at[0], via.at[2]); return; }
      const e = c.from ? R.ids(c.from).map(i => x.seen(q.side, i)).find(p => p) : c.do === 'retreat' ? (n => n ? x.seen(q.side, n) : null)(x.nearest(q.side, pos)) : null, f = e ?? x.center;
      let b = flat(pos, f) < 1 ? me.body.hdg : bearing(f[0], f[2], pos[0], pos[2]); if (!Number.isNaN(g.hdg) && Math.abs(wrap(b - g.hdg)) < 0.05) b = g.hdg; g.hdg = b;
      at(pos[0] + Math.sin(b) * 20000, pos[2] - Math.cos(b) * 20000); return;
    }
    case 'hold': { const p = spot(c.at, x.world); if (p) at(p.at[0], p.at[2], p.at[1] || pos[1]); g.r = c.radiusM ?? 0; return; }
    // 寫在分隊開場命令裡的：放完就回到預設。玩家、時間表下的不走這裡，見 `battle.js` 的 `order()`
    case 'launch': { const w = x.launch?.(q, c) ?? 'no-hold'; if (w) return finish('failed', w); if (q.order) { q.order = null; q.state = 'active'; } else q.state = 'done'; reset(); return; }
    case 'unload': {
      const p = spot(c.at, x.world); if (!p) return finish('failed', 'no-place'); at(p.at[0], p.at[2]); g.hdg = c.hdg ?? NaN; if (x.near?.(q, me, p)) g.speed = 0;                // 到了就停船
      const w = x.unload?.(q, c) ?? 'no-hold'; if (w !== 'busy') finish(w === 'done' ? 'done' : 'failed', w === 'done' ? 'unloaded' : w); return;
    }
    default: return finish('failed', 'order-not-ready');
  }
  /** 目標沒了 */
  function gone() {
    const next = c.ifTargetGone;
    if (!next || next === 'standing') return finish('done', 'target-gone');
    if (next === 'leave') { q.order = { to: q.id, do: 'withdraw' }; q.state = 'active'; reset(); x.say(q, 'done', 'target-gone'); return; }
    // next＝同類的下一隊；nearest＝最近的敵人
    const was = R.by(R.ids(c.target)[0])?.cls, other = next === 'next' ? R.squads.find(s => R.relation(q.side, s.side) === 'enemy' && s.members.some(i => R.by(i).cls === was && !R.ids(c.target).includes(i) && R.by(i).entered && hunted(R.by(i)))) : null;
    const n = next === 'nearest' ? x.nearest(q.side, pos) : 0, to = other?.id ?? (n ? R.by(n).name : null);
    if (!to) return finish('done', 'target-gone');
    q.order = { ...c, target: to }; g.target = 0; q.state = 'active';
  }
}
/** 收下一份命令：每隊各抄一份 @param {Command} c @param {import('./roster.js').Roster} R @param {number} step @param {(q: Squad, state: 'active', why: string) => void} say */
export function give(c, R, step, say) {
  for (const id of [c.to].flat()) { const q = /** @type {Squad} */ (R.squad(/** @type {string} */ (id))); q.order = { ...structuredClone(c), to: q.id }; q.aside = null; q.hunt = hunt(); q.state = 'active'; q.leg = 0; q.fired = 0; q.since = step; q.goal.kind = 'none'; q.goal.hdg = NaN; say(q, 'active', 'given'); }
}
