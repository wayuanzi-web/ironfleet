// 搭載：航母放飛機、登陸艦放車、母機放子機是同一套。有幾個、照什麼順序、多久一個、前面卡住後面能不能走，全部是兵器表的 `carries`；差別只在資料。
// 被載的每一個都是名冊上的正式單位，還沒放出來就不進場、不佔名額、不花模擬時間。每一格走這幾個樣子：
// `stowed` 收著 → `prep` 整備 → `queued` 排隊 → `leaving` 正在出去 → `out` 在外面 → `returning` 正在收 → `stowed`；`lost`＝沒了。
import { hullGap, flat, turn } from './geom.js';
import { slotOf, station } from './roster.js';
import { spot } from './commands.js';
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Squad} Squad */
/** 兵器表的一筆〔搭載〕 @typedef {{ what: string, count: number, order?: 'fifo' | 'lifo', parallel?: number, intervalSec: number, prepSec?: number, clearSec?: number | null, exit: 'deck' | 'catapult' | 'ramp' | 'drop', blocking?: boolean }} Carry */
/** `at`＝到第幾步進下一個樣子（`prep`、`returning`）；`jam`＝第幾步開始卡住，沒卡是 -1；`moved`＝最後一次在動；`ask`＝哪一次叫的 @typedef {{ unit: number, state: 'stowed' | 'prep' | 'queued' | 'leaving' | 'out' | 'returning' | 'lost', at: number, jam: number, moved: number, ask: number }} Item */
/** 要存的 @typedef {ReturnType<typeof beginHold>} HoldState */

const SEC = 60;
/** 離開外殼幾公尺算出去了；停著不動幾步算陷住；多近算回到家（飛機、其他） */
const OUT_M = 2, STUCK = 5 * SEC, HOME = { air: 400, other: 60 };
/** 停飛多久，還沒放出來的就算清掉〔預設值〕；修不好的當場算。恢復滿幾秒才算恢復 */
const SHUT = 60 * SEC, FINE = 10 * SEC;
/** 甲板斜幾度以上不能放 */
const HEEL = 8 * Math.PI / 180;
/** 跳板要離卸載點多近 */
const LAND_M = 30;
/** 擱淺在卸載點幾公尺內也算到了；船速幾公尺／秒以下才放跳板 */
const AGROUND_M = 500, STILL = 1;
/** 沒有命令的車開到船頭前面幾公尺 */
const AHEAD_M = 60;
/** 每幾步看一次機庫的樣子、叫的放完了沒 */
const TELL = 6;
const FLY = new Set(['deck', 'catapult']), LEFT = new Set(['prep', 'queued', 'leaving']), ABOARD = new Set(['stowed', 'prep', 'queued', 'returning']);

export const beginHold = () => ({ /** 每一艘一筆 */ list: /** @type {{ by: number, bays: { items: Item[], next: number }[], lost: boolean, hangar: string, shut: number, fine: number }[]} */ ([]), asks: /** @type {{ id: number, squad: number, then: any, told: string[], done: boolean, quiet: boolean }[]} */ ([]), next: 1 });

/**
 * @param {HoldState} H 要存的那一塊
 * @param {object} x 核心給的
 * @param {import('./roster.js').Roster} x.R @param {Record<string, any>} x.spec @param {any} x.world 這一段的地點 @param {any} x.slots 分類名額 @param {() => number} x.step
 * @param {() => boolean} x.truce 中間段停手、在等東西落地：不可以再放新的出來
 * @param {(u: Unit, at: { pos: number[], hdg: number, speed: number, exit: string, by: number }) => void} x.release 把它放在那裡、進場 @param {(u: Unit) => void} x.stow 收起來、離開戰場 @param {(u: Unit, by: Unit) => void} x.sink 還在上面，跟著一起沒了 @param {(u: Unit, by: Unit) => void} x.grounded 停飛了，放不出來 @param {(u: Unit) => boolean} x.deckDead 飛行甲板全毀、或動力全毀停了電，都修不好 @param {(u: Unit, by: Unit) => void} x.away 還在上面，跟著一起離場
 * @param {(u: Unit) => boolean} x.manned 玩家正坐在上面：不自動收 @param {(u: Unit) => boolean} x.deckOut 飛行甲板不能用 @param {(u: Unit, v: string) => void} x.hangar @param {(c: any) => void} x.order @param {(q: Squad, state: string, why: string) => void} x.say
 */
export function openHold(H, x) {
  const { R, spec } = x, of = /** @type {Map<number, HoldState['list'][number]>} */ (new Map(H.list.map(h => [h.by, h]))), where = /** @type {Map<number, { h: HoldState['list'][number], it: Item, k: number }>} */ (new Map());
  for (const h of H.list) h.bays.forEach((b, k) => { for (const it of b.items) if (it.state !== 'lost') where.set(it.unit, { h, it, k }); });
  /** @param {Unit} u @returns {readonly Carry[]} */
  const carries = u => spec[u.unit].carries ?? [];
  const clearSec = (/** @type {Carry} */ c) => c.clearSec === undefined ? c.exit === 'ramp' ? null : 40 : c.clearSec, blocking = (/** @type {Carry} */ c) => c.blocking ?? c.exit === 'ramp';
  /** 這一艘載得下這一種、還有空位的那一格；沒有是 -1 @param {Unit} u @param {string} what */
  function room(u, what) { const h = of.get(u.id); return carries(u).findIndex((c, k) => c.what === what && (h?.bays[k].items.filter(i => i.state !== 'lost').length ?? 0) < c.count); }
  /** 上船：這一隊還沒進場的，照順序裝進那幾艘；裝不下的回哪幾個 @param {Squad} q 載人的 @param {Squad} g 被載的 @returns {number[]} */
  function board(q, g) {
    const over = /** @type {number[]} */ ([]);
    for (const i of g.members) {
      const v = R.by(i); if (v.entered || v.wait || v.left !== null || v.body.life === 'gone' || where.has(i)) continue;
      const u = q.members.map(R.by).find(m => m.left === null && m.body.life !== 'gone' && m.body.life !== 'dying' && room(m, v.unit) >= 0); if (!u) { over.push(i); continue; }
      let h = of.get(u.id); if (!h) { h = { by: u.id, bays: carries(u).map(() => ({ items: [], next: 0 })), lost: false, hangar: u.body.hangar ?? '', shut: -1, fine: -1 }; H.list.push(h); of.set(u.id, h); }
      put(h, room(u, v.unit), i, 'stowed'); v.at = [...u.at];
    }
    return over;
  }
  /** @param {HoldState['list'][number]} h @param {number} k @param {number} unit @param {Item['state']} state */
  function put(h, k, unit, state) { const it = /** @type {Item} */ ({ unit, state, at: 0, jam: -1, moved: 0, ask: 0 }); h.bays[k].items.push(it); where.set(unit, { h, it, k }); }
  /** 整備好就排隊；開場就掛好彈的（`armed`）第一次不必再整備 @param {HoldState['list'][number]} h @param {Carry} c @param {Item} it @param {number} ask */
  function ready(h, c, it, ask) { it.state = 'prep'; it.ask = ask; it.at = x.step() + (h.hangar === 'armed' && it.at === 0 ? 0 : Math.round((c.prepSec ?? 0) * SEC)); }
  /** 開場機庫是空的：本來就在裡面的放不了，後來收進來的可以 @param {HoldState['list'][number]} h @param {Item} it */
  const usable = (h, it) => h.hangar !== 'empty' || it.at > 0;
  /** @param {Squad} q @param {any} c @param {(u: Unit) => boolean} [only] @returns {number} 叫了幾個 */
  function call(q, c, only) {
    const lists = q.members.map(i => { const h = of.get(i), u = R.by(i); return !h || h.lost || (only && !only(u)) ? [] : h.bays.flatMap((b, k) => { const l = b.items.filter(it => it.state === 'stowed' && usable(h, it) && (!c.group || R.by(it.unit).name === c.group)).map(it => ({ h, c: carries(u)[k], it })); return carries(u)[k].order === 'lifo' ? l.reverse() : l; }); });
    const max = c.count ?? Infinity; let n = 0; const id = H.next; for (let k = 0; n < max && lists.some(l => l.length > k); k++) for (const l of lists) if (l[k] && n < max) { ready(l[k].h, l[k].c, l[k].it, id); n++; }
    if (n) { H.next++; H.asks.push({ id, squad: q.index, then: c.then ? structuredClone(c.then) : null, told: [], done: false, quiet: !!c.quiet }); } return n;
  }
  /** 這一格現在放不放得出去 @param {Unit} u @param {Carry} c */
  const open = (u, c) => R.able(u) && (c.exit === 'ramp' || c.exit === 'drop' || (u.body.power && Math.abs(u.body.heel) <= HEEL && !x.deckOut(u)));
  /** 從哪裡出去：`hull.json` 的 `layout` 有寫就用它（`launch` `catapult` `ramp`＝［右，後］，`fdY`＝甲板高），沒寫照外框推 @param {Unit} u @param {Carry} c @param {Unit} v */
  function door(u, c, v) {
    const b = u.body, L = spec[u.unit].layout ?? {}, p = L[c.exit === 'deck' ? 'launch' : c.exit], own = v.body.box, len = own.hi[2], fly = c.exit !== 'ramp';
    const at = c.exit === 'drop' ? [0, b.box.lo[1] - own.hi[1] - OUT_M - 1, 0] : c.exit === 'ramp' ? [p?.[0] ?? 0, 0, p?.[1] ?? b.box.lo[2] + len] : [p?.[0] ?? 0, (L.fdY ?? b.box.hi[1]) - own.lo[1] + 0.5, p?.[1] ?? (c.exit === 'catapult' ? b.box.lo[2] / 2 : 0)];
    const pos = turn(b.rot, at[0], at[1], at[2], [0, 0, 0]).map((w, i) => w + b.pos[i]), M = spec[v.unit].move?.[0]?.params ?? {}, top = M.maxSpeed ?? M.vMax ?? M.speed ?? 0;
    return { pos, hdg: b.hdg, speed: fly ? Math.max(b.speed, v.speed0 || top * 0.6) : 0, exit: c.exit, by: u.id };
  }
  /** 這個單位的家現在在哪艘；原來那一艘收不了就找同一方別艘有空位的，都沒有回 null @param {Unit} v @returns {Unit | null} */
  function home(v) {
    const w = where.get(v.id); if (!w || w.it.state !== 'out') return null; const u = R.by(w.h.by); if (!w.h.lost && open(u, carries(u)[w.k])) return u;
    const to = R.units.find(m => m !== u && m.side === v.side && R.able(m) && carries(m).some(c => c.what === v.unit && open(m, c)) && room(m, v.unit) >= 0); return to ?? null;
  }
  /** 換到那一艘名下 @param {Unit} v @param {Unit} u */
  function move(v, u) {
    const w = /** @type {NonNullable<ReturnType<typeof where.get>>} */ (where.get(v.id)); if (w.h.by === u.id) return w; w.h.bays[w.k].items = w.h.bays[w.k].items.filter(i => i !== w.it);
    let h = of.get(u.id); if (!h) { h = { by: u.id, bays: carries(u).map(() => ({ items: [], next: 0 })), lost: false, hangar: u.body.hangar ?? '', shut: -1, fine: -1 }; H.list.push(h); of.set(u.id, h); } const k = room(u, v.unit); h.bays[k].items.push(w.it); const now = { h, it: w.it, k }; where.set(v.id, now); return now;
  }
  /** 一格走一步 @param {HoldState['list'][number]} h @param {Unit} u @param {Carry} c @param {{ items: Item[], next: number }} b @param {number} n */
  function run(h, u, c, b, n) {
    let busy = 0, jam = false; const clear = clearSec(c);
    for (const it of b.items) {
      if (it.state === 'prep' && n >= it.at) it.state = 'queued';
      else if (it.state === 'returning' && n >= it.at) it.state = 'stowed';
      else if (it.state === 'leaving') {
        const v = R.by(it.unit), dead = !R.able(v), gap = hullGap(u.body, v.body); if (v.body.speed > 0.1) it.moved = n;
        if (!dead && gap > OUT_M) { it.state = 'out'; it.jam = -1; continue; }
        // 壞在門口、陷住不動：後面等。甲板過一陣子推開，跳板要它自己離開
        if (dead || v.body.aux.bogged > 0 || n - it.moved > STUCK) { if (it.jam < 0) it.jam = n; if (clear === null ? dead && gap > OUT_M : n - it.jam >= clear * SEC) { it.state = dead ? 'lost' : 'out'; if (dead) where.delete(it.unit); it.jam = -1; continue; } jam = true; } else it.jam = -1;
        busy++;
      } else if (it.state === 'out') { const v = R.by(it.unit); if (v.left !== null || v.body.life === 'gone') { it.state = 'lost'; where.delete(it.unit); } else if (R.able(v)) back(v, n); }   // 正在墜、正在沉的不收
    }
    if (busy >= (c.parallel ?? 1) || (jam && blocking(c)) || n < b.next || !open(u, c) || x.truce()) return;   // 停手等落地的時候不放新的，留在上面排隊
    const l = b.items.filter(i => i.state === 'queued'); if (!l.length) return; const it = c.order === 'lifo' ? l[l.length - 1] : l[0], v = R.by(it.unit), slot = slotOf(v.cls);
    if (v.presence === 'full' && R.used()[slot] >= x.slots[slot]) return;                // 名額滿了，留在上面排隊
    it.state = 'leaving'; it.moved = n; b.next = n + Math.round(c.intervalSec * SEC); x.release(v, door(u, c, v));
    const ask = H.asks.find(a => a.id === it.ask); const q = R.squads[v.group];
    // 放出來以後做什麼：命令的 `then` → 它自己的命令。都沒有的車先開離跳板，不然會堵住後面
    if (ask?.then) { if (!ask.told.includes(v.name)) { ask.told.push(v.name); x.order({ ...ask.then, to: v.name }); } } else if (c.exit === 'ramp' && !q.order && !q.standing) { const d = u.body.reach + AHEAD_M; x.order({ to: v.name, do: 'goto', at: [u.body.pos[0] + Math.sin(u.body.hdg) * d, 0, u.body.pos[2] - Math.cos(u.body.hdg) * d] }); }
  }
  /** 收回來：命令是撤退、已經飛到家旁邊的，收上去 @param {Unit} v @param {number} n */
  function back(v, n) {
    const q = R.squads[v.group], u = (q.order ?? q.standing)?.do === 'withdraw' ? home(v) : null; if (!u || x.manned(v) || flat(v.body.pos, u.body.pos) > u.body.reach + (v.cls === 'air' ? HOME.air : HOME.other)) return;
    const w = move(v, u); w.it.state = 'returning'; w.it.at = n + Math.round(carries(u)[w.k].intervalSec * SEC); w.it.ask = 0; x.stow(v);
  }
  /** 母艦沒了、或離場了 @param {HoldState['list'][number]} h @param {Unit} u */
  function over(h, u) {
    h.lost = true; const gone = u.left !== null;
    for (const b of h.bays) for (const it of b.items) if (ABOARD.has(it.state)) { it.state = 'lost'; where.delete(it.unit); (gone ? x.away : x.sink)(R.by(it.unit), u); } else if (it.state === 'leaving') { it.state = 'out'; it.jam = -1; }
    // 在外面的換一艘當家；沒有別艘就等它自己離場
    for (const b of h.bays) for (const it of [...b.items]) if (it.state === 'out') { const v = R.by(it.unit), to = R.able(v) ? home(v) : null; if (to) move(v, to); }
  }
  /** 這一艘到卸載點了嗎：隊形裡排在旁邊的，離得遠一點也算 @param {Squad} q @param {Unit} u @param {{ at: number[], r: number }} p */
  function near(q, u, p) { const [a, b] = station(q.more?.formation, q.members.indexOf(u.id)); return flat(u.body.pos, p.at) <= Math.max(p.r, LAND_M) + Math.hypot(a, b); }
  return {
    board, near,
    /** 在船上（還沒放出來）嗎 @param {number} id */
    aboard(id) { const w = where.get(id); return !!w && ABOARD.has(w.it.state); },
    /** 在哪一艘上；不在是 0 @param {number} id */
    ship(id) { const w = where.get(id); return w && ABOARD.has(w.it.state) ? w.h.by : 0; },
    /** 時間表叫一個還在船上的進場＝把它放出來 @param {Unit} v */
    go(v) { const w = where.get(v.id); if (w?.it.state === 'stowed') ready(w.h, carries(R.by(w.h.by))[w.k], w.it, 0); },
    /** `launch`：把那一隊放出去。不佔用這艘現在的命令，一邊走一邊放 @param {Squad} q @param {any} c @returns {string} 放不了的原因 */
    launch(q, c) { const g = R.squad(c.group); if (g && R.relation(q.side, g.side) === 'ally') board(q, g); if (call(q, c)) return ''; if (!g || !c.then || q.members.some(i => R.able(R.by(i))) || !g.members.some(i => R.able(R.by(i)))) return 'no-hold'; x.order({ ...c.then, to: g.id }); return ''; },   // 母艦早就沒了、它們本來就在外面：直接照 `then` 去做
    /** `unload`：到了那裡、停下來的放跳板，全部放完。`"busy"`＝還在放、還沒到 @param {Squad} q @param {any} c @returns {'busy' | 'done' | 'no-hold'} */
    unload(q, c) {
      const p = spot(c.at, x.world), mine = q.members.filter(i => { const h = of.get(i); return h && !h.lost && R.able(R.by(i)); }); if (!p || !mine.length) return 'no-hold';
      call(q, { then: c.then, quiet: true }, u => u.body.rest === 'aground' ? flat(u.body.pos, p.at) <= AGROUND_M : near(q, u, p) && Math.abs(u.body.speed) <= STILL);
      return mine.some(i => of.get(i)?.bays.some(b => b.items.some(it => it.state === 'stowed' || LEFT.has(it.state)))) ? 'busy' : 'done';
    },
    /** 這一隊還有人正在放出來 @param {Squad} q */
    loading: q => q.members.some(i => { const w = where.get(i); return !!w && LEFT.has(w.it.state); }),
    /** 撤退要回哪一艘；沒有家是 null @param {Unit} v */
    home: v => home(v),
    /** 還有要出來的：不算敵人清光了 @param {(side: string) => boolean} hostile */
    coming(hostile) { for (const h of H.list) if (!h.lost && hostile(R.by(h.by).side)) for (const b of h.bays) for (const it of b.items) if ((it.state === 'prep' || it.state === 'queued') && !(h.shut >= 0 && R.by(it.unit).cleared)) return true; return false; },
    /** 每一步 @param {number} n */
    each(n) {
      for (const h of H.list) {
        if (h.lost) { for (const b of h.bays) for (const it of b.items) if (it.state === 'out') { const v = R.by(it.unit); if (!R.able(v)) { it.state = 'lost'; where.delete(it.unit); } else back(v, n); } continue; }
        const u = R.by(h.by); if (!u.entered) continue; if (!R.able(u)) { over(h, u); continue; }
        const c = carries(u); h.bays.forEach((b, k) => run(h, u, c[k], b, n));
        if (n % TELL) continue;
        // 停飛了：修不好的當場算；修得好的滿一分鐘才算。放得出去滿 10 秒才重新數，左右晃的船才不會一直重來
        if (c.some(k => FLY.has(k.exit)) && !c.some(k => FLY.has(k.exit) && open(u, k))) { h.fine = -1; if (h.shut < 0) h.shut = n; if (n - h.shut >= SHUT || x.deckDead(u)) h.bays.forEach((b, k) => { if (FLY.has(c[k].exit)) for (const it of b.items) if (ABOARD.has(it.state)) x.grounded(R.by(it.unit), u); }); } else if (h.shut >= 0) { if (h.fine < 0) h.fine = n; if (n - h.fine >= FINE) h.shut = h.fine = -1; }
        // 機庫的樣子：有整備中、排隊的就是掛著彈；只有收著的照舊；都放完是空的。沒有「機庫」這一格的不管
        if (h.hangar && u.body.hangar !== null) { const l = h.bays.flatMap(b => b.items), v = l.some(i => i.state === 'prep' || i.state === 'queued') ? 'armed' : l.some(i => i.state === 'stowed' && usable(h, i)) ? h.hangar === 'empty' ? 'planes' : h.hangar : 'empty'; if (v !== u.body.hangar) x.hangar(u, v); }
      }
      if (n % TELL) return; for (const a of H.asks) if (!a.done) { let left = false, alive = false; for (const h of H.list) for (const b of h.bays) for (const it of b.items) if (it.ask === a.id) { if (LEFT.has(it.state)) left = true; if (it.state !== 'lost') alive = true; } if (!left) { a.done = true; if (!a.quiet) x.say(R.squads[a.squad], alive ? 'done' : 'failed', alive ? 'launched' : 'carrier-lost'); } }
      if (H.asks.length && H.asks.every(a => a.done)) H.asks.length = 0;
    },
    /** 看一艘的搭載：除錯與測試用 @param {number} id */
    see: id => of.get(id)?.bays.map((b, k) => ({ what: carries(R.by(id))[k].what, items: b.items.map(i => ({ unit: i.unit, state: i.state })) })) ?? [],
  };
}
