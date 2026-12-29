// 戰場時間表：條件成立就做一次。動作只改核心的狀態或發事件；存檔還原後不會重做。
/** 時間表走到哪（進存檔） @typedef {ReturnType<typeof beginTime>} TimeState */
export const beginTime = () => ({
  /** 事件代號 → 第幾步做的 */ fired: /** @type {Record<string, number>} */ ({}),
  /** 正在慢慢變的環境 */ ramps: /** @type {{ key: string, from: number, to: number, at: number, until: number }[]} */ ([]),
  /** 還開著的選擇 */ open: /** @type {{ id: string, until: number | null }[]} */ ([]), chose: /** @type {Record<string, string>} */ ({}),
  /** 遲到的震波、爆炸 */ late: /** @type {{ at: number, what: any }[]} */ ([]),
  /** 時間表寫的收場 */ end: /** @type {'end' | 'ask' | 'script-win' | 'script-lose' | null} */ (null),
  /** 時間表換過的任務條；沒換過是 undefined */ bar: /** @type {any} */ (undefined),
});
/** 會做的動作 */
export const ACTS = ['spawn', 'order', 'env', 'area', 'area-off', 'power', 'light', 'zone', 'report', 'bar', 'choice', 'fx', 'blast', 'end'];
/** 沒寫 `seconds` 的選擇倒數幾秒 */
const CHOICE_SEC = 20;
const list = (/** @type {any} */ v) => [v].flat();

/**
 * @param {readonly any[]} events @param {readonly any[]} choices 這一段的選擇
 * @param {TimeState} T
 * @param {{ seen: (c: any) => boolean, fired: (id: string) => void, enter: (group: string) => void, order: (c: any) => void, env: any, area: (a: any) => void, areaOff: (id: string) => void,
 *   set: (group: string, what: 'power' | 'light' | 'zone', value: any) => void, report: (a: any) => void, blast: (a: any) => void, ask: () => void, emit: (kind: 'choice', data: any) => void }} x
 */
export function timeline(events, choices, T, x) {
  /** @param {any} a @param {number} step */
  function act(a, step) {
    if (a.spawn !== undefined) for (const g of list(a.spawn)) x.enter(g);
    else if (a.order !== undefined) { for (const g of list(a.order)) x.order({ ...a.to, to: g }); }
    else if (a.group !== undefined && typeof a.order === 'object') x.order({ ...a.order, to: a.group });
    else if (a.env) { for (const [k, v] of Object.entries(a.env)) if (a.overSec && typeof v === 'number' && typeof x.env[k] === 'number') T.ramps.push({ key: k, from: x.env[k], to: v, at: step, until: step + Math.round(a.overSec * 60) }); else x.env[k] = structuredClone(v); }
    else if (a.area) x.area(a.area);
    else if (a['area-off']) x.areaOff(a['area-off']);
    else if (a.power !== undefined) for (const g of list(a.power)) x.set(g, 'power', a.to ?? 'off');
    else if (a.light !== undefined) for (const g of list(a.light)) x.set(g, 'light', { what: a.what ?? 'all', to: a.to ?? 'on' });
    else if (a.zone !== undefined) for (const g of list(a.zone)) x.set(g, 'zone', a.set);
    else if (a.report) x.report(a);
    else if ('bar' in a) T.bar = a.bar;
    else if (a.choice) { const c = choices.find(k => k.id === a.choice), sec = c.seconds === undefined ? CHOICE_SEC : c.seconds; T.open.push({ id: a.choice, until: sec === null ? null : step + Math.round(sec * 60) }); x.emit('choice', { id: a.choice }); }
    else if (a.fx) x.blast({ fx: a.fx, at: a.at, sec: a.sec, chargeKg: 0 });
    else if (a.blast) { const late = a.blast.delaySec ?? 0; if (late > 0) T.late.push({ at: step + Math.round(late * 60), what: a.blast }); else x.blast(a.blast); }
    else if (a.end) { T.end ??= a.end === 'win' ? 'script-win' : a.end === 'lose' ? 'script-lose' : a.ask ? 'ask' : 'end'; if (T.end === 'ask') x.ask(); }
  }
  /** 選好了；過期或沒有這個選項回 false @param {string} id @param {string} picked @param {number} step */
  function pick(id, picked, step) {
    const i = T.open.findIndex(o => o.id === id), o = choices.find(c => c.id === id)?.options.find((/** @type {any} */ k) => k.id === picked); if (i < 0 || !o) return false;
    T.open.splice(i, 1); T.chose[id] = picked; x.emit('choice', { id, picked }); for (const e of o.effect ?? []) if (e.group && e.order) x.order({ ...e.order, to: e.group }); else act(e, step);
    return true;
  }
  return {
    pick,
    /** 每一步：漸變、遲到的爆炸、選擇過期 @param {number} step */
    each(step) {
      if (T.ramps.length) { for (const r of T.ramps) x.env[r.key] = step >= r.until ? r.to : r.from + (r.to - r.from) * (step - r.at) / (r.until - r.at); T.ramps = T.ramps.filter(r => step < r.until); }
      if (T.late.length) { const due = T.late.filter(l => step >= l.at); if (due.length) { T.late = T.late.filter(l => step < l.at); for (const l of due) x.blast(l.what); } }
      for (const o of [...T.open]) if (o.until !== null && step >= o.until) pick(o.id, choices.find(c => c.id === o.id).default, step);
    },
    /** 每 6 步看一次條件；照寫的先後 @param {number} step */
    look(step) { for (const e of events) if (T.fired[e.id] === undefined && x.seen(e.when)) { T.fired[e.id] = step; x.fired(e.id); for (const a of list(e.do)) act(a, step); } },
    /** 還會不會再放人進來：有沒做過的 `spawn` */
    more: () => events.some(e => T.fired[e.id] === undefined && list(e.do).some(a => a.spawn !== undefined)),
  };
}
