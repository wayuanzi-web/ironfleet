// 搭載連打好幾段，另外用最笨的方法數「清掉幾架」：只看事件，一架一架記，和核心的答案比。
// 要的：同一條條件，同一架在整條鏈最多算一次；以前沒有替這一條數過的照算；寫了 `segment`、`eachSegment` 的只看那一段。戰鬥中（那一段的結果）、`judge()`、結算三處都要對。
// 沒測到：停飛沒放出來的（沒有事件可以數）；不只一艘母艦；`atMost`、幾成、`not`、合稱、兩隊以上、`outlook()`。
// 用法：node test/core/aboard-play.mjs [幾種，沒寫 300] [從第幾號起，沒寫 0]　平常檢查跑短的（chain-aboard.test.js）
import { fileURLToPath } from 'node:url';
import { makeCore, condKey } from '../../engine/core/index.js';
import { next, stream } from '../../engine/core/rng.js';
import { parts, setup, group, direct, RULES, SPECS } from '../../engine/core/test/fakes.js';
import { RT, ARM, STARS, part, campaign, start, enter, setupOf, sit, me } from './chain-fight.mjs';

/** 一定打中：從目標頭上落下。`gun` 打掉一架，`egg` 把船打沉 */
const drop = hurt => ({ ...direct, canFire: undefined, spawn(_w, a, to, _aim, _r, s) { const p = (to ?? a).body.pos; s.pos = [p[0], p[1] + 30, p[2]]; s.vel = [0, to ? -900 : 900, 0]; s.dies = 60; }, onHit: () => hurt });
const core = makeCore(parts({ weapons: { ...parts().weapons, gun: drop({ kind: 'blast', power: 999, radiusM: 0 }), bomb: drop({ kind: 'underwater', power: 1, radiusM: 0, holeM2: 900 }) } }));
const T = setup().tables, units = { ...T.units, still: { ...SPECS.jet, move: [{ kind: 'fixed-wing', params: { ...SPECS.jet.move[0].params, maxSpeed: 1, accel: 0 } }] }, deck: { ...SPECS.deck, zones: SPECS.deck.zones.map(z => ({ ...z, hp: 1e6 })), carries: [{ what: 'jet', count: 6, intervalSec: 1, exit: 'deck' }] } };
export const cleared = (x = {}) => ({ cleared: { group: 'air', ...x } });

/**
 * 一段：`sec` 幾秒收場、`from` 飛機從哪一段帶過來（沒寫＝新的一批）、`cut` 第幾秒存檔還原、`acts`＝［第幾秒, 做什麼, 第幾架］。
 * 做什麼：`launch` 放出來、`home` 叫回船上、`mine` 玩家打掉第幾架、`boom` 在天上的全炸掉（沒有人的功勞）、`sink` 玩家打沉航母
 * @typedef {{ sec: number, from?: number, cut?: number, acts: any[] }} Seg
 */
const EVENTS = { launch: { order: 'cv', to: { do: 'launch', group: 'air' } }, home: { order: 'air', to: { do: 'withdraw' } }, boom: { blast: { at: 'air', power: 999, radiusM: 4000 } } };
/** 演一條鏈。`conds`＝要問的條件，第一條當贏，最多再三條當星；null＝每一段自己的任務，都是「全部清掉」 @param {readonly Seg[]} segs @param {readonly any[] | null} conds */
export function chainOf(segs, conds, count = 2) {
  const cv = group('cv', 'red', 'deck', [0, 0, 0]), air = group('air', 'red', 'jet', [0, 0, 0], { count, speed: 100, enter: 'event', more: { aboard: 'cv', ammo: {} } }), name = i => 's' + i;
  const B = campaign(segs.map((s, i) => part(name(i), { groups: [cv, air], more: { tables: { ...T, units } }, endWhen: { t: s.sec }, pilot: { unit: 'still', start: { at: [0, 900, 9000], hdg: 0, speed: 0 }, ...(conds ? {} : { goal: { [ARM]: { win: cleared({ atLeast: 'all' }), stars: STARS } } }) },
    ...(s.from === undefined ? { fresh: ['cv', 'air', 'pilot'] } : { carry: ['cv', 'air'].map(g => ({ from: name(s.from), group: g, fields: ['zones', 'alive'] })), ifSkipped: { cv: {}, air: {} }, fresh: ['pilot'] }),
    events: s.acts.filter(a => EVENTS[a[1]]).map((a, k) => ({ id: 'e' + k, when: { t: a[0] }, do: EVENTS[a[1]] })) })), conds && { win: conds[0], stars: [1, 2, 3].map(i => conds[i] ?? { win: true }) });
  let run = start(B); const fights = [];
  /** 笨方法記的：第幾段 → 哪幾架清掉了、其中哪幾架是玩家清掉的 */ const book = [], who = [];
  for (const [i, s] of segs.entries()) {
    run = enter(run, B); let b = core.createBattle(setupOf(run, B), RULES), pilot = me(b), ids = Array.from({ length: count }, (_, k) => 2 + k); sit(b);   // 航母是 1，飛機從 2 起，玩家最後
    const old = s.from === undefined ? null : fights[s.from].units, air = new Set(old && old[0].life !== 'ok' ? ids.map((_, k) => k).filter(k => old[1 + k].life === 'ok') : []); who[i] = ids.map((_, k) => s.from === undefined ? `${i}-${k}` : who[s.from][k]); const got = { all: new Set(), mine: new Set() }, done = new Set(), hands = s.acts.filter(a => a[1] === 'mine' || a[1] === 'sink');
    const see = () => { for (const e of b.drain()) { const k = ids.indexOf(e.who); if (k < 0) continue; if (e.kind === 'spawn') { done.delete(k); air.add(k); } if ((e.kind === 'leave' || (e.kind === 'life' && ['dying', 'gone'].includes(e.data.life))) && !done.has(k)) { done.add(k); air.delete(k); got.all.add(who[i][k]); if (e.credit === pilot) got.mine.add(who[i][k]); } } };
    while (!b.result() && b.clock.step < s.sec * 60 + 6000) {
      const n = b.clock.step; if (s.cut && n === s.cut * 60) b = core.restoreBattle(b.save(), RULES);
      for (const [t, what, k = 0] of hands) { const key = what === 'mine' ? 'fire.main' : 'drop.main'; if (what === 'mine' && n === t * 60 && !air.has(k)) continue; if (n === t * 60) { b.act('target.pick', { unit: what === 'mine' ? ids[k] : 1 }); b.act(key); } if (n === t * 60 + 1 && key === 'fire.main') b.act(key, undefined, true); }
      if (!b.step(1)) break; see();
    }
    see(); const r = b.result(); if (!r) throw Error('收不了場'); book.push(got); fights.push(r); run = { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: r }] }; if (r.chain === 'stop') break;
  }
  return { B, run, fights, book, end: RT.settleChain(run, B), judge: c => RT.judge(c, run, B) };
}
/** 笨方法的答案：這一條成不成立 @param {any} c @param {any[]} book @param {number} count */
export function dumb(c, book, count) {
  const a = c.cleared, need = a.atLeast === 'all' ? count : a.atLeast ?? 1, sets = book.map(b => a.by === 'player' ? b.mine : b.all), size = l => new Set(l.flatMap(s => [...s])).size;
  return a.eachSegment ? sets.every(s => s.size >= need) : a.segment ? (s => !!s && s.size >= need)(sets[Number(a.segment.slice(1))]) : size(sets) >= need;
}
/** 演一次，三處都和笨方法比；回傳哪裡不對，沒有是空的 */
export function check(segs, conds, count = 2) {
  const x = chainOf(segs, conds, count), bad = [], last = x.fights.at(-1), say = (at, c, got) => { const want = dumb(c, x.book, count); if (got !== want) bad.push(`${at} ${JSON.stringify(c)} 核心 ${got} 笨方法 ${want}`); };
  say('戰鬥中', conds[0], last.outcome === 'win'); say('結算', conds[0], x.end.outcome === 'win'); conds.slice(1, 4).forEach((c, i) => { const s = last.stars?.[i]; if (s) say('戰鬥中的星', c, last.outcome === 'win' ? s.ok : s.have >= s.need); });   // 沒贏的不給星，看數到多少
  for (const c of conds) say('judge', c, x.judge(c));
  x.fights.forEach((r, i) => { for (const [k, s] of [[cleared(), x.book[i].all], [cleared({ by: 'player' }), x.book[i].mine]]) { const t = r.tally[condKey(k)]; if (t && t.have !== s.size) bad.push(`第 ${i} 段記 ${t.have} 笨方法 ${s.size} ${JSON.stringify(k)}`); } });
  return { bad, x };
}
/** 第幾號的經過 @param {number} seed */
export function story(seed) {
  const g = stream(seed, 'aboard'), roll = n => Math.floor(next(g) * n), pick = l => l[roll(l.length)], count = 2 + roll(2), n = 2 + roll(3), segs = /** @type {Seg[]} */ ([]);
  for (let i = 0; i < n; i++) {
    const acts = []; let t = 1; const back = roll(6) === 0 ? roll(Math.max(i, 1)) : i - 1, from = i === 0 || roll(8) === 0 ? undefined : back;
    for (let k = pick([0, 1, 1, 2]); k > 0; k--) {
      acts.push([t, 'launch']); t += 8; for (let m = 0; m < count; m++) if (roll(5) === 0) acts.push([t += 1, 'mine', m]); if (roll(8) === 0) acts.push([t += 1, 'boom']);
      if (roll(3)) { acts.push([t += 2, 'home']); t += pick([5, 60, 150]); }
    }
    if (roll(12) === 0) acts.push([t += 1, 'sink']); segs.push({ sec: t + pick([2, 15]), acts, ...(roll(3) ? {} : { cut: 1 + roll(t) }), ...(from === undefined ? {} : { from }) });
  }
  const by = () => roll(2) ? { by: 'player' } : {}, need = () => ({ atLeast: pick([1, 2, 2, count, count + 1, 'all']) }), where = () => pick([{}, {}, { segment: 's' + roll(n) }, { eachSegment: true }]);
  return { segs, count, conds: [cleared({ ...by(), ...need() }), ...[1, 2, 3].map(() => cleared({ ...by(), ...need(), ...where() }))] };
}
/** 演 `many` 種 @param {number} from @param {number} many @returns {{ bad: string[], again: number, late: number, yes: number }} `again`＝同一架在兩段都清掉過的幾種；`late`＝隔兩段以上才又清掉的；`yes`＝第一條成立的 */
export function count(from, many) {
  const out = { bad: /** @type {string[]} */ ([]), again: 0, late: 0, yes: 0 };
  for (let seed = from; seed < from + many; seed++) {
    const s = story(seed); try {
      const { bad, x } = check(s.segs, s.conds, s.count); for (const b of bad.slice(0, 2)) out.bad.push(`第 ${seed} 號：${b}`); if (dumb(s.conds[0], x.book, s.count)) out.yes++;
      const at = new Map(); x.book.forEach((b, i) => { for (const w of b.all) at.set(w, [...at.get(w) ?? [], i]); }); const l = [...at.values()]; if (l.some(v => v.length > 1)) out.again++; if (l.some(v => v.some((k, j) => j > 0 && k - v[j - 1] > 1))) out.late++;
    } catch (e) { out.bad.push(`第 ${seed} 號：${String(/** @type {Error} */ (e).stack).split('\n').slice(0, 3).join(' ')}`); }
  }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = 300, from = 0] = process.argv.slice(2).map(Number), r = count(from, n);
  console.log(`搭載連打好幾段：${n} 種（第 ${from} 號起），${r.again} 種有同一架在兩段都清掉，${r.late} 種隔兩段以上，${r.yes} 種第一條成立；不對的 ${r.bad.length} 處`); for (const b of r.bad.slice(0, 12)) console.log(b); process.exitCode = r.bad.length ? 1 : 0;
}
