// 無雙那一條：剩幾個、連殺幾個、下一批還有幾秒從哪邊來。只讀快照的 `rampage`，不自己數；名額滿了寫「待命」，不倒數一個不會準的數。
/** @typedef {import('../padkit/panels/kit.js').Kit} Kit */
/** @typedef {import('../padkit/panels/kit.js').Line} Line */
/** @typedef {import('../public.d.ts').Snapshot} Snapshot */
/** 剩下這麼多秒才開始提醒場長上限 */
const LATE = 60;

/** 這一格要寫什麼；沒開無雙是 null。`turn`＝下一批在機頭的哪一邊（度，0 正前方、90 右手邊），不知道是 null
 * @param {Pick<Snapshot, 'rampage' | 'player'>} snap @returns {{ left: number, combo: number | null, fade: number, next: { sec: number | null, turn: number | null } | null, late: number | null } | null} */
export function hordeOf(snap) {
  const r = snap.rampage; if (!r) return null;
  // 好幾群一起等時講最快的那一群；都在等空位才寫待命
  const soon = r.groups.filter((g) => g.state === 'countdown').sort((a, b) => (a.nextSec ?? 0) - (b.nextSec ?? 0))[0], g = soon ?? r.groups.find((x) => x.state === 'standby');
  const rad = snap.player.unit === null ? undefined : snap.player.stat.hdg, hdg = typeof rad === 'number' ? rad * 180 / Math.PI : null;
  const c = r.combo && r.combo.count > 1 && r.combo.leftSec > 0 ? r.combo : null;
  return {
    left: r.left, combo: c ? c.count : null, fade: c ? Math.min(1, c.leftSec / c.ofSec) : 0,
    next: g ? { sec: soon ? Math.max(0, Math.ceil(soon.nextSec ?? 0)) : null, turn: soon && typeof g.fromDeg === 'number' && hdg !== null ? (Math.round(g.fromDeg - hdg) % 360 + 360) % 360 : null } : null,
    late: r.timeLeftSec <= LATE ? Math.ceil(r.timeLeftSec) : null,
  };
}

/** 擺在雷達右邊、頂端；不擋手指 @param {Kit} kit */
export function makeHorde(kit) {
  const span = () => kit.el('span'), left = span(), combo = span(), next = span(), late = span(), arrow = kit.el('b', '', ['↑']), when = span(), bar = kit.el('i');
  const e = kit.el('div', 'pp-low', [left, combo, next, late]); let on = false;
  Object.assign(e.style, { left: 'calc(17.5% + env(safe-area-inset-left,0px))', top: 'calc(6px + env(safe-area-inset-top,0px))', bottom: 'auto', transform: 'none', maxWidth: '30%', padding: '3px 10px', gap: '2px 10px', flexWrap: 'wrap', pointerEvents: 'none', fontSize: '13px' });
  Object.assign(combo.style, { position: 'relative' }); Object.assign(bar.style, { position: 'absolute', left: '0', bottom: '-1px', height: '2px', width: '100%', background: 'currentColor', transformOrigin: 'left' });
  Object.assign(arrow.style, { marginRight: '4px' }); next.append(arrow, when);
  const word = document.createTextNode(''); combo.append(word, bar); e.setAttribute('role', 'status');
  const was = /** @type {Map<Node, string>} */ (new Map());
  /** 字變了才動網頁 @param {Node} at @param {Line | null} l */
  const put = (at, l) => { const t = l ? kit.word(l) : ''; if (was.get(at) === t) return; was.set(at, t); at.textContent = t; };
  /** @param {HTMLElement} at @param {boolean} v */ const show = (at, v) => { if (at.hidden === v) at.hidden = !v; };
  return {
    /** 每一格叫；沒開無雙、片子播放中、已經收場的給 null @param {Pick<Snapshot, 'rampage' | 'player'> | null} snap */
    frame(snap) {
      const h = snap && hordeOf(snap); if (!!h !== on) { on = !!h; if (on) kit.root.append(e); else e.remove(); } if (!h) return;
      put(left, { text: 'hud.horde.left', args: { n: h.left } });
      show(combo, h.combo !== null); if (h.combo !== null) { put(word, { text: 'hud.horde.combo', args: { n: h.combo } }); bar.style.transform = `scaleX(${h.fade.toFixed(2)})`; }
      show(next, !!h.next); if (h.next) { put(when, h.next.sec === null ? 'hud.horde.standby' : { text: 'hud.horde.next', args: { n: h.next.sec } }); arrow.style.display = h.next.turn === null ? 'none' : 'inline-block'; if (h.next.turn !== null) arrow.style.transform = `rotate(${h.next.turn}deg)`; }
      show(late, h.late !== null); if (h.late !== null) put(late, { text: 'hud.horde.late', args: { n: h.late } });
    },
    close() { on = false; e.remove(); },
  };
}
