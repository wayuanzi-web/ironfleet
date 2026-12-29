// 按鍵圖：從座位檔與版面檔畫出「哪一格是什麼」。版面、左右對調、字級都照現在的設定，不另外畫一張圖。
import { bindsAt, place } from '../layout.js';
import { binds, press } from '../seat.js';
import { keyText, widthOf } from '../text.js';
/** @param {import('./kit.js').Kit} kit @param {{ spec: import('../../public.d.ts').SeatSpec, layout: import('../../public.d.ts').LayoutFile, mirror?: boolean, keys?: import('../seat.js').Keys, width: number, phase?: string, lit?: readonly string[] }} o
 *  keys＝現在快照的（字跟著武器變）；lit＝要亮起來的動作 */
export function keymap(kit, { spec, layout, mirror = false, keys = {}, width, phase = 'main', lit = [] }) {
  const W = 844, H = 390, k = width / W, { lang, type } = kit.data;
  const boxes = place(layout, { w: W, h: H, l: 0, r: 0, b: 0 }, { mover: spec.mover, flip: mirror });
  const map = kit.el('div', 'pp-map');
  map.setAttribute('role', 'img'); map.setAttribute('aria-label', kit.say('keymap.title'));
  Object.assign(map.style, { width: `${width}px`, height: `${H * k}px` });
  /** @param {import('../layout.js').Box} b @param {string} text @param {string} [cls] */
  const add = (b, text, cls = '') => {
    const e = kit.el('div', `${b.round ? 'round' : ''} ${cls}`, [text]), px = Math.max(8, Math.min(13, (b.w * k - 4) / Math.max(1, widthOf(type, text, 1))));
    Object.assign(e.style, { left: `${b.x * k}px`, top: `${b.y * k}px`, width: `${b.w * k}px`, height: `${b.h * k}px`, fontSize: `${px}px` });
    map.append(e);
  };
  for (const n of ['STICK', 'HELM', 'SLIDER']) if (boxes[n]) add(boxes[n], kit.say(`keymap.${n.toLowerCase()}`));
  for (const s of bindsAt(layout, spec, { phase, view: spec.views[0]?.id })) {
    if (s.how !== 'press' || !boxes[s.spot] || ['STICK', 'HELM', 'SLIDER'].includes(s.spot)) continue;
    const go = press(s.bind, keys), ref = go?.ref ?? binds(s.bind)[0].do;
    if (go?.state.why === 'none') continue;
    const cls = [s.cell[0] === 'W' && 'w', s.cell[0] === 'V' && 'v', lit.some((a) => ref === a || ref.startsWith(`${a}:`)) && 'lit'].filter(Boolean).join(' ');
    add(boxes[s.spot], keyText(lang, ref, go?.state, layout.spots[s.spot]?.label) ?? '', cls);
  }
  return map;
}
