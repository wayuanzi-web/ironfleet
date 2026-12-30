// 命令：只下給分隊。每隊兩份：`standing`（預設）與 `order`（現在的）；`order` 做完、做不到、目標沒了又沒寫 `ifTargetGone`，就回到 `standing`。都沒有就只自衛。
// 目標跟丟只是暫時的：命令還在，先去做別的（打看得到的敵人、打下一隊、照預設命令走），再看到就接回來。自己這一方看清楚它沒了，才算目標沒了。先後寫在 `engine/sense/README.md`。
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
/** 去看一眼〔預設值〕：最多花直直開過去的 `times` 倍時間，再加 `sec` 秒，繞不過去、過不了海的到時候就不去了。看得清那裡（離它不到看得到的距離的 `within`）滿 `stay` 秒，就算看過了。說不準的地方最多記 `keep` 個。
 * 還沒去它該在的地方看過以前，長得像的最多先看 `alike` 個；先打別的最多 `fight` 秒，就要去看一眼（看過了以後不限） */
export const LOOK = { times: 2, sec: 60, within: 0.3, stay: 10, keep: 4, alike: 3, fight: 180 };
/** 每秒跑不到這麼多公尺的，算不能動 */
const PACE = 1;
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

/** 重新開始：忘掉找到哪、放一邊的、看不出名堂的 @param {Squad} q @param {number} step */
export function anew(q, step) { q.aside = null; q.rest = null; q.hunt = hunt(); q.no = []; q.eye = { id: 0, by: -1, shots: 0 }; q.state = 'active'; q.leg = 0; q.fired = 0; q.since = step; q.goal.kind = 'none'; q.goal.hdg = NaN; }

/** 情報裡最像的那一筆：編號；`grade` 0 說得準是它、1 種類對得上、2 只有一個光點；`clear`＝認得出是敵人 @typedef {{ id: number, grade: number, clear: boolean }} Look */
/**
 * 每次電腦思考前叫：看命令走到哪、把目的地寫進 `q.goal`。
 * @param {Squad} q
 * @param {{ R: import('./roster.js').Roster, step: number, world: any, center: number[], seen: (side: string, id: number) => ArrayLike<number> | null, about?: (side: string, id: number) => Look | null, still?: (side: string, contact: number, ids: readonly number[]) => { pos: ArrayLike<number>, grade: number, level: number, dead: boolean } | null, other?: (side: string, from: ArrayLike<number>) => number, course: (side: string, id: number) => number, nearest: (side: string, from: ArrayLike<number>) => number,
 *   launch?: (q: Squad, c: any) => string, unload?: (q: Squad, c: any) => 'busy' | 'done' | 'no-hold', home?: (u: Unit) => Unit | null, knows?: (side: string, u: Unit) => boolean, vague?: (side: string, u: Unit) => boolean, open?: (s: Squad) => boolean, views?: (u: Unit, x: number, z: number, part: number) => boolean, near?: (q: Squad, u: Unit, p: { at: number[], r: number }) => boolean, loading?: (q: Squad) => boolean,
 *   say: (q: Squad, state: 'active' | 'done' | 'late' | 'failed', why: string) => void, vmax: (u: Unit) => number }} x `seen`＝這一方情報裡那個單位在哪，看不到是 null；`about`＝那一筆是什麼（沒給＝都說得準）；`still`＝這個情報編號還在不在、還像不像那幾個；`other`＝最近的、認得出是敵人的，沒有是 0（沒給＝沒有）；`knows`＝這一方以為它沒了嗎（沒給＝照真的）；`vague`＝只知道那一隊少了一個；`open`＝開打前就知道在場上的（沒給＝進場了就算）；`views`＝看得清那裡嗎；`course`＝情報裡它往哪走，看不出來是 NaN；`nearest`＝最近的敵人編號，沒有是 0；`launch`、`unload`、`home`、`near`、`loading`＝搭載（`hold.js`）；`loading`＝這一隊還有人正在放出來，帶頭的先到也不算整隊到了
 * @param {number} [deep] 這一次換過幾次命令
 */
export function drive(q, x, deep = 0) {
  const { R } = x, me = q.members.map(R.by).find(R.able), g = q.goal;
  if (!me) return; const pos = me.body.pos;
  /** 別方的這一個還算不算目標：照這一方以為的 */
  const hunted = (/** @type {Unit} */ u) => x.knows ? !x.knows(q.side, u) : u.left === null && !u.cleared && u.body.life !== 'dying' && u.body.life !== 'gone';
  /** 情報裡最像這幾個的：先挑說得準的，再挑近的 @param {readonly number[]} ids */
  const choose = ids => {
    let b = /** @type {{ id: number, p: ArrayLike<number>, k: Look } | null} */ (null), d = Infinity;
    for (const id of ids) { const p = x.seen(q.side, id); if (!p) continue; const k = x.about?.(q.side, id) ?? { id, grade: 0, clear: true }, m = flat(pos, p); if (given(k.id) || (k.grade === 1 && full(k.id)) || (b && (k.grade > b.k.grade || (k.grade === b.k.grade && m >= d)))) continue; b = { id, p, k }; d = m; } return b;
  };
  /** 長得像的看夠了：先去它該在的地方，不要一艘一艘看下去、看不完 @param {number} id */
  const full = id => !q.hunt.been && q.hunt.alike.length >= LOOK.alike && !q.hunt.alike.includes(id);
  /** 看不出名堂、不再理它的 @param {number} id */
  const given = id => q.no.some(n => n.id === id);
  const near = ARRIVE[me.cls] ?? 200;
  const at = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ py = g.y) => { g.x = px; g.z = pz; g.y = py; };
  const reset = () => { g.kind = 'none'; g.target = 0; g.part = ''; g.away = false; g.hdg = NaN; g.speed = NaN; g.r = 0; };

  // ── 放一邊、換回來。計數各記各的，不混在一起
  /** @returns {import('./roster.js').Progress} */
  const progress = () => ({ leg: q.leg, fired: q.fired, ran: x.step - q.since, state: q.state });
  const resume = (/** @type {import('./roster.js').Progress} */ r) => { q.leg = r.leg; q.fired = r.fired; q.since = x.step - r.ran; q.state = r.state; q.eye.id = 0; reset(); };
  const ZERO = /** @type {import('./roster.js').Progress} */ ({ leg: 0, fired: 0, ran: 0, state: 'active' });
  /** 先照預設命令走 */
  const rest = () => { q.aside = { why: 'rest', order: q.order, hunt: q.hunt, tried: [], ...progress() }; q.order = null; q.hunt = hunt(); resume(q.rest ?? ZERO); };
  /** 接回放一邊的那一份 */
  const back = () => { const a = q.aside; if (!a) return; if (a.why === 'rest') q.rest = progress(); q.order = a.order; q.hunt = a.hunt; q.aside = null; resume(a); };
  const again = () => { if (deep < 3) drive(q, x, deep + 1); };
  const fights = (/** @type {any} */ c) => c.do === 'attack' || c.do === 'intercept';
  /** 有預設命令可以做，而且還沒做完；一走就回不來的不算 @param {any} order */
  const usable = order => !!order && !!q.standing && !AWAY.includes(q.standing.do) && q.rest?.state !== 'done' && q.rest?.state !== 'failed';
  /** 這幾個單位是哪幾隊 @param {any} t */
  const squadsOf = t => [...new Set(R.ids(t).map(i => R.squads[R.by(i).group].id))];
  /** 同一類的下一隊：開打前就知道在場上的，或現在認得出來的。別隊什麼時候進場，沒看到就不知道 @param {any} c @param {readonly string[]} tried */
  const nextSquad = (c, tried) => { if (c.target === 'any') return undefined; const ids = R.ids(c.target), was = R.by(ids[0])?.cls; return R.squads.find(s => R.relation(q.side, s.side) === 'enemy' && !tried.includes(s.id) && s.members.some(i => { const u = R.by(i); return u.cls === was && !ids.includes(i) && hunted(u) && (x.open ? x.open(s) || (!!x.seen(q.side, i) && x.about?.(q.side, i)?.grade === 0) : u.entered); })); };
  /** 先去打下一隊，原來的放一邊；都找過了就從頭再找一輪。沒有下一隊回 `false` @param {any} c */
  const nextUp = c => {
    const a = q.aside?.why === 'next' ? q.aside : null, base = a ? a.order ?? q.standing : c; if ((q.aside && !a) || (c.ifTargetGone !== 'next' && !a && usable(q.order))) return false;
    const tried = [...a?.tried ?? [], ...squadsOf(c.target)], to = nextSquad(base, tried); if (!to && !a) return false;
    if (to) { if (a) a.tried = tried; else q.aside = { why: 'next', order: q.order, hunt: q.hunt, tried, ...progress() }; q.order = { ...base, to: q.id, target: to.id }; const close = q.hunt.close; q.hunt = { ...hunt(), of: to.id, close }; resume(ZERO); return true; }
    back(); if (usable(q.order)) rest(); else { q.hunt.been = false; q.hunt.brawl = -1; q.hunt.close = true; } return true;
  };
  // 放在一邊的命令：又看到目標，或以為它沒了，就接回來。正在打下一隊的，要說得準是原來那一個才接
  if (q.no.length) q.no = q.no.filter(n => { const c = x.still?.(q.side, n.id, []); return !!c && c.level <= n.level; });
  if (q.aside) {
    const a = q.aside, o = a.order ?? q.standing, l = o.target === 'any' ? null : R.ids(o.target).filter(i => hunted(R.by(i)));
    if (l && !l.length && a.why === 'next' && o.ifTargetGone === 'next') q.aside = null;
    else { const s = l && choose(l); if (l ? !l.length || (s && (a.why === 'rest' || s.k.grade === 0)) : x.nearest(q.side, pos)) back(); }
  }
  // 預設的做完了、還有別隊可以打：回去接著找
  if (!current(q) && q.aside && fights(q.aside.order) && nextSquad(q.aside.order, squadsOf(q.aside.order.target))) back();
  const c = current(q);
  /** 這份做完了 @param {'done' | 'failed'} state @param {string} why2 */
  const finish = (state, why2) => { x.say(q, state, why2); if (q.order) { q.order = null; q.aside = null; q.rest = null; q.state = 'active'; } else q.state = state; q.leg = 0; q.fired = 0; q.since = x.step; q.hunt = hunt(); reset(); at(pos[0], pos[2], pos[1]); };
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

  // ── 找目標
  const pace = c.speed ?? x.vmax(me) * (c.speedFrac ?? 1), stuck = me.cls === 'fixed' || pace < PACE;
  /** 去那裡最多花幾步 @param {number} d */
  const limit = d => Math.round(((stuck ? 0 : d / pace * LOOK.times) + LOOK.sec) * 60);
  /** 去看一個地方；`false`＝看過了，或去不了 @param {number} px @param {number} pz */
  const visit = (px, pz) => {
    const h = q.hunt, d = flat(pos, [px, 0, pz]); if (stuck) return false; if (h.by < 0) h.by = x.step + limit(d); if (h.from < 0 && (d <= near || (!h.close && x.views?.(me, px, pz, LOOK.within)))) h.from = x.step;
    if (x.step >= h.by || (h.from >= 0 && x.step - h.from >= LOOK.stay * 60)) { h.by = h.from = -1; return false; } at(px, pz); return true;
  };
  /** 去哪一個開場的位置找：第一個還在的。只知道那一隊少了一個、說不出是哪一個的，照樣算 @param {readonly number[]} l 那一隊 @param {readonly number[]} live 還在的 */
  const origin = (l, live) => R.by(l.find(i => live.includes(i) || x.vague?.(q.side, R.by(i))) ?? live[0]);
  /** 打任何敵人、可是誰都沒看到：先去戰場中心，再把開打前就知道的敵人開場的位置一個一個看過去，看完從頭再來 */
  const sweep = () => {
    const h = q.hunt, foes = stuck ? [] : R.squads.filter(s => R.relation(q.side, s.side) === 'enemy' && (x.open ? x.open(s) : R.by(s.members[0]).entered) && s.members.some(i => hunted(R.by(i))));
    for (let n = foes.length + 1; n--;) { const s = foes.find(s => s.index === h.turn), p = s ? origin(s.members, s.members.filter(i => hunted(R.by(i)))).at : x.center; if (visit(p[0], p[2])) return; h.turn = foes.find(s => s.index > h.turn)?.index ?? -1; if (h.turn < 0) h.close = true; }
    at(x.center[0], x.center[2]);
  };
  /** 說不準是不是它的，過去看：看太久、又沒在打它的就不看了 @param {Look} k @param {ArrayLike<number>} p */
  const patient = (k, p) => {
    if (given(k.id)) return false; const e = q.eye; if (e.id !== k.id || q.fired !== e.shots) { e.id = k.id; e.shots = q.fired; e.by = x.step + limit(flat(pos, p)); }
    if (x.step < e.by && (!stuck || k.clear)) return true; q.no.push({ id: k.id, level: x.still?.(q.side, k.id, [])?.level ?? 0 }); return false;
  };
  /** 看到了，記住在哪裡。說不準的另外記，不蓋掉說得準的 @param {{ p: ArrayLike<number>, k: Look }} s */
  const found = ({ p, k }) => {
    const h = q.hunt; h.by = h.from = -1; if (!k.grade) { h.saw = true; h.been = h.close = false; h.brawl = -1; h.x = p[0]; h.z = p[2]; h.spots.length = h.alike.length = 0; return; }
    if (!h.been && !h.alike.includes(k.id)) h.alike.push(k.id);
    h.spots = [{ id: k.id, x: p[0], z: p[2], dead: false }, ...h.spots.filter(s => s.id !== k.id)].slice(0, LOOK.keep);
  };
  /**
   * 看不到目標。先後：①看到過又跟丟、手邊有別的敵人就先打 ②去最後看到的地方看一眼（從來沒看到過的，去它開場的位置） ③去看看不出是誰的光點，一個看一次 ④打下一隊 ⑤照預設命令走 ⑥留在那裡
   * @param {readonly number[]} live 命令說的那幾個 @param {boolean} fight 是不是打人的命令 @param {{ id: number, p: ArrayLike<number>, k: Look } | null} blip 看不出是不是它的光點
   */
  const lost = (live, fight, blip) => {
    const h = q.hunt, next = q.aside?.why === 'next'; g.target = 0; g.part = ''; g.r = 0;
    // 說不準的那幾個：認出是別的、看太久放棄的就劃掉；看著它沉、已經不見了的，沒有東西可以看
    h.spots = h.spots.filter(s => { if (given(s.id)) return false; const n = x.still?.(q.side, s.id, live); if (!n) return !s.dead; s.x = n.pos[0]; s.z = n.pos[2]; s.dead = n.dead; return n.grade >= 0; });
    /** 有別的敵人就先打它。還沒去看過的有時限，不然打不沉的會把它絆在這裡，真的目標沒人找 */
    const other = () => { const o = fight ? x.other?.(q.side, pos) ?? 0 : 0, p = o ? x.seen(q.side, o) : null; if (!p) return false; if (!h.been && !stuck && !next) { if (h.brawl < 0) h.brawl = x.step; if (x.step - h.brawl >= LOOK.fight * 60) return false; } g.target = o; h.by = h.from = -1; at(p[0], p[2], me.cls === 'air' ? Math.max(pos[1], p[1]) : pos[1]); return true; };
    if ((h.saw || h.been || h.spots.length || next) && other()) return;
    while (h.spots.length) { if (visit(h.spots[0].x, h.spots[0].z)) return; h.spots.shift(); }
    if (!h.been) {
      if (!h.saw) { const u = origin(R.squads[R.by(live[0]).group].members, live); h.x = u.at[0]; h.z = u.at[2]; }
      const late = h.by >= 0 && x.step >= h.by; if (visit(h.x, h.z)) return;
      h.been = true; h.alike.length = 0; if ((late || stuck) && me.cls !== 'air' && flat(pos, [h.x, 0, h.z]) > near) { h.x = pos[0]; h.z = pos[2]; }                  // 到不了的留在現在這裡
      if (other()) return;
    }
    if (blip && (stuck || patient(blip.k, blip.p))) { if (fight) g.target = blip.id; at(blip.p[0], blip.p[2]); return; }
    if (fight && !stuck && nextUp(c)) return again();
    if (!q.aside && usable(q.order)) { rest(); return again(); }
    if (fight && !stuck && q.aside && fights(q.aside.order) && nextSquad(q.aside.order, squadsOf(q.aside.order.target))) { q.state = 'done'; back(); return again(); }   // 預設的也找不到，回去打下一隊
    at(h.x, h.z);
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
      chase(); const ids = live.map(u => u.id), seen = choose(ids); if (!seen || seen.k.grade === 2 || (seen.k.grade === 1 && !patient(seen.k, seen.p))) return lost(ids, false, seen?.k.grade === 2 ? seen : null); found(seen); const p = seen.p;
      const h = x.course(q.side, seen.id), o = Number.isNaN(h) ? [0, 0] : beside(h, station(TAIL, 1)); at(p[0] + o[0], p[2] + o[1], me.cls === 'air' ? p[1] : pos[1]); g.hdg = h; return;
    }
    case 'attack': case 'intercept': {
      const all = c.target === 'any' ? null : R.ids(c.target), live = all?.filter(i => hunted(R.by(i)));
      if (live && !live.length) return gone();
      g.part = c.part ?? ''; let best = 0, p = /** @type {ArrayLike<number> | null} */ (null);
      chase(); if (live) {
        const s = choose(live); if (!s || s.k.grade === 2 || ((s.k.grade === 1 || stuck) && !patient(s.k, s.p))) return lost(live, true, s?.k.grade === 2 ? s : null); found(s); best = s.id; p = s.p;
      } else {
        // 打任何敵人：先打認得出來的；看不出是誰的過去看，一個看一次
        best = x.other?.(q.side, pos) || x.nearest(q.side, pos); p = best ? x.seen(q.side, best) : null; const k = p && x.about?.(q.side, best); if (k && p && !k.clear && !stuck && !patient(k, p)) { best = 0; p = null; }
        if (!best && c.ifTargetGone === 'nearest' && !q.aside && usable(q.order)) { rest(); return again(); }
      }
      g.target = best; if (p) { q.hunt.by = q.hunt.from = -1; q.hunt.close = false; }
      if (p) at(p[0], p[2], me.cls === 'air' ? c.releaseAltM ?? Math.max(pos[1], p[1]) : pos[1]); else sweep();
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
    const how = c.ifTargetGone;
    if (how === 'leave') { q.aside = null; q.order = { to: q.id, do: 'withdraw' }; q.state = 'active'; reset(); x.say(q, 'done', 'target-gone'); return; }
    if (q.aside?.why === 'next') { nextUp(c); return; }                      // 先打的這一隊沒了，原來的還在
    if (!how || how === 'standing') return finish('done', 'target-gone');
    // next＝同類的下一隊；nearest＝最近的敵人，不記是哪一隊
    const to = how === 'next' ? nextSquad(c, squadsOf(c.target))?.id : x.nearest(q.side, pos) ? 'any' : null; if (!to) return finish('done', 'target-gone');
    q.order = { ...c, target: to }; g.target = 0; q.state = 'active';
  }
}
/** 收下一份命令：每隊各抄一份 @param {Command} c @param {import('./roster.js').Roster} R @param {number} step @param {(q: Squad, state: 'active', why: string) => void} say */
export function give(c, R, step, say) {
  for (const id of [c.to].flat()) { const q = /** @type {Squad} */ (R.squad(/** @type {string} */ (id))); q.order = { ...structuredClone(c), to: q.id }; anew(q, step); say(q, 'active', 'given'); }
}
