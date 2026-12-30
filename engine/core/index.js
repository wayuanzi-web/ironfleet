// 戰場核心的入口。`makeCore(零件)` 給回公開接口的 `createBattle`、`restoreBattle`；核心自己不去找行為、武器、世界，由組裝的人交進來。
import { openSim } from './battle.js';
import { makeClock, MAX } from './clock.js';
import { makeSnapshot } from './snapshot.js';
import { battleResult } from './result.js';
import { toSave, fromSave, fingerprint } from './save.js';
import { encode, hash, plusZero } from './codec.js';
import { STEP } from './geom.js';
import LIMITS from './limits.json' with { type: 'json' };
import RATES from './rates.json' with { type: 'json' };
export { nextStep, judge, chainState, settleChain, outlook, redo } from './route.js';
export { makeRoute } from './chain.js';
export { condKey } from './tally.js';
export { carryIn, applyCarry, howMany } from './carry.js';
export { overSlots, sayOver, stepCost, openSlots } from './slots.js';
export { replay } from './replay.js';
/** @typedef {import('../public.d.ts').BattlePort} BattlePort */
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').ModeRules} ModeRules */
/** @typedef {import('../public.d.ts').SaveState} SaveState */
/** @typedef {import('./parts.js').Parts} Parts */
/** 核心多給的四支，除錯與測試用：這一步的雜湊、每 600 步記的雜湊（`marks: false` 時是空的）、一艘的搭載走到哪、一方的情報（多寫 `unit` 是真的哪一個，遊戲裡不准用） @typedef {BattlePort & { intel: (side: string) => readonly any[], hold: (unit: number) => readonly { what: string, items: readonly { unit: number, state: string }[] }[], hash: () => string, hashes: () => readonly (readonly [number, string])[] }} CoreBattle */

const later = (/** @type {string} */ what) => () => { throw Error(what); };
/** 還沒做的兩支：叫到就丟例外，不給假的答案 */
export const transit = later('航程結算還沒做（CAP-08）'), settle = later('段間浮沉還沒做（1-7a 搬船的浮沉時一起）');
/** 對外的上限檔 */
export const limits = LIMITS;

const Q = (/** @type {number} */ v, /** @type {number} */ m) => Math.max(-m, Math.min(m, Math.round(v))) + 0;
/** 先量化、再進模擬：搖桿 −127–127，方向兩個 16 位元。量過的再量一次要一樣（重播會再走一次）：仰角停在正上方前面一格，方位才不會翻過去 @param {any} v */
function quantize(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v) || !('as' in v)) return plusZero(typeof v === 'object' && v !== null ? structuredClone(v) : v);
  const o = /** @type {any} */ ({ as: v.as, x: Q(v.x, 127), y: Q(v.y, 127) });
  if (v.dir) { const k = 32767 / Math.PI, az = Q(Math.atan2(v.dir[0], -v.dir[2]) * k, 32767) / k, el = Q(Math.asin(Math.max(-1, Math.min(1, v.dir[1] / (Math.hypot(...v.dir) || 1)))) * k, 16383) / k; o.dir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; }
  return o;
}

/** @param {Parts} parts */
export function makeCore(parts) {
  const v = { engine: parts.engine, content: parts.content };
  /** @param {BattleSetup} setup @param {ModeRules} rules @param {{ S: any, host: any } | null} from @returns {CoreBattle} */
  function open(setup, rules, from) {
    const guard = /** @type {import('../public.d.ts').Limits['guard']} */ ((parts.limits ?? LIMITS).guard), entries = /** @type {any[]} */ (from?.host.entries ?? []), marks = /** @type {[number, string][]} */ (from?.host.hashes ?? []);
    let pending = /** @type {any[]} */ (from?.host.pending ?? []), closed = false, denied = /** @type {Map<string, { why: string, step: number }>} */ (new Map()), /** @type {any} */ done = null, fast = () => {};
    const note = (/** @type {string} */ text) => { entries.push({ step: sim.S.step, kind: 'note', text }); };
    const sim = openSim(parts, setup, rules, from?.S ?? null, { rate: on => { if (on) clock.contact(); else { fast(); fast = clock.request({ by: 'seat', want: MAX }); } } });
    const clock = makeClock(guard, { step: () => sim.S.step, run: one, now: parts.now, note, changed(rate, by) { entries.push({ step: sim.S.step, kind: 'rate', rate, by }); sim.emit('rate', { rate, by }); } });
    const seat = () => clock.seat(sim.S.me.seated ? sim.spec[sim.R.by(sim.S.me.unit).unit].seats?.find((/** @type {any} */ s) => s.seat === sim.S.me.seat)?.timeScale?.[1] ?? 1 : null);
    const snap = makeSnapshot(sim, clock, !!parts.freeze);
    let snapAt = -1, last = /** @type {any} */ (null); const snapNow = () => { if (snapAt !== sim.S.step || parts.freeze) { last = snap(); snapAt = sim.S.step; } return last; };
    if (from) { seat(); if (sim.S.done.at >= 0 && sim.S.step > sim.S.done.at) done = plusZero(structuredClone(battleResult(sim))); }
    /** 跑一步；已經結束回 false */
    function one() {
      const n = sim.S.step; if (done || (sim.S.done.at >= 0 && n > sim.S.done.at)) return false;
      if (parts.marks !== false && n % RATES.hash === 0 && marks.at(-1)?.[0] !== n) marks.push([n, fingerprint(sim)]);
      const l = pending, sat = sim.S.me.seated; if (l.length) { pending = []; for (const e of l) entries.push({ step: n, ...e }); }
      sim.step(l); while (sim.notes.length) note(/** @type {string} */ (sim.notes.shift())); if (l.some(e => e.kind === 'seat') || sat !== sim.S.me.seated) seat();   // 被擊落、開始等結果也會離開座位，不只看輸入
      if (sim.S.done.at === n) done = plusZero(structuredClone(battleResult(sim)));
      return true;
    }
    const alive = () => { if (closed) throw Error('這一場已經關了'); };
    const why = (/** @type {string} */ a) => sim.why(a);
    return {
      clock: { stepSec: STEP, get step() { return sim.S.step; }, get rate() { return clock.rate(); }, get alpha() { return clock.alpha(); } },
      advance(real) { alive(); clock.advance(real); },
      snapshot() { alive(); snapAt = -1; return snapNow(); },
      drain() { alive(); return sim.log.drain(); },
      act(a, val, up) {
        // 按了但不能用的：一直按著同一顆只記一筆，放開一秒以後再按才是另一次
        alive(); const w = up ? '' : why(typeof val === 'string' ? `${a}:${val}` : a); if (w) { const k = typeof val === 'string' ? `${a}:${val}` : a, was = denied.get(k), step = sim.S.step; if (was?.why !== w || step - was.step > 60) note(`按了但不能用 ${k} ${w}`); denied.set(k, { why: w, step }); return w; }
        const q = val === undefined ? undefined : quantize(val), me = sim.S.me;
        // 有變才記：同一格送好幾次的搖桿只留最後一次，和按住的一樣就不記。照紀錄重播時走同一條路，所以留下來的再送一次也不會變：和上一筆比，不跳過中間的放手
        if (!up && typeof q === 'object') {
          const i = pending.findLastIndex(e => e.kind === 'action' && e.a === a); if (i >= 0 && !pending[i].up && typeof pending[i].v === 'object') pending.splice(i, 1);
          if (!pending.some(e => e.a === a) && a in me.held && JSON.stringify(me.held[a]) === JSON.stringify(q)) return '';
        }
        pending.push({ kind: 'action', a, ...(q === undefined ? {} : { v: q }), ...(up ? { up: true } : {}) });
        return '';
      },
      why(a) { alive(); return why(a); },
      requestRate(r) { alive(); return clock.request(r); },
      answer(id, picked) { alive(); if (sim.S.time.open.some(o => o.id === id)) pending.push({ kind: 'choice', id, picked }); },
      sit(r) { alive(); const w = sim.whySit(r); if (!w) pending.push({ kind: 'seat', who: { ...r, assists: [...r.assists] } }); return w; },
      leave() { alive(); if (sim.S.me.seated || pending.some(e => e.kind === 'seat')) pending.push({ kind: 'leave' }); },
      command(c) { alive(); const w = sim.whyOrder(c); if (!w) pending.push({ kind: 'command', c: plusZero(structuredClone(c)) }); return w; },
      step(n) { alive(); let i = 0; while (i < n && one()) i++; return i; },
      save() { alive(); return toSave(sim, { entries, hashes: marks, pending }, v); },
      log: () => ({ head: { engine: v.engine, content: v.content, setupHash: hash(setup), run: setup.run }, entries: structuredClone(entries) }),
      result: () => done,
      memoryBytes: () => encode(sim.S).length * 4,
      close() { closed = true; done = null; sim.log.forget(); },
      hash: () => fingerprint(sim), hashes: () => marks, hold: id => sim.H.see(id), intel: side => sim.S.intel[side].list.map(c => ({ ...c, pos: [...c.pos], unit: sim.S.intel[side].who[c.id].uid })),
    };
  }
  return {
    /** @param {BattleSetup} setup @param {ModeRules} rules @returns {CoreBattle} */
    createBattle: (setup, rules) => open(plusZero(structuredClone(setup)), rules, null),
    /** @param {SaveState} save @param {ModeRules} rules @returns {CoreBattle | string} */
    restoreBattle(save, rules) {
      const x = fromSave(save, v); if (typeof x === 'string') return x; const units = /** @type {any} */ (save.setup.tables).units;
      for (const u of x.S.units) { const b = parts.behaviors[units[u.unit].move?.[0]?.kind] ?? parts.behaviors[units[u.unit].class]; if (b?.restore) u.mind = b.restore(u.mind, { spec: units[u.unit], tables: save.setup.tables }); }
      try { return open(structuredClone(save.setup), rules, x); } catch { return 'save-broken'; }
    },
  };
}
