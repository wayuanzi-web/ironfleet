// 面板共用的積木：開一張、一排單選、一行設定、成績四格。字一律給語言代號；按得到的最小 44。
import { scoreCells } from '../score.js';
import { icon, panelCss, RADIUS } from '../style.js';
import { makeSay } from '../say.js';
/** @typedef {import('../../public.d.ts').Settings} Settings */
/** @typedef {import('../say.js').Args} Args */
/** 一句話：語言代號，或代號加帶入的數字 @typedef {string | { readonly text: string, readonly args?: Args }} Line */
/** @typedef {{ text: Line, note?: Line, best?: boolean, on?: boolean, off?: boolean, bare?: boolean, key?: string, tap: () => void }} Btn */
/** @typedef {{ id: string, text: Line, note?: Line, why?: Line | undefined }} Option */
/** @typedef {{ el: HTMLElement, mid: HTMLElement, foot: HTMLElement, close(): void }} Sheet */

/** @param {{ root: HTMLElement, data: import('../index.js').PadData, settings: () => Settings, onMiss?: (what: string) => void }} o */
export function makeKit({ root, data, settings, onMiss }) {
  const doc = root.ownerDocument, sheet = doc.createElement('style');
  root.append(sheet);
  let say = makeSay({ lang: data.lang, miss: onMiss });
  /** @type {Sheet[]} 開著的，最上面的在最後 */
  const stack = [];
  function restyle() {
    const { view, access } = settings();
    say = makeSay({ lang: data.lang, units: view.units, miss: onMiss });
    sheet.textContent = panelCss(data.type, { blind: access.colorBlind, scale: data.type.scales[view.font] });
  }
  restyle();
  /** @param {Line} l */
  const word = (l) => (typeof l === 'string' ? say(l) : say(l.text, l.args));
  /** @param {string} tag @param {string} [cls] @param {(Node | string)[]} [kids] @returns {HTMLElement} */
  function el(tag, cls = '', kids = []) { const e = doc.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
  /** @param {Btn} b */
  function btn({ text, note, best, on, off, bare, key, tap }) {
    const e = /** @type {HTMLButtonElement} */ (el('button', ['pp-b', best && 'best', on && 'on', off && 'off', bare && 'bare'].filter(Boolean).join(' '), [word(text), ...(note ? [el('i', '', [word(note)])] : [])]));
    e.type = 'button'; e.dataset.key = key ?? (typeof text === 'string' ? text : text.text);
    if (off) e.setAttribute('aria-disabled', 'true');
    e.addEventListener('click', tap);
    return e;
  }
  /** 一排單選。不能選的照樣按得到，按了說原因 @param {{ options: readonly Option[], value: string, pick: (id: string) => void, deny?: (why: Line) => void }} o */
  function choiceRow({ options, value, pick, deny }) {
    const box = el('div', 'pp-pick');
    box.setAttribute('role', 'radiogroup');
    for (const x of options) {
      const b = btn({ text: x.text, note: x.note, on: x.id === value, off: !!x.why, key: x.id, tap: () => (x.why ? deny?.(x.why) : x.id !== value && pick(x.id)) });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(x.id === value));
      box.append(b);
    }
    return box;
  }
  /** 一行：左邊名稱（下面小字），右邊放東西 @param {Line} name @param {Node} body @param {Line | undefined} [note] */
  const row = (name, body, note) => el('div', 'pp-row', [el('span', '', [word(name), ...(note ? [el('small', '', [word(note)])] : [])]), body]);
  /** 成績四格 `scoreCells` 的畫面 @param {import('../../public.d.ts').ScoreCellsParams} p */
  function cells(p) {
    const got = scoreCells({ scale: settings().view.font, ...p }, data.type, data.lang), e = el('div', `pp-cells ${p.shape}`);
    for (const c of got.cells) e.append(el('span', c.on ? '' : 'dim', [c.text]));
    e.style.fontSize = `${data.type.roles.score.px * data.type.scales[p.scale ?? settings().view.font]}px`;
    return e;
  }
  /** 開一張。`small`＝中間一小張；`back`＝右上角的叉與 Esc @param {{ title: Line, sub?: Line, mid: (Node | string)[], foot?: Btn[], small?: boolean, back?: () => void }} o @returns {Sheet} */
  function open({ title, sub, mid, foot = [], small, back }) {
    const was = /** @type {HTMLElement | null} */ (doc.activeElement);
    const top = el('div', 'pp-top', [el('h2', '', [word(title), ...(sub ? [el('small', '', [word(sub)])] : [])])]);
    if (back) { const x = btn({ text: 'ui.close', bare: true, key: 'close', tap: back }); x.innerHTML = icon('no', 20); x.setAttribute('aria-label', say('ui.close')); top.append(x); }
    const body = el('div', 'pp-mid', mid), low = el('div', 'pp-foot', foot.map(btn));
    const box = el('div', 'pp-box', [top, body, ...(foot.length ? [low] : [])]), e = el('div', `pp ${small ? 'small' : 'full'}`, [box]);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', word(title));
    const key = (/** @type {KeyboardEvent} */ ev) => { if (stack[stack.length - 1] !== me) return; if (ev.key === 'Escape' && back) { ev.preventDefault(); ev.stopImmediatePropagation(); back(); } else if (ev.key === 'Tab') trap(ev, box); };
    doc.addEventListener('keydown', key, true);
    /** @type {Sheet} */
    const me = { el: e, mid: body, foot: low, close() { if (!stack.includes(me)) return; stack.splice(stack.indexOf(me), 1); doc.removeEventListener('keydown', key, true); e.remove(); if (was?.isConnected) was.focus({ preventScroll: true }); } };
    stack.push(me); root.append(e);
    /** @type {HTMLElement | null} */ (low.querySelector('.best') ?? box.querySelector('.pp-foot .pp-b, .pp-b'))?.focus({ preventScroll: true });
    return me;
  }
  return { el, btn, word, row, choiceRow, cells, open, restyle, doc, root, data, icon, RADIUS, get say() { return say; }, get top() { return stack[stack.length - 1] ?? null; }, close() { while (stack.length) stack[stack.length - 1].close(); sheet.remove(); } };
}
/** @typedef {ReturnType<typeof makeKit>} Kit */
/** 用鍵盤時留在這一張裡面 @param {KeyboardEvent} ev @param {HTMLElement} box */
function trap(ev, box) {
  const all = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('button,textarea')]), first = all[0], last = all[all.length - 1], at = box.ownerDocument.activeElement;
  if (!first) return;
  if (!box.contains(at) || (ev.shiftKey ? at === first : at === last)) { ev.preventDefault(); (ev.shiftKey ? last : first).focus(); }
}
