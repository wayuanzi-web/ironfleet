// 分批進場（CAP-95）：同一群的總數固定，打掉一批再進來一批。無雙的 2 倍、3 倍走這裡；一般增援寫成 `batch` 全部、`gapSec` 0 也是同一份。
// 要進來的每一個開場就編進名冊（編號固定、條件數得到、還沒進場的不佔名額也不花模擬時間），這裡只決定「什麼時候、從哪裡、哪幾個」。
import { wrap } from './geom.js';
import { slotOf, station } from './roster.js';
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Squad} Squad */
/** 進場的地方 @typedef {{ at: number[], hdg: number, speed: number }} Door */
/** 進場表的一筆（`schema/` 換好的） @typedef {{ id: string, groups: string[], base: number, total: number, batch: number, liveMax: number, nextAt: number, maxWaitSec: number | null, gapSec: number, lastTogether?: number, from: 'same' | Door[], queue?: { unit: string }[], spots?: Door[], launchFrom?: string | null, stoppedSec?: number | null }} Entry */
/** 要存的 @typedef {ReturnType<typeof beginWaves>} WaveState */

const SEC = 60;
/** 同一批錯開幾步進場 */
const STAGGER = 12;
/** 母艦停飛多久，還沒放出來的就算清掉；和搭載（`hold.js`）同一個數 */
const SHUT = 60 * SEC;
/** 進場的位置已經有東西時往旁邊讓，最多讓幾次 */
const ASIDE = 12;
/** 從母艦放出來時離海面、甲板多高 */
const ALOFT = 60;

/** 開場的狀態 @param {readonly number[][]} pools 名冊排好的：每一筆要進來的，照先後 */
export const beginWaves = pools => pools.map(pool => ({
  /** 還沒叫的，照先後 */ pool: [...pool],
  /** 叫了還沒進場的；`own`＝開場那一批，擺原來的位置 */ due: /** @type {{ unit: number, own: boolean }[]} */ ([]), /** 到第幾步可以進 */ at: 0,
  /** 哪幾隊開始了 */ open: /** @type {string[]} */ ([]), /** 上一批什麼時候進來的 */ last: 0, /** 第幾批、這一批進了幾個、從第幾個進場點、用掉幾個備用位置 */ n: 0, k: 0, from: 0, spot: 0, told: false, /** 母艦從第幾步開始停飛 */ shut: -1,
}));

/**
 * @param {WaveState} W 要存的那一塊
 * @param {object} x 核心給的
 * @param {any} x.setup @param {import('./roster.js').Roster} x.R @param {() => number} x.step @param {any} x.world 地形與水
 * @param {(u: Unit, d: Door | null, batch: number) => void} x.release 放進場；沒給位置的照原來的 @param {(e: Entry, state: 'called' | 'standby', sec: number) => void} x.say
 * @param {(u: Unit) => boolean} x.beaten 打停了沒 @param {(u: Unit, by: Unit) => void} x.grounded 母艦放不出來，當場算清掉 @param {(u: Unit) => boolean} x.deckOut @param {(u: Unit) => boolean} x.deckDead @param {(u: Unit) => number} x.vmax
 */
export function openWaves(W, x) {
  const { R } = x, list = /** @type {Entry[]} */ (x.setup.scale), slots = x.setup.slots;
  /** 每一筆全部的單位：進場過的、還沒進場的 */
  const all = list.map(e => e.groups.flatMap(g => (R.squad(g)?.members ?? []).map(R.by))), of = new Map(list.flatMap((e, i) => e.groups.map(g => [g, i])));
  /** 現在在場的：打停讓出名額的不算 @param {Unit} u */
  const on = u => R.able(u) && !u.idle;
  const live = (/** @type {number} */ i) => { let n = 0; for (const u of all[i]) if (on(u)) n++; return n; };
  /** 這一隊的第一批：能擺幾個就幾個，其餘等補進 @param {string} g */
  function open(g) {
    const i = of.get(g); if (i === undefined) return false; const w = W[i], e = list[i]; if (w.open.includes(g)) return true; w.open.push(g);
    w.pool = w.pool.filter(id => { const u = R.by(id), ok = u.left === null && u.body.life !== 'gone'; if (!ok) u.pool = false; return ok; });   // 前一段就沒了的
    let room = e.liveMax - live(i) - w.due.length; const rest = []; for (const id of w.pool) { if (room > 0 && R.by(id).name === g) { w.due.push({ unit: id, own: true }); room--; } else rest.push(id); }
    w.pool = rest; w.at = x.step(); w.last = x.step(); w.n ||= 1; return true;
  }
  /** 叫下一批 @param {number} i */
  function call(i) {
    const w = W[i], e = list[i], ready = w.pool.filter(id => w.open.includes(R.by(id).name)); if (!ready.length) return;
    const left = Math.ceil(ready.length / e.batch), take = left <= (e.lastTogether ?? 1) ? ready : ready.slice(0, e.batch);
    for (const id of take) w.due.push({ unit: id, own: false }); w.pool = w.pool.filter(id => !take.includes(id)); w.at = x.step() + Math.round(e.gapSec * SEC); w.told = false; w.k = 0; w.n++; if (Array.isArray(e.from)) w.from = (w.from + 1) % e.from.length;
    x.say(e, 'called', e.gapSec);
  }
  /** 這一批從哪裡來；原地補的、從母艦來的也算得出來 @param {number} i @param {Unit} u @returns {Door | null} */
  function door(i, u) {
    const e = list[i], w = W[i];
    if (e.launchFrom) { const c = ship(e); return c && { at: [c.body.pos[0], Math.max(c.body.pos[1] + c.body.box.hi[1], 0) + ALOFT, c.body.pos[2]], hdg: c.body.hdg, speed: u.speed0 || x.vmax(u) * 0.6 }; }
    return Array.isArray(e.from) ? e.from[(w.from + e.from.length - 1) % e.from.length] : { at: u.at, hdg: u.hdg0, speed: u.speed0 };
  }
  /** 還放得出來的母艦 @param {Entry} e @returns {Unit | null} */
  const ship = e => R.ids(e.launchFrom).map(R.by).find(c => R.able(c) && !x.deckOut(c)) ?? null;
  /** 不會動的：先用備用位置，用完了重新啟用打掉的那一處。都沒有就先等 @param {number} i @param {Unit} u @returns {Door | null} */
  function site(i, u) {
    const w = W[i], spots = list[i].spots ?? []; if (w.spot < spots.length) return spots[w.spot++];
    const old = all[i].find(o => o !== u && o.entered && o.cls === u.cls && !R.able(o)); if (!old) return null; old.entered = false; return { at: [...old.body.pos], hdg: old.hdg0, speed: 0 };
  }
  /** 排在同一批的後面、那裡已經有別人，就往旁邊讓 @param {Unit} u @param {Door} d @param {number} k 這一批的第幾個 @returns {Door} */
  function clear(u, d, k) {
    const wide = Math.max(R.squads[u.group].more?.formation?.spacingM ?? 60, u.body.reach * 2 + (slotOf(u.cls) === 'air' ? 20 : 60)), s = Math.sin(d.hdg), c = Math.cos(d.hdg), [right, back] = station({ type: R.squads[u.group].more?.formation?.type, spacingM: wide }, k), at = [0, 0, 0];
    for (let n = 0; n < ASIDE; n++) {
      const r = right + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * wide; at[0] = d.at[0] + c * r - s * back; at[1] = d.at[1]; at[2] = d.at[2] + s * r + c * back;
      if (!R.units.some(o => o !== u && R.here(o) && Math.hypot(o.body.pos[0] - at[0], o.body.pos[1] - at[1], o.body.pos[2] - at[2]) < o.body.reach + u.body.reach)) break;
    }
    if (u.cls === 'vehicle' || u.cls === 'squad') at[1] = x.world.height(at[0], at[2]); return { at, hdg: d.hdg, speed: d.speed };
  }
  /** 放一個進場；還沒有地方可以擺的回 false @param {number} i @param {{ unit: number, own: boolean }} d */
  function put(i, d) {
    const u = R.by(d.unit); let to = /** @type {Door | null} */ (null);
    if (u.cls === 'fixed') { if (!d.own || u.extra) { to = site(i, u); if (!to) return false; } }
    else if (!d.own || u.extra) { const from = d.own ? { at: u.at, hdg: u.hdg0, speed: u.speed0 } : door(i, u); if (!from) return false; to = clear(u, from, d.own ? 0 : W[i].k); }
    // 沒人用的最前面那個位置：隊形才不會越排越遠
    const q = R.squads[u.group], used = new Set(q.members.map(R.by).filter(on).map(o => o.nth)); let nth = 0; while (used.has(nth)) nth++; u.nth = nth;
    u.pool = false; W[i].k++; x.release(u, to, W[i].n); return true;
  }
  /** 船被打停滿幾秒：留在原地，不再開火、不佔名額 @param {number} i */
  function idle(i) {
    const sec = list[i].stoppedSec === undefined ? 20 : list[i].stoppedSec; if (sec === null) return;
    for (const u of all[i]) if (slotOf(u.cls) === 'ship' && !u.idle && R.able(u)) { if (!u.cleared || !x.beaten(u)) { u.stopAt = -1; continue; } if (u.stopAt < 0) u.stopAt = x.step(); if (x.step() - u.stopAt >= sec * SEC) u.idle = true; }
  }
  /** 母艦停飛、沉了：後面的不再放 @param {number} i */
  function carrier(i) {
    const e = list[i], w = W[i]; if (!e.launchFrom || ship(e)) { w.shut = -1; return; } if (w.shut < 0) w.shut = x.step();
    const own = R.ids(e.launchFrom).map(R.by); if (x.step() - w.shut < SHUT && own.some(c => R.able(c) && !x.deckDead(c))) return;
    for (const id of [...w.due.map(d => d.unit), ...w.pool]) { const u = R.by(id); u.pool = false; x.grounded(u, own[0]); } w.due = []; w.pool = [];
  }
  return {
    /** 這一隊歸進場表管就開始它的第一批，回 true @param {string} g */ open,
    /** 每一步看一次。`first`＝開場擺好，不錯開 @param {boolean} [first] */
    each(first) {
      const n = x.step(); let room = /** @type {any} */ (null);
      for (let i = 0; i < W.length; i++) {
        const w = W[i], e = list[i]; if (w.open.length < e.groups.length) for (const g of e.groups) if (!w.open.includes(g) && R.squad(g)?.members.some(k => R.by(k).came)) open(g);
        if (!w.open.length) continue; idle(i); if (w.pool.length || w.due.length) carrier(i);
        if (!w.due.length) { if (w.pool.length && (live(i) <= e.nextAt || (e.maxWaitSec !== null && n - w.last >= e.maxWaitSec * SEC))) call(i); if (!w.due.length) continue; }
        if (n < w.at) continue; room ??= R.used(); let now = live(i);
        while (w.due.length) {
          const d = w.due[0], s = slotOf(R.by(d.unit).cls);
          if (now >= e.liveMax || (R.by(d.unit).presence === 'full' && room[s] >= slots[s]) || !put(i, d)) { if (!w.told) { w.told = true; x.say(e, 'standby', 0); } break; }
          w.due.shift(); w.last = n; now++; room[s]++; if (!first && w.due.length) { w.at = n + STAGGER; break; }
        }
      }
    },
    /** 這一方的敵人還會再來 @param {(side: string) => boolean} foe */
    more: foe => W.some((w, i) => w.open.length > 0 && w.due.length + w.pool.length > 0 && foe(/** @type {Squad} */ (R.squad(list[i].groups[0])).side)),
    /** 結算用：清掉幾批、一共幾批。照清掉的數量折算，全清光才會等於總批數 @returns {[number, number]} */
    done() { let n = 0, of = 0; for (const v of this.view([0, 0, 0])) { const b = Math.max(1, v.batches); of += b; n += v.total ? Math.floor(v.cleared * b / v.total) : b; } return [n, of]; },
    /** 給畫面：每一群一筆 @param {ArrayLike<number>} eye 從哪裡看方向 */
    view: eye => W.map((w, i) => {
      const e = list[i], n = x.step(), units = all[i], came = units.filter(u => u.came).length, left = w.pool.length, waits = w.due.length > 0, to = waits ? R.by(w.due[0].unit) : null, d = to && (to.cls === 'fixed' ? null : door(i, to));
      return { group: e.id, total: units.length, cleared: units.filter(u => u.cleared).length, entered: came, batch: w.n, batches: w.n + Math.max(0, Math.ceil(left / e.batch) - Math.min(e.lastTogether ?? 1, Math.ceil(left / e.batch)) + (left ? 1 : 0)),
        state: /** @type {'countdown' | 'standby' | 'idle'} */ (!waits ? 'idle' : n < w.at && !w.told && !w.k ? 'countdown' : 'standby'), nextSec: waits && n < w.at && !w.told && !w.k ? (w.at - n) / SEC : null, fromDeg: d ? (wrap(Math.atan2(d.at[0] - eye[0], eye[2] - d.at[2])) * 180 / Math.PI + 360) % 360 : null };
    }),
    /** 這一隊歸進場表管 @param {string} g */ has: g => of.has(g),
  };
}
