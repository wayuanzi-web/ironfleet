// 段落與帶入：前面走過的段的結果，換成這一段的開場。純函式，不改傳進來的東西；`engine/schema/` 組開場時叫它。
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').UnitResult} UnitResult */
/** @typedef {import('../public.d.ts').WorldState} WorldState */
/** 一艘帶進來的樣子；沒寫的格＝用這一段自己的開場狀態。`cap`＝`worst` 裡要看兵器表才換得出來的，最好只到這樣 @typedef {{ zones?: any, flood?: any, heel?: number, fires?: any, ammo?: any, fuel?: number, speed?: number, life?: string, rest?: any, left?: any, cleared?: boolean, cause?: any, cap?: { speedFrac?: number, rudder?: string, power?: 'off', ammo?: number, all?: string } }} Carried */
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
    case 'cleared': return u.cleared ?? (dead(u) || u.left === 'withdrawn');
    default: throw Error('carry 不認得的 state ' + state);
  }
}
/** 換算表：大於等於左邊的數，就用右邊的數（左邊由小到大）；比第一格還小的用第一格 @param {readonly (readonly [number, number])[]} t @param {number} x */
const lookup = (t, x) => (t.findLast(([from]) => x >= from) ?? t[0])[1];

/**
 * 算這一段要帶進來什麼。`B`＝套好補丁的戰役檔；現在這一步是 `run.path` 的最後一筆。
 * @param {ChainRun} run @param {any} B
 * @param {{ settle?: Settle, holds?: (when: any, result: any) => boolean, full?: (unit: string, ammo: Record<string, number>) => number, marksMax?: number }} [core] 用到了沒給就丟例外：`settle`＝`floodSec` 大於 0；`full`＝`count.ammo` 的彈剩幾成（0–1）；`holds`＝`count.when` 在那一段的結果上成不成立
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
      checkWorst(c.worst, c.fields, `${S.id} 帶入 ${c.group}`); const group = names(S, c.group)[0], src = res ? res.units.filter((/** @type {UnitResult} */ u) => names(from, c.group).includes(u.group)) : [];
      if (!src.length) { if (!out.groups[group]) out.groups[group] = { units: [], skipped: true, initial: skip(c.group) }; continue; }
      // 玩家換過機的，每一架一筆，最後一架才是現在這一架
      const role = S.roles?.[group], units = role ? [src.at(-1)] : src, old = out.groups[group]?.skipped === false ? out.groups[group].units : [];
      const mine = role && names(from, /** @type {any} */ (hit.s).role)[0] === units[0].group;
      if (mine && dead(units[0])) { out.groups[group] = { units: [{}], skipped: false, initial: null }; out.from[group] = hit.s.step; continue; }   // 玩家的換一架新的，不帶殘骸
      const seat = role && (mine || group === names(S, now.role ?? '')[0]);                       // 飛出場外是離場，人和飛機都還在：玩家開過的、這一段要開的，下一段照原本的傷與彈接著開
      out.groups[group] = { skipped: false, initial: null, units: units.map((/** @type {any} */ u, /** @type {number} */ i) => {
        const x = /** @type {any} */ ({ ...old[i] }), between = c.between ?? {}, sec = between.floodSec ?? 0; let ship = u;
        if (sec > 0 && !dead(u)) { if (!core.settle) throw Error('段間進水要有 settle（1-7a）'); ship = { ...u, ...core.settle(structuredClone(u), sec, between.counterFlood ?? 'none') }; }
        for (const f of c.fields) if (f === 'alive') { x.life = ship.life === 'dying' ? 'gone' : ship.life; x.rest = ship.life === 'dying' ? ship.rest ?? 'settled' : ship.rest; x.left = u.left === 'not-entered' || (seat && u.left === 'withdrawn') ? null : u.left; if (u.cleared && !seat) x.cleared = true; } else if (FIELDS.includes(f)) x[f] = structuredClone(ship[f]);
        // 段間沉了的照實算，就算沒寫要帶生死
        if (sec > 0 && !dead(u) && dead(ship)) { x.life = 'gone'; x.rest = ship.rest ?? 'settled'; }
        return c.worst ? worst(x, c.worst, i) : x;
      }) };
      out.from[group] = hit.s.step;
    } else if (c.world) {
      if (!res) continue;                                                       // 沒走過：世界照這一段自己的
      for (const k of c.world) { let v = structuredClone(res.worldState[k]); const max = c.max ?? (k === 'marks' ? S.world?.marksMax ?? core.marksMax : undefined); if (max !== undefined && Array.isArray(v) && v.length > max) v = v.slice(-max); out.world[k] = v; }
      out.from[c.world.join('+')] = hit.s.step;
    } else if (c.count) {
      if (!res) { if (!(c.as in out.numbers)) out.numbers[c.as] = Number(skip(c.as)); continue; }
      const q = c.count; if (q.ammo && !core.full) throw Error(`${S.id}：帶入 ${c.as} 要知道彈剩幾成，要有 full`); if (q.when && !core.holds) throw Error(`${S.id}：帶入 ${c.as} 要判前段的條件，要有 holds`);
      const us = (/** @type {any} */ n) => res.units.filter((/** @type {UnitResult} */ u) => names(from, n).includes(u.group));
      out.numbers[c.as] = q.group ? us(q.group).filter((/** @type {UnitResult} */ u) => is(u, q.state ?? 'alive')).length : q.ammo ? (u => u ? /** @type {any} */ (core).full(u.unit, u.ammo) : 0)(us(q.ammo).at(-1)) : /** @type {any} */ (core).holds(q.when, res) ? 1 : 0;
      out.from[c.as] = hit.s.step;
    }
  }
  return out;
}
const RANK = /** @type {Record<string, number>} */ ({ ok: 0, suppressed: 1, destroyed: 2 });
/** `worst` 的每一格要先帶了哪一格才壓得下去；空字串＝不用帶，核心建名冊時照著開 */
const NEEDS = /** @type {Record<string, string>} */ ({ zones: 'zones', members: 'zones', fires: 'fires', heelDeg: 'heel', ammo: 'ammo', fuel: 'fuel', speedFrac: '', rudder: '', power: '' });
/** 寫了也壓不了的，和為什麼 */
const CANNOT = /** @type {Record<string, string>} */ ({ flood: '前段的進水要浮沉模組才比得出來（1-7a）', trimDeg: '縱傾是進水算出來的（1-7a）', hangar: '機庫沒有跟著帶過來（CAP-53）', parked: '甲板上停幾架沒有跟著帶過來（CAP-53）', unstable: '是給檢查工具看的，不是狀態' });
/** 寫的每一格都要有作用，沒有的當場說 @param {any} w @param {readonly string[]} fields @param {string} at */
function checkWorst(w, fields, at) {
  for (const k of Object.keys(w ?? {})) {
    if (CANNOT[k]) throw Error(`${at}：worst 不能寫 ${k}，${CANNOT[k]}`); if (NEEDS[k] === undefined) throw Error(`${at}：worst 不認得 ${k}`);
    if (NEEDS[k] && !fields.includes(NEEDS[k])) throw Error(`${at}：worst 寫了 ${k}，fields 也要帶 ${NEEDS[k]}`);
  }
}
/**
 * 最好只到這樣：帶進來的狀態比 `worst` 好就改用它的，本來就更糟的照舊。`w` 是檔案的寫法（度）。
 * 要看兵器表才換得出來的（幾成速度、舵、電、彈的幾成）放 `cap`，核心建名冊時照著開 @param {any} x @param {any} w @param {number} i 這一隊的第幾個 @returns {Carried}
 */
function worst(x, w, i) {
  if (x.life === 'dying' || x.life === 'gone') return x;
  const o = { ...x }, cap = /** @type {Record<string, any>} */ ({ ...x.cap }), m = w.members ?? {}, all = i < (m.destroyed ?? 0) ? 'destroyed' : i < (m.destroyed ?? 0) + (m.suppressed ?? 0) ? 'suppressed' : 'ok';
  if (w.fuel !== undefined) o.fuel = Math.min(o.fuel, w.fuel);
  if (w.heelDeg !== undefined) { const h = w.heelDeg * Math.PI / 180; if (Math.abs(o.heel) < Math.abs(h)) o.heel = h; }
  if (w.zones || w.members) o.zones = Object.fromEntries(Object.entries(o.zones).map(([k, z]) => { const to = RANK[w.zones?.[k]] > RANK[all] ? w.zones[k] : all; return [k, RANK[to] > RANK[z.state] ? { state: to, hp: to === 'destroyed' ? 0 : z.hp } : z]; }));
  for (const f of w.fires ?? []) { const was = o.fires.find((/** @type {any} */ y) => y.zone === f.zone); if (!was || was.size < f.size) o.fires = [...o.fires.filter((/** @type {any} */ y) => y !== was), { ...f }]; }
  // 帶過來沒寫幾發的是用不完的
  if (typeof w.ammo === 'number') cap.ammo = w.ammo; else if (w.ammo) o.ammo = { ...o.ammo, ...Object.fromEntries(Object.entries(w.ammo).map(([k, n]) => [k, Math.min(o.ammo[k] ?? Infinity, n)])) };
  if (all !== 'ok') cap.all = all; if (w.speedFrac !== undefined) cap.speedFrac = w.speedFrac; if (w.rudder && w.rudder !== 'ok') cap.rudder = w.rudder; if (w.power === 'off') cap.power = 'off';
  return Object.keys(cap).length ? { ...o, cap } : o;
}
/** 分隊的 `count` 寫換算表的，換成幾個 @param {any} count @param {Record<string, number>} numbers @returns {number} */
export function howMany(count, numbers) { if (typeof count === 'number') return count; if (numbers[count.by] === undefined) throw Error('沒有帶入 ' + count.by); return lookup(count.table, numbers[count.by]); }
/**
 * 把帶入的寫進分隊：每一個單位帶的放 `more.carried[]`，核心建名冊時交給行為模組。前段沒了的留在名單上（已經沒了，不佔名額）
 * @template {{ id: string, more: any }} G @param {G} group @param {{ units: Carried[], skipped: boolean, initial: any } | undefined} c @returns {G}
 */
export function applyCarry(group, c) {
  if (!c) return group;
  const more = { ...group.more, ...(c.skipped ? { initial: { ...group.more?.initial, ...c.initial } } : { carried: structuredClone(c.units) }) };
  return { ...group, more };
}
