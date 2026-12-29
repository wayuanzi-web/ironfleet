// 「誰要的東西」：三層 app、chain、seg。關掉一層＝裡面每一樣減一次引用；減到 0，記憶體夠就先留一段，下一段用得到不必重抓。
import { LoadError, closed, isClosed } from './fetch.js';
/** @typedef {import('../../public.d.ts').Scope} Scope */
/** @typedef {import('../../public.d.ts').ScopeLevel} ScopeLevel */
/** @typedef {import('../../public.d.ts').ModelTier} ModelTier */
/** @typedef {import('../../public.d.ts').ModelHandle} ModelHandle */
/** @typedef {import('../../public.d.ts').Json} Json */
/**
 * 一樣東西。`value` 好了才算拿到；`free` 真的放掉；`want` 有人要更細的一層（回傳收回）；`solo`＝引用歸零就立刻放，不留（地形：兩份不可以同時在）
 * @typedef {{ value: Promise<any>, free: () => void, want?: (tier: ModelTier) => () => void, solo?: boolean }} Res
 */
/** @typedef {(id: string, signal: AbortSignal) => Res} Opener */
/** @typedef {{ key: string, refs: number, res: Res, stop: AbortController, gen: number, ready: boolean }} Entry */
/** 內部用的多幾支：開下一層、拿別種東西、會自動收的監聽與計時
 * @typedef {Scope & { open(level: ScopeLevel): FullScope, take(kind: string, id: string): Promise<any>, on(target: EventTarget, type: string, fn: (e: any) => void, o?: AddEventListenerOptions): void, every(sec: number, fn: () => void): void, readonly closed: boolean }} FullScope
 */

/** @param {{ kinds: Record<string, Opener>, roomy: () => boolean, note?: (what: string, detail: unknown) => void }} parts */
export function makeStore({ kinds, roomy, note = () => {} }) {
  /** @type {Map<string, Entry>} */
  const all = new Map();
  let gen = 0;
  /** @param {Entry} e */
  const drop = e => { if (all.get(e.key) === e) all.delete(e.key); e.stop.abort(); try { e.res.free(); } catch (x) { note('free', x); } };
  /** @param {Entry} e */
  const less = e => {
    if (--e.refs > 0) return;
    e.gen = gen;
    if (!e.ready || e.res.solo || !roomy()) drop(e);
  };
  /** 沒人要而且放了一段以上的放掉；`force`＝沒人要的全部放掉 */
  const sweep = (force = false) => { for (const e of [...all.values()]) if (e.refs === 0 && (force || e.gen < gen - 1)) drop(e); };

  /** @param {string} kind @param {string} id */
  function hold(kind, id) {
    const key = `${kind}:${id}`;
    let e = all.get(key);
    if (!e) {
      const make = kinds[kind]; if (!make) throw Error(`沒有「${kind}」這一種東西`);
      const stop = new AbortController();
      /** @type {Entry} */
      const me = { key, refs: 0, res: make(id, stop.signal), stop, gen, ready: false }; e = me;
      all.set(key, me);
      // 失敗的不留著，下一次要就是重抓
      me.res.value.then(() => { me.ready = true; }, () => { if (all.get(key) === me) drop(me); });
    }
    e.refs++;
    return e;
  }

  /** @param {ScopeLevel} level @param {FullScope | null} parent @returns {FullScope} */
  function scope(level, parent) {
    let shut = false;
    /** @type {(() => void)[]} */
    const end = [];
    /** @type {Set<FullScope>} */
    const kids = new Set();
    /** @type {(e: Error) => void} */
    let cut = () => {};
    const gone = new Promise((_, no) => { cut = no; }); gone.catch(() => {});
    /** @param {string} kind @param {string} id @param {ModelTier} [want] */
    const take = async (kind, id, want) => {
      if (shut) throw closed();
      const e = hold(kind, id), undo = want && e.res.want?.(want);
      let mine = true;
      const back = () => { if (!mine) return; mine = false; undo?.(); less(e); };
      end.push(back);
      try { return await Promise.race([e.res.value, gone]); } catch (x) {
        back();
        if (shut || isClosed(x)) throw closed();
        throw x instanceof LoadError ? x : new LoadError('parse', id, x);
      }
    };
    /** @type {FullScope} */
    const me = {
      level, get closed() { return shut; },
      model: (id, want) => take('model', id, want),
      json: id => take('json', id),
      audio: async id => { try { await take('audio', id); } catch (x) { if (isClosed(x)) throw x; note('audio', id); } },
      take: (kind, id) => take(kind, id),
      onClose(fn) { if (shut) { try { fn(); } catch (x) { note('close', x); } } else end.push(fn); },
      on(target, type, fn, o) { if (shut) return; target.addEventListener(type, fn, o); end.push(() => target.removeEventListener(type, fn, o)); },
      every(sec, fn) { if (shut) return; const t = setInterval(fn, sec * 1000); end.push(() => clearInterval(t)); },
      open(l) { if (shut) throw closed(); if (l === 'seg') { gen++; sweep(); } const k = scope(l, me); kids.add(k); k.onClose(() => kids.delete(k)); return k; },
      close() {
        if (shut) return;
        shut = true; cut(closed());
        for (const k of [...kids]) k.close();
        while (end.length) { try { end.pop()?.(); } catch (x) { note('close', x); } }
      },
    };
    return me;
  }
  return {
    root: () => scope('app', null), sweep,
    /** 沒人要、還留著的有幾樣 */
    get spare() { let n = 0; for (const e of all.values()) if (e.refs === 0) n++; return n; },
    get size() { return all.size; },
    list: () => [...all.values()].map(e => ({ key: e.key, refs: e.refs })),
  };
}
