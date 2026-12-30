// 按鍵、搖桿、舵盤、油門直條的畫面。位置來自 input，狀態來自快照的 `player.keys`；只在有變的時候才寫進網頁。
import { press } from '../seat.js';
import { fit, keyText, roomIn, sizeOf, subTexts, widthOf } from '../text.js';
import { icon } from '../style.js';
import { travelOf } from '../stick.js';
import { tmpBox } from '../input.js';
/** @typedef {import('../index.js').Cx} Cx */
/** @typedef {{ el: HTMLElement, top: HTMLElement, sub: HTMLElement, spot: string, cell: string, bind: import('../../public.d.ts').KeyBind | null, box: import('../layout.js').Box, was: string }} KeyEl */

const MIN = 12; // 字最小縮到這裡
/** @param {HTMLElement} el @param {import('../layout.js').Box} b */
export const put = (el, b) => { Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` }); };

/** @param {Cx} cx */
export function makeKeys(cx) {
  const layer = cx.add('div', '');
  /** @type {KeyEl[]} */
  let keys = [];
  /** @type {KeyEl | null} */
  let tmp = null;
  /** @type {{ring: HTMLElement, knob: HTMLElement, was: string} | null} */
  let stick = null;
  /** @type {{ring: HTMLElement, knob: HTMLElement, was: string} | null} */
  let helm = null;
  /** @type {{fill: HTMLElement, text: HTMLElement, marks: {el: HTMLElement, ref: string}[], was: string} | null} */
  let slider = null;
  /** 教學與危險加上去的樣子：格 → 樣子 @type {Map<string, string>} */
  const extra = new Map();
  let muted = false;
  /** @type {readonly string[] | 'all' | null} */
  let lights = null;

  /** @param {string} cls @param {HTMLElement} [on] @param {string} [tag] */
  const make = (cls, on = layer, tag = 'div') => { const e = layer.ownerDocument.createElement(tag); if (cls) e.className = cls; on.append(e); return e; };
  /** @param {string} spot @param {string} cell @param {KeyEl['bind']} bind @param {import('../layout.js').Box} box @returns {KeyEl} */
  function keyEl(spot, cell, bind, box) {
    const el = make('pk-k'), top = make('', el, 'b'), sub = make('', el, 'i');
    put(el, box);
    el.dataset.spot = spot; el.dataset.cell = cell;
    if (cell === 'W1' && cx.input.canDrag) el.insertAdjacentHTML('afterbegin', `<span class="grip">${icon('drag')}</span>`);
    return { el, top, sub, spot, cell, bind, box, was: '' };
  }

  /** 位置變了（換畫面大小、換版面、換鍵組）才重做 */
  function build() {
    layer.replaceChildren();
    const { boxes, slots } = cx.input.now;
    keys = []; tmp = null; stick = null; helm = null; slider = null;
    for (const s of slots) if (s.how === 'press' && boxes[s.spot] && !['STICK', 'HELM'].includes(s.spot)) keys.push(keyEl(s.spot, s.cell, s.bind, boxes[s.spot]));
    if (boxes.STICK) { const ring = make('pk-st rest'); put(ring, boxes.STICK); stick = { ring, knob: make('pk-kn low rest'), was: '' }; }
    if (boxes.HELM) { const ring = make('pk-hm'); put(ring, boxes.HELM); helm = { ring, knob: make('pk-kn'), was: '' }; }
    if (boxes.SLIDER) {
      const el = make('pk-sl'); put(el, boxes.SLIDER);
      el.dataset.spot = 'SLIDER';
      const fill = make('', el, 'u');
      if (cx.gate() !== null) make('', el, 's');
      const marks = cx.input.now.detents.map((d) => { const e = make('', el, 'em'); e.style.bottom = `${d.at * 100}%`; e.textContent = keyText(cx.lang, d.ref) ?? ''; return { el: e, ref: d.ref }; });
      slider = { fill, text: make('', el, 'b'), marks, was: '' };
    }
    const t = tmpBox(boxes.HINT, cx.input.now.control.mirror);
    if (t) { tmp = keyEl('HINT', 'HINT', null, t); tmp.el.classList.add('none'); }
  }

  /** 第一行、第二行放得下的字與大小。第一行放不下先縮到 12，再縮就收窄 @param {KeyEl} k @param {string} text @param {string[]} subs */
  function letters(k, text, subs) {
    const { type, scale } = cx, box = k.box;
    const room = roomIn(type, box, 'key', scale), w = widthOf(type, text, 1);
    let px = Math.min(sizeOf(type, 'key', scale), Math.max(MIN, w ? room / w : MIN));
    const small = sizeOf(type, 'sub', scale);
    const sub = subs.length ? fit(type, subs, small, roomIn(type, box, 'sub', scale)) : { text: '', fits: true };
    const subPx = sub.fits ? small : Math.max(MIN, roomIn(type, box, 'sub', scale) / widthOf(type, sub.text, 1));
    if (sub.text && px + subPx + 6 > box.h) px = MIN;
    k.top.textContent = text;
    if (sub.text === '∞') k.sub.innerHTML = icon('inf', 20); else k.sub.textContent = sub.text;
    k.top.style.cssText = `font-size:${px}px${w * px > room + 0.5 ? `;transform:scaleX(${room / (w * px)})` : ''}`;
    k.sub.style.cssText = `font-size:${subPx}px`;
  }

  /** @param {KeyEl} k @param {import('../seat.js').Keys} states @param {Set<string>} held */
  function one(k, states, held) {
    const go = k.bind && press(k.bind, states);
    if (!go) { if (k.was !== 'none') { k.was = 'none'; k.el.className = 'pk-k none'; } return; }
    const s = go.state, sub = s.sub;
    const load = s.reload !== undefined && s.reload < 1 ? Math.round(s.reload * 40) / 40 : null;
    const more = extra.get(k.cell) ?? (lights && k !== tmp && (lights === 'all' || lights.some((l) => go.ref === l || go.a === l || (k.bind && l.includes(':') && has(k.bind, l)))) ? 'hot' : '');
    // 先比對再組字：大部分的格子大部分時間沒有變
    const sig = `${go.ref}|${s.why}|${s.at}|${s.pick}|${sub ? `${sub.text}${sub.n}/${sub.of}/${sub.inf}/${sub.sec === undefined ? '' : Math.ceil(sub.sec)}` : ''}|${s.on}|${load}|${held.has(k.spot)}|${more}|${muted}`;
    if (sig === k.was) return;
    k.was = sig;
    letters(k, keyText(cx.lang, go.ref, s, cx.layout.spots[k.spot]?.label) ?? go.a, subTexts(cx.lang, sub));
    k.el.className = ['pk-k', k.box.round && 'round', k.cell[0] === 'W' && 'w', k.cell[0] === 'V' && 'v', s.why && 'off', s.on && 'on', held.has(k.spot) && 'dn', load !== null && 'load', low(sub) && 'low', more, muted && !more && k !== tmp && !go.a.startsWith('sys.') && 'mute'].filter(Boolean).join(' ');
    if (load !== null) k.el.style.setProperty('--r', String(load));
  }

  return {
    build,
    /** @param {import('../seat.js').Keys} states */
    frame(states) {
      const n = cx.input.now, held = new Set([...n.fingers.filter((f) => f.kind === 'key').map((f) => f.spot), ...n.latched]);
      for (const k of keys) one(k, states, held);
      if (tmp) { tmp.bind = /** @type {import('../../public.d.ts').KeyBind} */ (n.tmp); one(tmp, states, held); }
      if (stick) {
        const f = n.fingers.find((x) => x.kind === 'stick'), box = n.boxes.STICK, { w } = box;
        const [x, y] = f ? [f.cx, f.cy] : [box.x + w / 2, box.y + w / 2], push = f ? f.push : w / 2;
        const [dx, dy] = f ? [f.x - f.cx, f.y - f.cy] : [0, 0], k = Math.min(1, push / (Math.hypot(dx, dy) || 1));
        const sig = `${!f},${x},${y},${dx * k},${dy * k}`;
        if (sig !== stick.was) { stick.was = sig; for (const e of [stick.ring, stick.knob]) e.classList.toggle('rest', !f); stick.ring.style.transform = `translate(${x - box.x - w / 2}px,${y - box.y - w / 2}px)`; stick.knob.style.transform = `translate(${x + dx * k}px,${y + dy * k}px)`; }
      }
      if (helm) {
        const b = n.boxes.HELM, v = n.steer?.as === 'helm' ? n.steer.x / 127 : 0, sig = String(v);
        if (sig !== helm.was) { helm.was = sig; helm.knob.style.transform = `translate(${b.x + b.w / 2 + v * (b.w / 2 - 27)}px,${b.y + b.h / 2}px)`; }
      }
      if (slider) {
        const p = cx.throttle(), g = cx.gate(), s = travelOf(p, g), sig = `${p}|${slider.marks.map((m) => states[m.ref]?.on)}`;
        if (sig !== slider.was) {
          slider.was = sig;
          slider.fill.style.transform = `scaleY(${s})`;
          slider.text.textContent = `${Math.round(p * 100)}`;
          for (const m of slider.marks) m.el.className = states[m.ref]?.on ? 'on' : '';
        }
      }
    },
    /** 某一格加上樣子：hot 教學亮起、now 現在就按 @param {string} cell @param {string | null} cls */
    mark(cell, cls) { if (cls) extra.set(cell, cls); else extra.delete(cell); },
    /** 其他鍵全部淡下去（教學） @param {boolean} on */
    mute(on) { muted = on; },
    /** 亮起這些動作的鍵（教學）；`all`＝全部，null＝收掉 @param {readonly string[] | 'all' | null} acts */
    light(acts) { lights = acts; },
    /** 這個動作的鍵現在印什麼 @param {string} id @returns {string | undefined} */
    nameOf(id) { const k = keys.find((x) => x.el.dataset.cell && x.bind && has(x.bind, id)); return k?.top.textContent || undefined; },
    /** 這個動作的鍵在畫面哪裡 @param {string} id */
    boxOf(id) { const k = keys.find((x) => x.bind && has(x.bind, id)); return k?.box; },
  };
}
/** 剩三成以下、最後一枚、用完：第二行變紅 @param {import('../../public.d.ts').KeyState['sub']} s */
const low = (s) => !!s && !s.inf && (s.n === 0 || s.text === 'sub.last' || (s.n !== undefined && !!s.of && !s.text && s.n / s.of <= 0.3));
/** @param {import('../../public.d.ts').KeyBind} bind @param {string} id */
const has = (bind, id) => JSON.stringify(bind).split('"').some((s) => s === id || s.startsWith(`${id}:`));
