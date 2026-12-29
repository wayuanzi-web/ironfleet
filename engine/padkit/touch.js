// 把瀏覽器的手指、滑鼠、鍵盤、體感接到 input.js。跳出去、失焦、被系統取消都會全部放開。
import { makeTilt } from './stick.js';
/** @typedef {import('./input.js').Input} Input */

/** @param {HTMLElement} el 整塊接手指的 @param {Input} input @param {{ active?: () => boolean }} [o] active＝現在收不收（面板開著時不收） @returns {() => void} 拆掉 */
export function listen(el, input, { active = () => true } = {}) {
  const off = new AbortController(), { signal } = off, win = el.ownerDocument.defaultView ?? window;
  const at = (/** @type {PointerEvent} */ e) => { const b = el.getBoundingClientRect(); return /** @type {const} */ ([e.clientX - b.left, e.clientY - b.top]); };
  /** @param {string} name @param {(e: any) => void} f @param {EventTarget} [on] */
  const on = (name, f, on = el) => on.addEventListener(name, f, { signal, passive: false });
  on('pointerdown', (/** @type {PointerEvent} */ e) => {
    if (!active() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* 已經放開的手指 */ }
    input.down(e.pointerId, ...at(e), e.timeStamp / 1000);
  });
  on('pointermove', (e) => { if (active()) input.move(e.pointerId, ...at(e), e.timeStamp / 1000); });
  on('pointerup', (e) => input.up(e.pointerId, e.timeStamp / 1000));
  for (const n of ['pointercancel', 'lostpointercapture']) on(n, (e) => input.cancel(e.pointerId, e.timeStamp / 1000));
  for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart', 'dblclick']) on(n, (e) => { if (e.cancelable) e.preventDefault(); });
  on('keydown', (/** @type {KeyboardEvent} */ e) => { if (active() && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && input.key(e.key, true, e.timeStamp / 1000)) e.preventDefault(); }, win);
  on('keyup', (e) => { input.key(e.key, false, e.timeStamp / 1000); }, win);
  on('blur', () => input.releaseAll(), win);
  on('pagehide', () => input.releaseAll(), win);
  on('visibilitychange', () => { if (el.ownerDocument.hidden) input.releaseAll(); }, el.ownerDocument);
  return () => { input.releaseAll(); off.abort(); };
}

/** 體感。`ask()` 一定要在玩家按下按鈕的那一刻叫（iPhone 的規定）；拿不到就回傳 false，由設定頁說明並退回搖桿 */
export function tiltSource(win = window) {
  const tilt = makeTilt();
  /** @type {{x: number, y: number, z: number} | null} */
  let g = null;
  let last = 0;
  const hear = (/** @type {DeviceMotionEvent} */ e) => { const a = e.accelerationIncludingGravity; g = a && a.x !== null && a.y !== null && a.z !== null ? { x: a.x, y: a.y, z: a.z } : g; };
  return {
    /** @returns {Promise<boolean>} */
    async ask() {
      const M = /** @type {{requestPermission?: () => Promise<string>} | undefined} */ (/** @type {unknown} */ (win.DeviceMotionEvent));
      if (!M) return false;
      try { if (M.requestPermission && (await M.requestPermission()) !== 'granted') return false; } catch { return false; }
      win.addEventListener('devicemotion', hear);
      await new Promise((r) => setTimeout(r, 600));
      if (!g) win.removeEventListener('devicemotion', hear);
      return !!g;
    },
    center: () => tilt.center(),
    /** @param {number} t 秒 @param {{sens?: import('./stick.js').Level, invert?: boolean}} [o] */
    read(t, o) { const dt = t - last; last = t; return g ? tilt.read(g, win.screen?.orientation?.angle ?? 0, dt, o) : null; },
    close: () => win.removeEventListener('devicemotion', hear),
  };
}
