// 蓋在場面上的兩樣：放沉沒片子時下緣那一條（字幕與「跳過」），和圖形環境中斷時的「正在恢復畫面」、倒數。只管出現與收掉，停不停由外殼決定。
/** @typedef {import('../padkit/panels/kit.js').Kit} Kit */

/** @param {Kit} kit @param {{ skip: () => void, turn: (on: boolean) => void }} o `turn`＝片子開始、結束：鍵要收起來、放回去 */
export function makeFilm(kit, { skip, turn }) {
  const e = kit.el('div', 'pp-low'), say = kit.el('span'), key = kit.btn({ text: 'leave.key.skip', key: 'skip', tap: skip }); e.append(say, key); let was = '', on = false;
  /** 沒有字幕時只留那一顆鍵，不留空框 @param {boolean} v */
  const bare = (v) => { say.hidden = v; Object.assign(e.style, v ? { background: 'none', borderColor: 'transparent', boxShadow: 'none', padding: '0' } : { background: '', borderColor: '', boxShadow: '', padding: '' }); };
  bare(true);
  return {
    /** 每一格叫 @param {{ state: string, say: { key: string, n?: number } | null } | null} cine */
    frame(cine) {
      const play = cine?.state === 'play', now = play && cine.say ? kit.say(`hint.${cine.say.key}`, { n: cine.say.n ?? 0 }) : '';
      if (play !== on) { on = play; if (on) kit.root.append(e); else e.remove(); turn(on); }
      if (now !== was) { say.textContent = was = now; bare(!now); }
    },
    /** 片子放到一半就離開：馬上拿掉，不等下一格 */ close() { on = false; e.remove(); },
  };
}

/** 畫面中斷以後的三種：正在恢復、倒數、救不回來 @param {Kit} kit @param {{ ask: (o: any) => { close(): void }, reload: () => void }} o */
export function makeRepair(kit, { ask, reload }) {
  let now = /** @type {{ close(): void } | null} */ (null);
  const shut = () => { now?.close(); now = null; };
  /** @param {string} cls @param {Node | string} what */
  const show = (cls, what) => { const e = kit.el('div', cls, [what]); e.setAttribute('aria-live', 'assertive'); kit.root.append(e); now = { close: () => e.remove() }; };
  return {
    /** @param {import('../base/life/guard.js').LifeState} state @param {number} left 倒數還有幾秒 */
    say(state, left) {
      shut();
      if (state === 'lost') show('pp-low', kit.el('span', '', [kit.word('load.back')]));
      else if (state === 'count') show('pp-count', String(left));
      else if (state === 'dead') now = ask({ title: 'ask.dead', text: 'ask.dead.text', options: [{ id: 'reload', text: 'ask.dead.go', best: true }], pick: () => { now = null; reload(); } });
    },
    close: shut,
  };
}
