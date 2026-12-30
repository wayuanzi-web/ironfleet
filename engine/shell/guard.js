// 失敗表：別人的程式丟例外時怎麼辦。玩法零件記數字的那一半壞了，不再叫它、輸贏不變；畫面零件連 3 格壞就關掉；座位壞了停下來給重來。測試與草稿（`draft`）一律直接停。
/** @typedef {import('../public.d.ts').ModeRules} ModeRules */
/** @typedef {import('../public.d.ts').ViewPart} ViewPart */
/** @typedef {import('../public.d.ts').SimEvent} SimEvent */
/** @typedef {import('../public.d.ts').FrameInfo} FrameInfo */
/** @typedef {import('../public.d.ts').Snapshot} Snapshot */
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** 記一筆：哪裡、出了什麼事 @typedef {(where: string, error: unknown) => void} Note */

/** 畫面零件連續幾格出錯就關掉 */
export const STRIKES = 3;

/**
 * 玩法零件的 `rules` 包一層：丟過一次就不再叫，結算少那一張圖（`end` 回 null）。核心照常跑，輸贏、星星、分數都不受影響
 * @param {ModeRules} rules @param {{ draft?: boolean, note: Note }} o @returns {ModeRules & { readonly dead: boolean }}
 */
export function guardRules(rules, { draft = false, note }) {
  let dead = false;
  /** @template T @param {string} what @param {() => T} f @param {T} or @returns {T} */
  const safe = (what, f, or) => {
    if (dead) return or;
    try { return f(); } catch (e) { if (draft) throw e; dead = true; note(`rules.${what}`, e); return or; }
  };
  const { onEvent, tick } = rules;
  return {
    id: rules.id, get dead() { return dead; },
    start: (c) => safe('start', () => rules.start(c), {}),
    ...(onEvent && { onEvent: (c, s, e) => { safe('onEvent', () => { onEvent.call(rules, c, s, e); }, undefined); } }),
    ...(tick && { tick: (c, s) => { safe('tick', () => { tick.call(rules, c, s); }, undefined); } }),
    end: (c, s) => safe('end', () => rules.end(c, s), null),
  };
}

/** `vital`＝沒有它就不能玩（座位） @typedef {{ name: string, part: ViewPart, vital?: boolean }} Named */
/**
 * 一段裡全部的畫面零件，照生命週期一起叫：load → start →（onEvent、frame）× N → end → dispose。
 * @param {readonly Named[]} list @param {{ draft?: boolean, note: Note, broken: (name: string, error: unknown) => void }} o `broken`＝沒有它不能玩的那一個壞了
 */
export function guardParts(list, { draft = false, note, broken }) {
  const all = list.map((x) => ({ ...x, on: true, bad: 0, gone: false }));
  /** 收掉一個；一定會叫，而且只叫一次 @param {typeof all[number]} x */
  const drop = (x) => {
    x.on = false; if (x.gone) return; x.gone = true;
    try { x.part.dispose(); } catch (e) { note(`${x.name}.dispose`, e); if (draft) throw e; }
  };
  /** 叫一次；回傳有沒有出錯 @param {typeof all[number]} x @param {string} what @param {() => void} f */
  const call = (x, what, f) => {
    try { f(); return false; } catch (e) {
      if (draft) throw e;
      note(`${x.name}.${what}`, e);
      if (x.vital) { x.on = false; broken(x.name, e); }
      return true;
    }
  };
  return {
    /** 有一個拒絕就整個拒絕：載入頁寫原因、給重試 */
    async load() { await Promise.all(all.map((x) => x.part.load())); },
    /** @param {Snapshot} snap */ start(snap) { for (const x of all) if (x.on && call(x, 'start', () => x.part.start(snap)) && !x.vital) drop(x); },
    /** 一格：事件照發生順序，再畫 @param {readonly SimEvent[]} events @param {FrameInfo} f */
    frame(events, f) {
      for (const x of all) {
        let hurt = false;
        for (const e of events) if (x.on && call(x, 'onEvent', () => x.part.onEvent(e))) hurt = true;
        if (x.on && call(x, 'frame', () => x.part.frame(f))) hurt = true;
        x.bad = hurt ? x.bad + 1 : 0;
        if (x.on && x.bad >= STRIKES) drop(x);
      }
    },
    /** @param {BattleResult} result */ end(result) { for (const x of all) { if (!x.on) continue; try { x.part.end(result); } catch (e) { note(`${x.name}.end`, e); if (draft) throw e; } } },
    /** 每一個都收得到，前面的壞了不擋後面的 */
    dispose() { const bad = /** @type {unknown[]} */ ([]); for (const x of all) try { drop(x); } catch (e) { bad.push(e); } if (bad.length) throw bad[0]; },
    /** 還活著的 */ get alive() { return all.filter((x) => x.on).map((x) => x.name); },
  };
}
/** @typedef {ReturnType<typeof guardParts>} Parts */
