// 段落與帶入：前面走過的段的結果，換成這一段的開場。純函式，不改傳進來的東西；`engine/schema/` 組開場時叫它。
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').UnitResult} UnitResult */
/** @typedef {import('../public.d.ts').WorldState} WorldState */
/** 一艘帶進來的樣子；沒寫的格＝用這一段自己的開場狀態 @typedef {{ zones?: any, flood?: any, heel?: number, fires?: any, ammo?: any, fuel?: number, speed?: number, life?: string, rest?: any, left?: any, cause?: any }} Carried */
/** 段間只跑浮沉：0-5a 第 17 題的 `settle` @typedef {(ship: any, sec: number, counterFlood: 'finish' | 'none') => any} Settle */

const FIELDS = ['zones', 'flood', 'heel', 'fires', 'ammo', 'fuel', 'speed', 'cause'];
const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);

/** 這個名字是哪幾隊：分隊、角色（`shareWith` 找被共用的那一個）、合稱 @param {any} seg @param {any} name @returns {string[]} */
function names(seg, name) {
  const role = /** @returns {string} */ (/** @type {string} */ r) => seg?.roles?.[r]?.shareWith ? role(seg.roles[r].shareWith) : r;
  return [name].flat().flatMap(n => seg?.sets?.[n] ?? [role(n)]);
}
const dead = (/** @type {UnitResult} */ u) => u.life === 'dying' || u.life === 'gone';
/** 一個單位算不算那種結局 @param {UnitResult} u @param {string} state */
function is(u, state) {
  const z = Object.values(u.zones);
  switch (state) {
    case 'alive': return !dead(u) && u.left !== 'withdrawn';
    case 'ok': return !dead(u) && z.every(x => x.state === 'ok');
    case 'suppressed': return !dead(u) && z.some(x => x.state === 'suppressed') && !z.some(x => x.state === 'destroyed');
    case 'destroyed': return dead(u) || (z.length > 0 && z.every(x => x.state === 'destroyed'));
    case 'sunk': return dead(u);
    case 'withdrawn': return u.left === 'withdrawn';
    case 'cleared': return dead(u) || u.left === 'withdrawn';
    default: throw Error('carry 不認得的 state ' + state);
  }
}
/** 換算表：左邊由小到大，中間內插，兩頭照最邊的 @param {readonly (readonly [number, number])[]} t @param {number} x */
export function lookup(t, x) {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const [a, p] = t[i - 1], [b, q] = t[i]; return p + (q - p) * (x - a) / (b - a); }
  return /** @type {any} */ (t.at(-1))[1];
}

/**
 * 算這一段要帶進來什麼。`B`＝套好補丁的戰役檔；現在這一步是 `run.path` 的最後一筆。
 * @param {ChainRun} run @param {any} B
 * @param {{ settle?: Settle, holds?: (when: any, result: any) => boolean, full?: (unit: string, ammo: Record<string, number>) => number, marksMax?: number }} [core] `settle` 沒給而 `floodSec` 大於 0 就丟例外；`full`＝彈剩幾成；`holds`＝`count.when` 在那一段的結果上成不成立
 * @returns {{ groups: Record<string, { units: Carried[], skipped: boolean, initial: any }>, world: Partial<WorldState>, numbers: Record<string, number>, from: Record<string, string> }}
 *   `groups`：分隊 → 每一個單位帶什麼；沒走過來源的 `skipped` 是真、`initial` 是 `ifSkipped` 寫的。`numbers`：`count` 的 `as` → 數字。`from`：從哪一步拿的
 */
export function carryIn(run, B, core = {}) {
  const now = /** @type {any} */ (run.path.at(-1)), S = byId(B.segments, now.seg), out = { groups: /** @type {any} */ ({}), world: /** @type {any} */ ({}), numbers: /** @type {any} */ ({}), from: /** @type {any} */ ({}) };
  const past = run.path.slice(0, -1).map((s, i) => ({ s, i })).filter(({ s }) => s.kind === 'seg' && s.result);
  /** `from` 寫步驟代號＝那一步；寫段＝最近走過的那一次 @param {string} from */
  const find = from => past.findLast(({ s }) => s.step === from) ?? past.findLast(({ s }) => /** @type {any} */ (s).seg === from);
  const skip = (/** @type {string} */ k) => { if (S.ifSkipped?.[k] === undefined) throw Error(`${S.id}：${k} 沒有前段可接，ifSkipped 也沒寫`); return structuredClone(S.ifSkipped[k]); };
  // 同一格有好幾筆都走過：用最晚走過的，和寫的先後無關
  const list = (S.carry ?? []).map((/** @type {any} */ c) => ({ c, hit: find(c.from) })).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.hit?.i ?? -1) - (b.hit?.i ?? -1));
  for (const { c, hit } of list) {
    const res = hit?.s.result, from = hit && byId(B.segments, hit.s.seg);
    if (c.group) {
      const group = names(S, c.group)[0], src = res ? res.units.filter((/** @type {UnitResult} */ u) => names(from, c.group).includes(u.group)) : [];
      if (!src.length) { if (!out.groups[group]) out.groups[group] = { units: [], skipped: true, initial: skip(c.group) }; continue; }
      // 玩家換過機的，每一架一筆，最後一架才是現在這一架
      const role = S.roles?.[group], units = role ? [src.at(-1)] : src, old = out.groups[group]?.skipped === false ? out.groups[group].units : [];
      const mine = role && names(from, /** @type {any} */ (hit.s).role)[0] === units[0].group;
      if (mine && dead(units[0])) { out.groups[group] = { units: [{}], skipped: false, initial: null }; out.from[group] = hit.s.step; continue; }   // 玩家的換一架新的，不帶殘骸
      out.groups[group] = { skipped: false, initial: null, units: units.map((/** @type {any} */ u, /** @type {number} */ i) => {
        const x = /** @type {any} */ ({ ...old[i] }), between = c.between ?? {}, sec = between.floodSec ?? 0; let ship = u;
        if (sec > 0 && !dead(u)) { if (!core.settle) throw Error('段間進水要有 settle（1-7a）'); ship = { ...u, ...core.settle(structuredClone(u), sec, between.counterFlood ?? 'none') }; }
        for (const f of c.fields) if (f === 'alive') { x.life = ship.life === 'dying' ? 'gone' : ship.life; x.rest = ship.life === 'dying' ? ship.rest ?? 'settled' : ship.rest; x.left = u.left === 'not-entered' ? null : u.left; } else if (FIELDS.includes(f)) x[f] = structuredClone(ship[f]);
        // 段間沉了的照實算，就算沒寫要帶生死
        if (sec > 0 && !dead(u) && dead(ship)) { x.life = 'gone'; x.rest = ship.rest ?? 'settled'; }
        return c.worst ? worst(x, c.worst) : x;
      }) };
      out.from[group] = hit.s.step;
    } else if (c.world) {
      if (!res) continue;                                                       // 沒走過：世界照這一段自己的
      for (const k of c.world) { let v = structuredClone(res.worldState[k]); const max = c.max ?? (k === 'marks' ? S.world?.marksMax ?? core.marksMax : undefined); if (max !== undefined && Array.isArray(v) && v.length > max) v = v.slice(-max); out.world[k] = v; }
      out.from[c.world.join('+')] = hit.s.step;
    } else if (c.count) {
      if (!res) { if (!(c.as in out.numbers)) out.numbers[c.as] = Number(skip(c.as)); continue; }
      const q = c.count, us = (/** @type {any} */ n) => res.units.filter((/** @type {UnitResult} */ u) => names(from, n).includes(u.group));
      out.numbers[c.as] = q.group ? us(q.group).filter((/** @type {UnitResult} */ u) => is(u, q.state ?? 'alive')).length : q.ammo ? (u => u ? core.full ? core.full(u.unit, u.ammo) : Object.values(u.ammo).reduce((/** @type {number} */ a, /** @type {any} */ b) => a + b, 0) : 0)(us(q.ammo).at(-1)) : core.holds?.(q.when, res) ? 1 : 0;
      out.from[c.as] = hit.s.step;
    }
  }
  return out;
}
/** 最差只到這樣：帶進來的比它還糟就用它（人為設的下限，免得前段打太爛後段玩不下去） @param {any} x @param {any} w @returns {Carried} */
function worst(x, w) {
  const o = { ...x }, rank = /** @type {Record<string, number>} */ ({ ok: 0, suppressed: 1, destroyed: 2 });
  if (typeof w.fuel === 'number' && o.fuel !== undefined) o.fuel = Math.max(o.fuel, w.fuel);
  if (w.heelDeg !== undefined && o.heel !== undefined) { const m = Math.abs(w.heelDeg) * Math.PI / 180; o.heel = Math.max(-m, Math.min(m, o.heel)); }
  if (o.zones && w.zones) o.zones = Object.fromEntries(Object.entries(o.zones).map(([k, z]) => [k, w.zones[k] && rank[/** @type {any} */ (z).state] > rank[w.zones[k]] ? { state: w.zones[k], hp: w.zones[k] === 'ok' ? 1 : /** @type {any} */ (z).hp } : z]));
  if (o.ammo && w.ammo && typeof w.ammo === 'object') o.ammo = Object.fromEntries(Object.entries({ ...w.ammo, ...o.ammo }).map(([k, v]) => [k, Math.max(/** @type {number} */ (v), w.ammo[k] ?? 0)]));
  return o;
}
/** 分隊的 `count` 寫換算表的，換成幾個（四捨五入） @param {any} count @param {Record<string, number>} numbers @returns {number} */
export function howMany(count, numbers) { if (typeof count === 'number') return count; if (numbers[count.by] === undefined) throw Error('沒有帶入 ' + count.by); return Math.round(lookup(count.table, numbers[count.by])); }
/**
 * 把帶入的寫進分隊：每一個單位帶的放 `more.carried[]`，核心建名冊時交給行為模組。前段沒了的留在名單上（已經沒了，不佔名額）
 * @template {{ id: string, more: any }} G @param {G} group @param {{ units: Carried[], skipped: boolean, initial: any } | undefined} c @returns {G}
 */
export function applyCarry(group, c) {
  if (!c) return group;
  const more = { ...group.more, ...(c.skipped ? { initial: { ...group.more?.initial, ...c.initial } } : { carried: structuredClone(c.units) }) };
  return { ...group, more };
}
