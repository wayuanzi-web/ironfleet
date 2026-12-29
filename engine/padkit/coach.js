// 教學步進器：一步教一件事，做到了才往下，慢慢來也走得完。純邏輯：時間、發生什麼事由外面給；印什麼字、亮哪幾顆鍵由 index.js 接。
// 訓練型的關卡（分課、立刻重來）用同一支。步驟的寫法在說明頁「教學」。
import { splitRef } from './seat.js';
/** 怎樣算做到。一份只寫一種；`all`、`any` 把幾種合起來
 * @typedef {{ act?: string, v?: unknown, n?: number, hold?: string, steer?: number, look?: number, view?: string, key?: string, on?: boolean, stat?: string, min?: number, max?: number, event?: string, where?: Readonly<Record<string, unknown>>, sec?: number, all?: readonly Cond[], any?: readonly Cond[] }} Cond */
/** @typedef {{ id: string, text: string, light: readonly string[], done: Cond, learns?: readonly string[], setup?: import('../public.d.ts').Json, rate?: 0 | 0.35 | 1, redo?: readonly { when: Cond, why: string }[] }} Step */
/** 現在的樣子 @typedef {{ view: string, keys: import('./seat.js').Keys, stat: Readonly<Record<string, number>> }} Now */
/** 還沒在教就是 null @typedef {{ step: Step, i: number, of: number, text: string, phase: 'do' | 'well' | 'again', tries: number }} CoachView */

/** 一段教學最多幾步 */
export const MAX_STEPS = 6;
const WELL = 1; // 做到了，停幾秒說「做得好」
const AGAIN = 2; // 要重來時，原因留幾秒
const WAYS = ['act', 'hold', 'steer', 'look', 'view', 'key', 'stat', 'event', 'all', 'any'];

/** 這個動作現在有沒有亮著。`light` 寫動作就包含它所有的參數 @param {readonly string[]} light @param {string} ref */
export const lit = (light, ref) => light.some((l) => l === ref || splitRef(ref).id === l);

/** 資料寫得對不對。回傳一條一條的問題 @param {readonly Step[]} steps @param {Readonly<Record<string, string>>} lang @returns {string[]} */
export function checkSteps(steps, lang) {
  /** @type {string[]} */
  const bad = [];
  if (!steps.length || steps.length > MAX_STEPS) bad.push(`要 1–${MAX_STEPS} 步，現在 ${steps.length} 步`);
  const ids = new Set();
  for (const s of steps) {
    if (ids.has(s.id)) bad.push(`${s.id}：代號重複`);
    ids.add(s.id);
    for (const id of [s.text, ...(s.redo ?? []).map((r) => r.why)]) if (lang[id] === undefined) bad.push(`${s.id}：缺字 ${id}`); else if (lang[id].replace(/\{[^}]*\}/g, '').length > 22) bad.push(`${s.id}：${id} 超過 22 個字`);
    /** @param {Cond} c @param {boolean} need */
    const walk = (c, need) => {
      const ways = WAYS.filter((w) => w in c);
      if (ways.length !== 1) { bad.push(`${s.id}：條件要剛好寫一種，現在是 ${ways.join('、') || '沒寫'}`); return; }
      const ref = c.act ?? c.hold ?? c.key;
      if (need && ref && !lit(s.light, ref)) bad.push(`${s.id}：要按 ${ref} 才算，可是沒有亮著`);
      for (const x of c.all ?? []) walk(x, need);
      if (c.any) { if (need && !c.any.some((x) => { const r = x.act ?? x.hold ?? x.key; return !r || lit(s.light, r); })) bad.push(`${s.id}：任一條都要按沒亮著的鍵`); c.any.forEach((x) => walk(x, false)); }
    };
    walk(s.done, true);
    for (const r of s.redo ?? []) walk(r.when, false);
  }
  return bad;
}

/** @param {{ steps: readonly Step[], learned?: readonly string[], setup?: (s: Step) => void, rate?: (r: number) => void, end?: (how: 'done' | 'skipped', learned: string[], tries: number) => void }} o
 *  learned＝這個玩家學過的動作；setup＝把狀況擺好（重來也叫）；rate＝時間倍率；end＝結束，交回新學會的動作 */
export function makeCoach({ steps, learned = [], setup = () => {}, rate = () => {}, end = () => {} }) {
  // 照「動作學過沒有」跳過：一步要教的都學過了就不教
  const list = steps.filter((s) => !s.learns?.length || s.learns.some((a) => !learned.includes(a)));
  /** @type {Set<string>} */
  const got = new Set();
  let i = 0, tries = 0, sum = 0;
  let phase = /** @type {CoachView['phase']} */ ('do'), until = 0, over = false, begun = false, why = '';
  /** 這一步開始以後發生的事 */
  let log = { acts: /** @type {{a: string, v?: unknown}[]} */ ([]), held: /** @type {Set<string>} */ (new Set()), events: /** @type {Readonly<Record<string, unknown>>[]} */ ([]), steer: 0, look: 0, since: /** @type {Map<Cond, number>} */ (new Map()) };
  const fresh = () => { log = { acts: [], held: new Set(), events: [], steer: 0, look: 0, since: new Map() }; };
  /** 一直成立幾秒才算 @param {Cond} c @param {boolean} ok @param {number} t */
  const lasts = (c, ok, t) => { if (!ok) { log.since.delete(c); return false; } if (!log.since.has(c)) log.since.set(c, t); return t - /** @type {number} */ (log.since.get(c)) >= (c.sec ?? 0); };
  /** @param {Cond} c @param {Now} now @param {number} t @returns {boolean} */
  function met(c, now, t) {
    if (c.all) return c.all.map((x) => met(x, now, t)).every(Boolean); // 每一條都要算到，秒數才會累積
    if (c.any) return c.any.map((x) => met(x, now, t)).some(Boolean);
    if (c.act) { const { act, v } = c; return log.acts.filter((e) => (e.a === act || (typeof e.v === 'string' && `${e.a}:${e.v}` === act)) && (v === undefined || e.v === v)).length >= (c.n ?? 1); }
    if (c.event) return log.events.filter((e) => e.kind === c.event && Object.entries(c.where ?? {}).every(([k, v]) => (e[k] ?? /** @type {any} */ (e.data)?.[k]) === v)).length >= (c.n ?? 1);
    if (c.hold) return lasts(c, log.held.has(c.hold), t);
    if (c.steer !== undefined) return lasts(c, log.steer >= c.steer, t);
    if (c.look !== undefined) return log.look >= c.look;
    if (c.view) return lasts(c, now.view === c.view, t);
    if (c.key) return lasts(c, !!now.keys[c.key]?.on === (c.on ?? true), t);
    if (c.stat) { const v = now.stat[c.stat]; return lasts(c, v !== undefined && v >= (c.min ?? -Infinity) && v <= (c.max ?? Infinity), t); }
    return false;
  }
  function begin() { fresh(); phase = 'do'; setup(list[i]); rate(list[i].rate ?? 1); }
  function next() { i++; tries = 0; if (i >= list.length) finish('done'); else begin(); }
  /** @param {'done' | 'skipped'} how */
  function finish(how) { if (over) return; over = true; rate(1); end(how, [...got], sum); }
  return {
    /** 玩家送出一個動作 @param {string} a @param {unknown} [v] @param {boolean} [up] */
    act(a, v, up) {
      if (a === 'steer') { const s = /** @type {{x?: number, y?: number} | undefined} */ (v); log.steer = up || !s ? 0 : Math.hypot(s.x ?? 0, s.y ?? 0) / 127; return; }
      if (up) { log.held.delete(a); return; }
      log.held.add(a);
      if (phase === 'do') log.acts.push({ a, ...(v !== undefined && { v }) });
    },
    /** 看了多少（弧度，累加） @param {number} yaw @param {number} pitch */
    look(yaw, pitch) { log.look += Math.hypot(yaw, pitch); },
    /** 模擬的事件 @param {Readonly<Record<string, unknown>>} e */
    event(e) { if (phase === 'do') log.events.push(e); },
    /** 每一格 @param {Now} now @param {number} t 秒（真的時間，不是模擬的：時間停住也照走） @returns {CoachView | null} */
    tick(now, t) {
      if (!begun) { begun = true; if (list.length) begin(); else finish('done'); }
      if (over) return null;
      if (phase === 'do') {
        const s = list[i], back = s.redo?.find((r) => met(r.when, now, t));
        if (met(s.done, now, t)) { for (const a of s.learns ?? []) got.add(a); phase = 'well'; until = t + WELL; rate(0); }
        else if (back) { tries++; sum++; why = back.why; phase = 'again'; until = t + AGAIN; begin(); phase = 'again'; }
      } else if (t >= until) { if (phase === 'well') { next(); if (over) return null; } else { fresh(); phase = 'do'; } }
      const s = list[i];
      return { step: s, i, of: list.length, text: phase === 'well' ? 'coach.well' : phase === 'again' ? why : s.text, phase, tries };
    },
    /** 這顆鍵現在按得動嗎 @param {string} ref */
    allows: (ref) => over || !begun || !list[i] || ['steer', 'look', 'target.pick'].includes(ref) || /^(sys|tmp)\./.test(ref) || lit(list[i].light, ref),
    /** 跳過這一步 */
    skip() { if (!over && list[i]) next(); },
    /** 整段跳過 */
    quit() { finish('skipped'); },
    get over() { return over; },
  };
}
/** @typedef {ReturnType<typeof makeCoach>} Coach */
/** 幾天沒玩這個座位，下次開場要把按鍵亮一下 */
const RUSTY_DAYS = 30;
/** @param {number | null} last 上次玩（毫秒） @param {number} now */
export const rusty = (last, now) => last !== null && now - last > RUSTY_DAYS * 864e5;
